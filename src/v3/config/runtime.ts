/**
 * Runtime config público do app do motorista (white-label/LGPD).
 *
 * Vem de `GET /api/v1/expedicao/motorista-app/config` (same-origin, sem segredo,
 * sem token; BFF do motorista do Nexus #1393). Em desenvolvimento, o mesmo
 * fetch aceita a fixture determinística (ver `fixture.ts`), atrás do mesmo
 * caminho.
 *
 * Allowlist fechada: nada de token/segredo/chave privada. Chave pública de
 * mapa, quando existir, é restrita por domínio e vem só daqui.
 */
export const NEXUS_BFF_BASE = '/api/v1/expedicao/motorista-app';
export const NEXUS_RUNTIME_CONFIG_PATH = `${NEXUS_BFF_BASE}/config`;
export const NEXUS_SOURCE_URL = 'https://github.com/spiesdan/nexus-motorista';

export interface NexusController {
    name?: string;
    cnpj?: string | null;
    dpo_email?: string | null;
    dpo_name?: string | null;
    contact_channel?: string | null;
    privacy_url?: string | null;
    terms_url?: string | null;
    support_url?: string | null;
}

export interface NexusBranding {
    name: string;
    logo_url?: string | null;
    primary?: string | null;
}

export interface NexusRuntimeConfig {
    app: {
        name: string;
        version?: string;
        commit?: string;
        source_url: string;
    };
    branding: NexusBranding;
    controller: NexusController;
    maps?: {
        provider?: 'osm' | 'google' | 'fallback';
        browser_key?: string | null;
        tiles_light?: string | null;
        tiles_dark?: string | null;
    };
    aviso?: {
        versao: string;
        hash: string;
        retencao?: Record<string, number>;
    } | null;
    /** Vazio = same-origin. O BFF é o único destino de rede do app. */
    api_base?: string;
    /** Somente em desenvolvimento/local: habilita a fixture determinística atrás do adapter. */
    fixture?: boolean;
}

export const DEFAULT_RUNTIME_CONFIG: NexusRuntimeConfig = {
    app: {
        name: 'Motorista',
        source_url: NEXUS_SOURCE_URL,
    },
    branding: { name: 'Motorista', logo_url: null, primary: null },
    controller: {},
    maps: { provider: 'osm' },
    api_base: '',
};

function safeUrl(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const v = value.trim();
    if (!v) return null;
    // Só http(s) absoluto. Nunca javascript:, data: ou URL relativa usada como href sem base.
    return /^https?:\/\//i.test(v) ? v : null;
}

function text(value: unknown, fallback = ''): string {
    return typeof value === 'string' ? value.trim().slice(0, 200) : fallback;
}

/** Normaliza o payload público (envelope `{data}` ou config direto) sem confiar em campos livres. */
export function parseRuntimeConfig(payload: unknown): NexusRuntimeConfig {
    const root = (payload && typeof payload === 'object' && 'data' in (payload as Record<string, unknown>)
        ? (payload as { data: unknown }).data
        : payload) as Record<string, any> | null;
    if (!root || typeof root !== 'object') return { ...DEFAULT_RUNTIME_CONFIG, controller: {} };

    const branding = (root.branding ?? {}) as Record<string, unknown>;
    const controller = (root.controller ?? {}) as Record<string, unknown>;
    const app = (root.app ?? {}) as Record<string, unknown>;
    const source = (root.source ?? {}) as Record<string, unknown>;
    const maps = (root.maps ?? {}) as Record<string, unknown>;
    const fallbackTiles = (maps.fallback_tiles ?? {}) as Record<string, unknown>;
    const avisoRaw = (root.aviso ?? null) as Record<string, unknown> | null;

    const name = text(branding.name) || text(app.name) || DEFAULT_RUNTIME_CONFIG.branding.name;
    const sourceUrl = safeUrl(source.url) ?? safeUrl(app.source_url) ?? NEXUS_SOURCE_URL;
    const version = text(source.version) || text(app.version) || undefined;
    const commit = text(source.commit) || text(app.commit) || undefined;
    const avisoVersao = avisoRaw ? text(avisoRaw.versao) : '';
    const avisoHash = avisoRaw ? text(avisoRaw.hash) : '';
    const aviso = avisoVersao && /^[0-9a-f]{64}$/i.test(avisoHash)
        ? { versao: avisoVersao, hash: avisoHash.toLowerCase(), ...(avisoRaw && typeof avisoRaw.retencao === 'object' && avisoRaw.retencao ? { retencao: avisoRaw.retencao as Record<string, number> } : {}) }
        : null;

    return {
        app: {
            name: text(app.name) || name,
            version,
            commit,
            source_url: sourceUrl,
        },
        branding: {
            name,
            logo_url: safeUrl(branding.logo_url),
            primary: typeof branding.primary === 'string' && /^#[0-9a-fA-F]{6}$/.test(branding.primary) ? branding.primary : null,
        },
        controller: {
            name: text(controller.name),
            cnpj: text(controller.cnpj) || null,
            dpo_email: text(controller.dpo_email) || null,
            dpo_name: text(controller.dpo_name) || null,
            contact_channel: text(controller.contact_channel) || null,
            privacy_url: safeUrl(controller.privacy_url),
            terms_url: safeUrl(controller.terms_url),
            support_url: safeUrl(controller.support_url),
        },
        maps: {
            provider: maps.provider === 'google' ? 'google' : 'osm',
            browser_key: text(maps.browser_key) || null,
            tiles_light: safeUrl(maps.tiles_light) ?? safeUrl(fallbackTiles.light),
            tiles_dark: safeUrl(maps.tiles_dark) ?? safeUrl(fallbackTiles.dark),
        },
        aviso,
        api_base: '',
        fixture: root.fixture === true,
    };
}

/**
 * Carrega o config público. Falha de rede/HTTP cai no default neutro (o app
 * continua white-label do próprio nome; nunca inventa controlador/DPO).
 */
export async function loadRuntimeConfig(fetchImpl: typeof fetch = fetch): Promise<NexusRuntimeConfig> {
    try {
        const response = await fetchImpl(NEXUS_RUNTIME_CONFIG_PATH, {
            method: 'GET',
            headers: { Accept: 'application/json' },
            credentials: 'omit',
            cache: 'no-store',
        });
        if (!response.ok) return { ...DEFAULT_RUNTIME_CONFIG, controller: {} };
        const json = await response.json();
        const config = parseRuntimeConfig(json);
        // Fixture só vale em desenvolvimento local, nunca em produção.
        if (config.fixture && typeof __DEV__ !== 'undefined' && !__DEV__) config.fixture = false;
        return config;
    } catch {
        return { ...DEFAULT_RUNTIME_CONFIG, controller: {} };
    }
}

/** Config que nunca lança: usada no boot antes de qualquer render. */
export function configOrDefaults(config?: NexusRuntimeConfig | null): NexusRuntimeConfig {
    return config ?? { ...DEFAULT_RUNTIME_CONFIG, controller: {} };
}
