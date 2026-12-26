/**
 * Credencial ndm_ do motorista. SOMENTE sessionStorage (web) ou memória.
 * Nunca localStorage, cookie ou IndexedDB. Chave única da aba/sessão.
 */
export interface StoredSession {
    token: string;
    orgId?: string;
    driverId?: string;
    expiresAt?: string;
}

export const SESSION_STORAGE_KEY = 'nexus.motorista.session';
const memory = new Map<string, string>();

function sessionStore(): Storage | null {
    try {
        if (typeof window !== 'undefined' && window.sessionStorage) return window.sessionStorage;
    } catch {
        /* bloqueado */
    }
    return null;
}

function writeRaw(value: string): void {
    memory.set(SESSION_STORAGE_KEY, value);
    const store = sessionStore();
    if (store) {
        try {
            store.setItem(SESSION_STORAGE_KEY, value);
        } catch {
            /* memória */
        }
    }
}

function readRaw(): string | null {
    const store = sessionStore();
    if (store) {
        try {
            const value = store.getItem(SESSION_STORAGE_KEY);
            if (value !== null) return value;
        } catch {
            /* memória */
        }
    }
    return memory.has(SESSION_STORAGE_KEY) ? (memory.get(SESSION_STORAGE_KEY) as string) : null;
}

function removeRaw(): void {
    memory.delete(SESSION_STORAGE_KEY);
    const store = sessionStore();
    if (store) {
        try {
            store.removeItem(SESSION_STORAGE_KEY);
        } catch {
            /* ignore */
        }
    }
}

function expired(session: StoredSession, now = Date.now()): boolean {
    if (!session.expiresAt) return false;
    const t = Date.parse(session.expiresAt);
    return Number.isFinite(t) && t <= now;
}

export function getSession(now = Date.now()): StoredSession | null {
    const raw = readRaw();
    if (!raw) return null;
    try {
        const parsed = JSON.parse(raw) as Partial<StoredSession>;
        if (!parsed || typeof parsed.token !== 'string' || !parsed.token) {
            removeRaw();
            return null;
        }
        const session: StoredSession = {
            token: parsed.token,
            orgId: typeof parsed.orgId === 'string' ? parsed.orgId : undefined,
            driverId: typeof parsed.driverId === 'string' ? parsed.driverId : undefined,
            expiresAt: typeof parsed.expiresAt === 'string' ? parsed.expiresAt : undefined,
        };
        if (expired(session, now)) {
            removeRaw();
            return null;
        }
        return session;
    } catch {
        removeRaw();
        return null;
    }
}

export function setSession(session: StoredSession): void {
    writeRaw(JSON.stringify({ token: session.token, orgId: session.orgId, driverId: session.driverId, expiresAt: session.expiresAt }));
}

export function clearSession(): void {
    removeRaw();
}

/** Teste: limpa fallback em memória (sessionStorage mockado é controlado pelo teste). */
export function __resetTokenMemory(): void {
    memory.clear();
}
