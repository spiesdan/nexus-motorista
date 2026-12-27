/**
 * Sessão do motorista Nexus (A-03): credencial `ndm_` emitida pelo BFF.
 *
 * Regras invioláveis:
 * - `ndm_` vive SOMENTE em memória e `sessionStorage` (recarregar mantém a aba;
 *   fechar a aba limpa). NUNCA `localStorage`, cookie, URL/query ou log.
 * - Sem refresh silencioso: expirou (expires_at) ou o BFF respondeu 401/403,
 *   a credencial é limpa e o app volta ao login com aviso.
 * - Logout explícito revoga no BFF (best effort) e limpa credencial, caches e fila.
 */
export const CREDENTIAL_STORAGE_KEY = 'nexus.motorista.credencial.v1';
const NDM_RE = /^ndm_[0-9a-f]{8}_[A-Za-z0-9_-]{43}$/;
const MAX_TTL_MS = 24 * 60 * 60 * 1000;

export interface NexusCredential {
    token: string;
    expires_at: string;
    driver?: { id: string; nome?: string; user_id?: string };
    organization?: { id: string; nome?: string; timezone?: string; locale?: string };
}

let memory: NexusCredential | null = null;

function storage(): Storage | null {
    try {
        if (typeof sessionStorage === 'undefined') return null;
        return sessionStorage;
    } catch {
        return null;
    }
}

function isValidCredential(value: unknown, now = Date.now()): value is NexusCredential {
    if (!value || typeof value !== 'object') return false;
    const c = value as Partial<NexusCredential>;
    if (typeof c.token !== 'string' || !NDM_RE.test(c.token)) return false;
    if (typeof c.expires_at !== 'string') return false;
    const expires = Date.parse(c.expires_at);
    if (!Number.isFinite(expires) || expires <= now) return false;
    // Teto absoluto de 24h a partir de agora + folga de relógio de 5 min.
    if (expires - now > MAX_TTL_MS + 5 * 60 * 1000) return false;
    return true;
}

export function readCredential(now = Date.now()): NexusCredential | null {
    if (memory && isValidCredential(memory, now)) return memory;
    memory = null;
    const st = storage();
    if (!st) return null;
    try {
        const raw = st.getItem(CREDENTIAL_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!isValidCredential(parsed, now)) {
            st.removeItem(CREDENTIAL_STORAGE_KEY);
            return null;
        }
        memory = { token: parsed.token, expires_at: parsed.expires_at, driver: parsed.driver, organization: parsed.organization };
        return memory;
    } catch {
        return null;
    }
}

export function saveCredential(credential: NexusCredential): NexusCredential {
    memory = credential;
    const st = storage();
    if (st) {
        try {
            st.setItem(
                CREDENTIAL_STORAGE_KEY,
                JSON.stringify({
                    token: credential.token,
                    expires_at: credential.expires_at,
                    driver: credential.driver,
                    organization: credential.organization,
                })
            );
        } catch {
            // Sem sessionStorage: segue só em memória.
        }
    }
    return credential;
}

export function clearCredential(): void {
    memory = null;
    const st = storage();
    if (st) {
        try {
            st.removeItem(CREDENTIAL_STORAGE_KEY);
        } catch {
            // ignore
        }
    }
}

export function getToken(): string | undefined {
    return readCredential()?.token;
}

/** Aviso mostrado no login quando a sessão expira/é revogada. */
export type NexusSignedOutReason = 'expirada' | 'revogada' | 'logout' | null;

export function describeSignedOut(reason: NexusSignedOutReason): string | null {
    if (reason === 'expirada') return 'Sua sessão expirou. Entre novamente para continuar.';
    if (reason === 'revogada') return 'Sua sessão foi encerrada. Entre novamente para continuar.';
    if (reason === 'logout') return 'Você saiu com segurança.';
    return null;
}
