import { sanitizeConfig, sanitizeController, loadRuntimeConfig, fallbackConfig, controllerProblem, loginBlockedReason, sourceLink, buildInfo, DEFAULT_BRAND_NAME } from '../../config/runtime';
import { noticeCopy, acknowledgeNotice, readNoticeAck, clearNoticeAck, legalLinks, agplLink, controllerLabel, NOTICE_VERSION } from '../legal';
import { friendlyError, errorCode } from '../errors';
import { __resetMemoryStorage } from '../../api/storage';
import { ApiError } from '../../api/NavigatorAdapter';

const LEGACY_HOST = ['fleet', 'base', '.io'].join('');

function completeConfig() {
    return sanitizeConfig({
        maps: { provider: 'google', browser_key: 'public-browser-key', fallback_tiles: { light: 'https://tiles.openfreemap.org/light/{z}/{x}/{y}.png', dark: null } },
        branding: { name: 'Transportes Exemplo', logo_url: 'https://cdn.exemplo.com/logo.png', primary: '#0fa36b' },
        controller: {
            name: 'Transportes Exemplo Ltda',
            cnpj: '12.345.678/0001-90',
            privacy_url: 'https://app.exemplo.com/legal/privacy',
            terms_url: 'https://app.exemplo.com/legal/terms',
            dpo_email: 'dpo@exemplo.com',
            dpo_name: 'Maria DPO',
            support_url: 'https://app.exemplo.com/suporte',
        },
        api_base: 'https://app.exemplo.com',
        source: { url: 'https://github.com/spiesdan/nexus-motorista', version: 'v0.1.0', commit: 'abc123' },
        secret: 'should-be-dropped',
        supabase_service_role_key: 'dropped',
    });
}

describe('runtime config allowlist', () => {
    it('sanitiza allowlist fechada e descarta campos desconhecidos/segredos', () => {
        const config = completeConfig();
        expect(config.maps).toEqual({ provider: 'google', browser_key: 'public-browser-key', fallback_tiles: { light: 'https://tiles.openfreemap.org/light/{z}/{x}/{y}.png', dark: null } });
        expect(config.branding).toEqual({ name: 'Transportes Exemplo', logo_url: 'https://cdn.exemplo.com/logo.png', primary: '#0FA36B' });
        expect(config.controller?.privacy_url).toBe('https://app.exemplo.com/legal/privacy');
        expect((config as unknown as Record<string, unknown>).secret).toBeUndefined();
        expect(JSON.stringify(config)).not.toContain('should-be-dropped');
        expect(JSON.stringify(config)).not.toContain('service_role');
    });

    it('rejeita tile OSM público padrão e URLs inválidas; chave Google só vai quando provider google', () => {
        const config = sanitizeConfig({
            maps: { provider: 'fallback', browser_key: 'still-public?', fallback_tiles: { light: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', dark: 'javascript:alert(1)' } },
            branding: { primary: 'not-a-hex', name: '' },
            controller: { privacy_policy_url: 'http://inseguro.example/privacy', dpo_email: 'invalido' },
        });
        expect(config.maps.fallback_tiles).toEqual({ light: null, dark: null });
        expect(config.maps.browser_key).toBeUndefined();
        expect(config.branding).toEqual({ name: DEFAULT_BRAND_NAME, logo_url: null, primary: null });
        expect(config.controller?.privacy_url).toBeUndefined();
        expect(config.controller?.dpo_email).toBeUndefined();
    });

    it('aceita alias privacy_policy_url e contact_channel como canal de pequeno porte', () => {
        const c = sanitizeController({ name: 'Padaria', privacy_policy_url: 'https://padaria.example/privacidade', terms_url: 'https://padaria.example/termos', contact_channel: 'https://padaria.example/contato' });
        expect(c?.privacy_url).toBe('https://padaria.example/privacidade');
        expect(controllerProblem({ controller: c })).toBeNull();
    });

    it('loadRuntimeConfig busca GET /api/v1/motorista-app/config e devolve config sanitizada', async () => {
        const urls: string[] = [];
        const result = await loadRuntimeConfig({
            apiBase: 'https://app.exemplo.com',
            fetchImpl: (async (input: RequestInfo | URL) => {
                urls.push(String(input));
                return new Response(JSON.stringify({ data: {
                    maps: { provider: 'fallback', fallback_tiles: { light: null, dark: null } },
                    branding: { name: 'Nexus Entregas' },
                    controller: { name: 'Controlador X', privacy_url: 'https://x.example/p', terms_url: 'https://x.example/t', dpo_email: 'dpo@x.example' },
                    source: { url: 'https://github.com/spiesdan/nexus-motorista', version: '0.1.0', commit: 'abc' },
                } }), { status: 200 });
            }) as typeof fetch,
        });
        expect(urls).toEqual(['https://app.exemplo.com/api/v1/motorista-app/config']);
        expect(result.loaded).toBe(true);
        expect(result.config.branding.name).toBe('Nexus Entregas');
        expect(result.apiBase).toBe('https://app.exemplo.com');
    });

    it('em falha de rede/timeout devolve fallback seguro e loaded=false', async () => {
        const offline = await loadRuntimeConfig({
            fetchImpl: (async () => {
                throw new Error('offline');
            }) as typeof fetch,
        });
        expect(offline.loaded).toBe(false);
        expect(offline.config.maps).toEqual({ provider: 'fallback', fallback_tiles: { light: null, dark: null } });
        expect(offline.config.branding.name).toBe(DEFAULT_BRAND_NAME);
        expect(offline.error).toBeTruthy();

        const timeout = await loadRuntimeConfig({
            timeoutMs: 5,
            fetchImpl: ((_input: RequestInfo | URL, init?: RequestInit) =>
                new Promise<Response>((_resolve, reject) => {
                    init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
                })) as typeof fetch,
        });
        expect(timeout.loaded).toBe(false);
    });

    it('fallbackConfig não carrega chave nem URL legada', () => {
        const config = fallbackConfig('');
        expect(config.maps.provider).toBe('fallback');
        expect(config.maps.browser_key).toBeUndefined();
        expect(config.controller).toBeNull();
        expect(JSON.stringify(config).toLowerCase()).not.toContain(LEGACY_HOST);
    });
});

describe('controlador LGPD e bloqueio de login', () => {
    it('controller é obrigatório e exige nome, política, termos e DPO/canal', () => {
        expect(controllerProblem({ controller: null })).toMatch(/controlador/i);
        expect(controllerProblem({ controller: { name: 'X', privacy_url: 'https://x.example/p', terms_url: 'https://x.example/t' } })).toMatch(/DPO/);
        expect(controllerProblem({ controller: { name: 'X', privacy_url: 'https://x.example/p', terms_url: 'https://x.example/t', dpo_email: 'dpo@x.example' } })).toBeNull();
    });

    it('bloqueia login em produção sem controller completo e permite em dev', () => {
        const missing = fallbackConfig('');
        expect(loginBlockedReason(missing, true)).toMatch(/controlador/i);
        expect(loginBlockedReason(missing, false)).toBeNull();
        expect(loginBlockedReason(completeConfig(), true)).toBeNull();
    });

    it('controllerLabel nunca usa marca legada', () => {
        expect(controllerLabel(null)).toBe('o operador da instalação');
        expect(controllerLabel(completeConfig().controller)).toBe('Transportes Exemplo Ltda');
    });
});

describe('oferta AGPL e links legais', () => {
    it('sourceLink aponta para repo + commit exato e ignora host legado', () => {
        const config = completeConfig();
        expect(sourceLink(config)).toBe('https://github.com/spiesdan/nexus-motorista/tree/abc123');
        const legacy = sanitizeConfig({ source: { url: `https://${LEGACY_HOST}/repo`, version: 'v1', commit: 'deadbeef' } });
        expect(sourceLink(legacy)).toBe(`${buildInfo().sourceBase}/tree/deadbeef`);
        expect(sourceLink(legacy)).not.toContain(LEGACY_HOST);
    });

    it('legalLinks vêm do controller e nunca de default legado', () => {
        const links = legalLinks(completeConfig());
        expect(links.map((l) => l.testId)).toEqual(['legal-privacy', 'legal-terms', 'legal-dpo', 'legal-support']);
        expect(links.find((l) => l.testId === 'legal-dpo')?.href).toBe('mailto:dpo@exemplo.com');
        expect(legalLinks({ controller: null })).toEqual([]);
        expect(agplLink(completeConfig())).toEqual({ label: 'Código-fonte (AGPL)', href: 'https://github.com/spiesdan/nexus-motorista/tree/abc123' });
    });
});

describe('avisos e ciência local LGPD', () => {
    beforeEach(() => __resetMemoryStorage());

    it('texto traz fornecedor do software, retenção, foto opcional e botão Entendi e continuar', () => {
        const copy = noticeCopy(completeConfig());
        expect(copy.controllerLine).toContain('Transportes Exemplo Ltda');
        expect(copy.softwareProviderLine).toContain('O Nexus é o fornecedor do software');
        expect(copy.retentionLine).toContain('90 dias após a conclusão da carga');
        expect(copy.retentionLine).toContain('30 dias após expirar ou ser revogada');
        expect(copy.retentionLine).toContain('IP por até 90 dias');
        expect(copy.retentionLine).toContain('7 dias');
        expect(copy.photoLine).toContain('A foto é opcional');
        expect(copy.buttonLabel).toBe('Entendi e continuar');
        expect(copy.version).toBe(NOTICE_VERSION);
    });

    it('ciência local guarda versão+data por usuário/org e é limpa no clear', () => {
        const ack = acknowledgeNotice('org1', 'user1', new Date('2026-12-26T12:00:00Z'));
        expect(ack).toEqual({ notice_version: NOTICE_VERSION, acknowledged_at: '2026-12-26T12:00:00.000Z' });
        expect(readNoticeAck('org1', 'user1')).toEqual(ack);
        expect(readNoticeAck('org1', 'user2')).toBeNull();
        clearNoticeAck('org1', 'user1');
        expect(readNoticeAck('org1', 'user1')).toBeNull();
    });
});

describe('erros amigáveis', () => {
    it('mapeia códigos do contrato para pt-BR', () => {
        expect(friendlyError(new ApiError('x', 401, false, 'invalid_credentials'))).toMatch(/E-mail ou senha/);
        expect(friendlyError(new ApiError('x', 403, false, 'mfa_required'))).toMatch(/duas etapas/);
        expect(friendlyError(new ApiError('x', 409, false, 'state_conflict'))).toMatch(/Atualize/);
        expect(friendlyError(new ApiError('x', 501, false, 'n2_nao_habilitado'))).toMatch(/fase posterior/);
        expect(friendlyError(new ApiError('x', undefined, true))).toMatch(/Sem conexão/);
        expect(errorCode(new ApiError('x', 422, false, 'validation_failed'))).toBe('validation_failed');
    });
});
