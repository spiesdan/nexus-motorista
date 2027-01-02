import Config from 'react-native-config';

/** Prefixo único do BFF do motorista no Nexus (same-origin do build). */
export const NEXUS_BFF_PATH = '/api/v1/expedicao/motorista-app';
/** Nome da variável de build com a origem HTTPS do Nexus. Não há default. */
export const NEXUS_BFF_ORIGIN_ENV = 'NEXUS_BFF_ORIGIN';

type Env = Record<string, unknown> | undefined;

/**
 * Normaliza a origem do build para a base do BFF Nexus.
 *
 * Aceita apenas HTTPS, sem credenciais/query/hash e sem path (ou o próprio
 * prefixo do BFF). Qualquer outra entrada é rejeitada — não existe fallback
 * para host externo nem override por deep link/storage.
 */
export function normalizeNexusBffBaseUrl(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed) return null;

    let parsed: URL;
    try {
        parsed = new URL(trimmed);
    } catch {
        return null;
    }

    if (parsed.protocol !== 'https:' || !parsed.hostname) return null;
    if (parsed.username || parsed.password || parsed.search || parsed.hash) return null;

    const path = parsed.pathname.replace(/\/+$/, '');
    if (path && path !== NEXUS_BFF_PATH) return null;

    return `${parsed.origin}${NEXUS_BFF_PATH}`;
}

/** Lê a origem do BFF apenas da configuração de build (react-native-config). */
export function resolveBuildBffBaseUrl(env: Env = Config as Env): string | null {
    const value = env && typeof env === 'object' ? env[NEXUS_BFF_ORIGIN_ENV] : undefined;
    return normalizeNexusBffBaseUrl(value);
}

/** True somente para URLs absolutas HTTPS dentro do prefixo do BFF Nexus (e da mesma origem, quando informada). */
export function isNexusBffUrl(value: unknown, allowedBase?: string | null): boolean {
    if (typeof value !== 'string') return false;
    let parsed: URL;
    try {
        parsed = new URL(value);
    } catch {
        return false;
    }
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return false;
    if (allowedBase) {
        let base: URL;
        try {
            base = new URL(allowedBase);
        } catch {
            return false;
        }
        if (parsed.origin !== base.origin) return false;
    }
    if (parsed.pathname === NEXUS_BFF_PATH) return true;
    return parsed.pathname.startsWith(`${NEXUS_BFF_PATH}/`);
}
