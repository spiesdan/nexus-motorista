/**
 * Configuração pública de runtime do app do motorista N1.
 *
 * Carregada de GET {apiBase}/api/v1/motorista-app/config (allowlist fechada).
 * Nenhuma chave/segredo do Nexus ou de terceiros é embutida no bundle.
 */

export interface RuntimeController {
    name?: string;
    cnpj?: string;
    privacy_url?: string;
    terms_url?: string;
    dpo_email?: string;
    dpo_name?: string;
    contact_channel?: string;
    support_url?: string;
}

export interface RuntimeMaps {
    provider: 'google' | 'fallback';
    browser_key?: string;
    fallback_tiles: { light: string | null; dark: string | null };
}

export interface RuntimeBranding {
    name: string;
    logo_url?: string | null;
    primary?: string | null;
}

export interface RuntimeSource {
    url?: string;
    version?: string;
    commit?: string;
}

export interface RuntimeConfig {
    maps: RuntimeMaps;
    branding: RuntimeBranding;
    controller: RuntimeController | null;
    api_base: string;
    source: RuntimeSource;
}

export interface LoadedRuntimeConfig {
    config: RuntimeConfig;
    loaded: boolean;
    apiBase: string;
    error?: string;
}

export const API_NAMESPACE = 'api/v1/motorista-app';
export const DEFAULT_BRAND_NAME = 'Nexus Entregas';
export const DEFAULT_SOURCE_BASE = 'https://github.com/spiesdan/nexus-motorista';
const LEGACY_HOST = ['fleet', 'base', '.io'].join('');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function buildInfo(): { version: string; commit: string; sourceBase: string } {
    const version = typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__ ? __APP_VERSION__ : '0.1.0';
    const commit = typeof __APP_COMMIT__ !== 'undefined' && __APP_COMMIT__ ? __APP_COMMIT__ : 'dev';
    const full = typeof __AGPL_SOURCE_URL__ !== 'undefined' && __AGPL_SOURCE_URL__ ? __AGPL_SOURCE_URL__ : `${DEFAULT_SOURCE_BASE}/tree/main`;
    const sourceBase = full.replace(/\/tree\/.*$/, '').replace(/\/+$/, '') || DEFAULT_SOURCE_BASE;
    return { version, commit, sourceBase };
}

export function isSafeUrl(value: unknown): value is string {
    if (typeof value !== 'string') return false;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > 2048) return false;
    try {
        const url = new URL(trimmed);
        if (url.protocol === 'https:') return true;
        if (url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')) return true;
    } catch {
        return false;
    }
    return false;
}

function cleanString(value: unknown, max: number): string | undefined {
    if (typeof value !== 'string') return undefined;
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    return trimmed.slice(0, max);
}

function cleanUrl(value: unknown): string | undefined {
    if (!isSafeUrl(value)) return undefined;
    return value.trim();
}

function cleanTileUrl(value: unknown): string | null {
    const url = cleanUrl(value);
    if (!url) return null;
    // C8: nunca OSM público padrão em produção; o controlador fornece um provedor com termos.
    if (/tile\.openstreetmap\.org/i.test(url)) return null;
    return url;
}

export function sanitizeController(raw: unknown): RuntimeController | null {
    if (!raw || typeof raw !== 'object') return null;
    const c = raw as Record<string, unknown>;
    const privacy = cleanUrl(c.privacy_url) ?? cleanUrl(c.privacy_policy_url);
    const controller: RuntimeController = {};
    const name = cleanString(c.name, 160);
    if (name) controller.name = name;
    const cnpj = cleanString(c.cnpj, 32);
    if (cnpj) controller.cnpj = cnpj;
    if (privacy) controller.privacy_url = privacy;
    const terms = cleanUrl(c.terms_url);
    if (terms) controller.terms_url = terms;
    const dpoEmail = cleanString(c.dpo_email, 254);
    if (dpoEmail && EMAIL.test(dpoEmail)) controller.dpo_email = dpoEmail;
    const dpoName = cleanString(c.dpo_name, 160);
    if (dpoName) controller.dpo_name = dpoName;
    const contact = cleanUrl(c.contact_channel) ?? cleanString(c.contact_channel, 200);
    if (contact) controller.contact_channel = contact;
    const support = cleanUrl(c.support_url);
    if (support) controller.support_url = support;
    return Object.keys(controller).length ? controller : null;
}

/** Allowlist fechada: campos desconhecidos/segredos são descartados. */
export function sanitizeConfig(raw: unknown, fallbackApiBase = ''): RuntimeConfig {
    const body = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const mapsRaw = (body.maps && typeof body.maps === 'object' ? body.maps : {}) as Record<string, unknown>;
    const tilesRaw = (mapsRaw.fallback_tiles && typeof mapsRaw.fallback_tiles === 'object' ? mapsRaw.fallback_tiles : {}) as Record<string, unknown>;
    const brandingRaw = (body.branding && typeof body.branding === 'object' ? body.branding : {}) as Record<string, unknown>;
    const sourceRaw = (body.source && typeof body.source === 'object' ? body.source : {}) as Record<string, unknown>;

    const provider = mapsRaw.provider === 'google' ? 'google' : 'fallback';
    const browserKey = cleanString(mapsRaw.browser_key, 256);
    const primaryRaw = cleanString(brandingRaw.primary, 16);
    const primary = primaryRaw && /^#[0-9a-fA-F]{6}$/.test(primaryRaw) ? primaryRaw.toUpperCase() : null;
    const sourceUrl = cleanUrl(sourceRaw.url);
    const source: RuntimeSource = {};
    if (sourceUrl && !sourceUrl.toLowerCase().includes(LEGACY_HOST)) source.url = sourceUrl;
    const version = cleanString(sourceRaw.version, 80);
    if (version) source.version = version;
    const commit = cleanString(sourceRaw.commit, 80);
    if (commit) source.commit = commit;

    return {
        maps: {
            provider,
            ...(provider === 'google' && browserKey ? { browser_key: browserKey } : {}),
            fallback_tiles: {
                light: cleanTileUrl(tilesRaw.light),
                dark: cleanTileUrl(tilesRaw.dark),
            },
        },
        branding: {
            name: cleanString(brandingRaw.name, 80) ?? DEFAULT_BRAND_NAME,
            logo_url: cleanUrl(brandingRaw.logo_url) ?? null,
            primary,
        },
        controller: sanitizeController(body.controller),
        api_base: cleanUrl(body.api_base) ?? fallbackApiBase,
        source,
    };
}

export function fallbackConfig(apiBase = ''): RuntimeConfig {
    const info = buildInfo();
    return {
        maps: { provider: 'fallback', fallback_tiles: { light: null, dark: null } },
        branding: { name: DEFAULT_BRAND_NAME, logo_url: null, primary: null },
        controller: null,
        api_base: apiBase,
        source: { url: info.sourceBase, version: info.version, commit: info.commit },
    };
}

/** Lê a base da API de <meta name="nexus-api-base">, window.__NEXUS_API_BASE__ ou __WEB_CONFIG__. */
export function readApiBase(): string {
    let base = '';
    if (typeof document !== 'undefined') {
        const meta = document.querySelector?.('meta[name="nexus-api-base"]') as HTMLMetaElement | null;
        const content = meta?.content?.trim();
        if (content) base = content;
    }
    if (!base && typeof window !== 'undefined' && typeof window.__NEXUS_API_BASE__ === 'string') base = window.__NEXUS_API_BASE__.trim();
    if (!base && typeof __WEB_CONFIG__ !== 'undefined' && typeof __WEB_CONFIG__.NEXUS_API_BASE === 'string') base = __WEB_CONFIG__.NEXUS_API_BASE.trim();
    return base.replace(/\/+$/, '');
}

export interface LoadOptions {
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    apiBase?: string;
    now?: () => number;
}

/**
 * Busca o config público com timeout curto. Em falha devolve fallback seguro
 * (mapa fallback, branding neutro Nexus, sem chave) e loaded=false para a UI
 * mostrar login offline + Tentar novamente.
 */
export async function loadRuntimeConfig(options: LoadOptions = {}): Promise<LoadedRuntimeConfig> {
    const initialBase = (options.apiBase ?? readApiBase()).replace(/\/+$/, '');
    const fetchImpl = options.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
    const timeoutMs = options.timeoutMs ?? 5_000;
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), timeoutMs);
    try {
        const url = `${initialBase}/${API_NAMESPACE}/config`;
        const response = await fetchImpl(url, { method: 'GET', headers: new Headers({ Accept: 'application/json' }), signal: abort.signal, credentials: 'omit', cache: 'no-store' });
        if (!response.ok) throw new Error(`config ${response.status}`);
        const json = (await response.json()) as unknown;
        const raw = json && typeof json === 'object' && 'data' in (json as Record<string, unknown>) ? (json as { data: unknown }).data : json;
        if (raw && typeof raw === 'object' && 'error' in (raw as Record<string, unknown>)) {
            const err = (raw as { error?: { message?: unknown } }).error;
            throw new Error(typeof err?.message === 'string' ? err.message : 'config error');
        }
        const config = sanitizeConfig(raw, initialBase);
        return { config, loaded: true, apiBase: config.api_base || initialBase };
    } catch (err) {
        return {
            config: fallbackConfig(initialBase),
            loaded: false,
            apiBase: initialBase,
            error: err instanceof Error ? err.message : 'config indisponível',
        };
    } finally {
        clearTimeout(timer);
    }
}

/** Problema de controlador LGPD, ou null quando o config está apto ao login. */
export function controllerProblem(config: Pick<RuntimeConfig, 'controller'>): string | null {
    const c = config.controller;
    if (!c) return 'O operador ainda não configurou o controlador de dados (controller).';
    if (!c.name) return 'O controlador de dados está sem razão social configurada.';
    if (!c.privacy_url || !isSafeUrl(c.privacy_url)) return 'A política de privacidade do controlador não está configurada.';
    if (!c.terms_url || !isSafeUrl(c.terms_url)) return 'Os termos de uso do controlador não estão configurados.';
    if (!c.dpo_email && !c.contact_channel) return 'O e-mail do DPO (ou canal de agente de pequeno porte) não está configurado.';
    if (c.dpo_email && !EMAIL.test(c.dpo_email)) return 'O e-mail do DPO configurado é inválido.';
    return null;
}

/** Em produção o login é bloqueado sem controlador/política/termos/DPO; em dev permite testar. */
export function loginBlockedReason(config: Pick<RuntimeConfig, 'controller'>, production: boolean): string | null {
    if (!production) return null;
    return controllerProblem(config);
}

/** URL da oferta de código-fonte AGPL (repo + tag/commit exatos, nunca host legado). */
export function sourceLink(config: Pick<RuntimeConfig, 'source'>): string {
    const info = buildInfo();
    const repo = config.source.url && !config.source.url.toLowerCase().includes(LEGACY_HOST) ? config.source.url.replace(/\/+$/, '') : info.sourceBase;
    const ref = config.source.commit || config.source.version || (info.commit !== 'dev' ? info.commit : '');
    if (!ref) return `${repo}/tree/main`;
    return `${repo}/tree/${encodeURIComponent(ref)}`;
}
