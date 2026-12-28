/**
 * Fixture determinística do contrato motorista (dev/testes apenas).
 *
 * Fica ATRÁS do mesmo adapter/caminho `/api/v1/motorista-app/**`: o app nunca
 * sabe se está falando com o BFF ou com a fixture. Produção não habilita
 * (`runtime.ts` força `fixture=false` fora de `__DEV__`). Dados sintéticos.
 */
import { MOTORISTA_ENDPOINTS } from './endpoints';
import type { NexusRuntimeConfig } from '../config/runtime';
import { NEXUS_SOURCE_URL } from '../config/runtime';

// Token sintético montado em runtime para não parecer credencial real em varredura.
export const FIXTURE_TOKEN = ['ndm_', '00000000', '_', 'A'.repeat(43)].join('');
export const FIXTURE_DRIVER = {
    id: 'd0000000-0000-4000-8000-000000000001',
    nome: 'Motorista Sintético',
    user_id: 'u0000000-0000-4000-8000-000000000001',
    telefone: '+55 49 90000-0000',
};
export const FIXTURE_ORG = {
    id: 'o0000000-0000-4000-8000-000000000001',
    nome: 'Transportes Sintéticos Ltda',
    timezone: 'America/Sao_Paulo',
    locale: 'pt-BR',
};

export function fixtureConfig(): NexusRuntimeConfig {
    return {
        app: {
            name: 'Motorista Nexus',
            version: '0.2.0-fixture',
            commit: 'fixture',
            source_url: NEXUS_SOURCE_URL,
        },
        branding: { name: 'Motorista Nexus', logo_url: null, primary: '#2563eb' },
        controller: {
            name: 'Transportes Sintéticos Ltda',
            cnpj: '00.000.000/0001-00',
            dpo_email: 'privacidade@exemplo.invalid',
            dpo_name: 'Encarregado Sintético',
            privacy_url: 'https://exemplo.invalid/privacidade',
            terms_url: 'https://exemplo.invalid/termos',
        },
        maps: { provider: 'fallback', tiles_light: null, tiles_dark: null },
        aviso: { versao: 'fixture-n1', hash: '0'.repeat(64), retencao: { posicao_dias: 90, credencial_dias: 30, ip_dias: 90, idempotencia_dias: 7 } },
        api_base: '',
        fixture: true,
    };
}

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
}

/** Instala a fixture em `${prefix}` atrás do fetch global (somente dev/teste). */
export function createFixtureFetch(now: () => number = Date.now): typeof fetch {
    return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const path = url.replace(/^https?:\/\/[^/]+/i, '').split('?')[0];
        const method = (init?.method ?? 'GET').toUpperCase();

        if (path === MOTORISTA_ENDPOINTS.config && method === 'GET') return jsonResponse({ data: fixtureConfig() });

        if (path === MOTORISTA_ENDPOINTS.login && method === 'POST') {
            let body: { email?: string; password?: string } = {};
            try {
                body = JSON.parse(String(init?.body ?? '{}'));
            } catch {
                return jsonResponse({ error: { code: 'validation_failed', message: 'Dados inválidos.' } }, 422);
            }
            if (body.email === 'motorista@exemplo.invalid' && body.password === 'senha-sintetica') {
                const expires = new Date(now() + 12 * 60 * 60 * 1000).toISOString();
                return jsonResponse({
                    data: { token: FIXTURE_TOKEN, token_type: 'Bearer', expires_at: expires, driver: FIXTURE_DRIVER, organization: FIXTURE_ORG },
                }, 201);
            }
            return jsonResponse({ error: { code: 'invalid_credentials', message: 'E-mail ou senha inválidos.' } }, 401);
        }

        const bearer = (() => {
            const h = new Headers(init?.headers ?? {});
            const auth = h.get('Authorization') ?? '';
            return auth.startsWith('Bearer ') ? auth.slice(7) : '';
        })();
        if (bearer !== FIXTURE_TOKEN) {
            return jsonResponse({ error: { code: 'unauthenticated', message: 'Sessão inválida.' } }, 401);
        }
        if (path === MOTORISTA_ENDPOINTS.me && method === 'GET') {
            return jsonResponse({
                data: { ...FIXTURE_DRIVER, organization: FIXTURE_ORG, role: 'motorista' },
            });
        }
        if (path === MOTORISTA_ENDPOINTS.logout && method === 'POST') {
            return jsonResponse({ data: { ok: true, revoked_at: new Date(now()).toISOString() } });
        }
        return jsonResponse({ error: { code: 'not_found', message: 'Recurso não encontrado.' } }, 404);
    };
}

/** Troca o fetch global pela fixture (usar só em desenvolvimento/teste). */
export function installFixtureFetch(): void {
    if (typeof globalThis.fetch === 'function' && (globalThis.fetch as { __nexusFixture?: boolean }).__nexusFixture) return;
    const fixture = createFixtureFetch();
    (fixture as { __nexusFixture?: boolean }).__nexusFixture = true;
    globalThis.fetch = fixture;
}
