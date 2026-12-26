/**
 * Armazenamento local do N1 web.
 *
 * Usa localStorage quando existe (navegador) e memória como fallback para
 * testes/SSR. O token NÃO mora aqui: fica em tokenStore (sessionStorage/memória).
 */
const memory = new Map<string, string>();

function localStore(): Storage | null {
    try {
        if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
    } catch {
        /* acesso bloqueado: cai na memória */
    }
    return null;
}

export const LOCAL_PREFIX = 'nexus.motorista.';

export function readRaw(key: string): string | null {
    const store = localStore();
    if (store) {
        try {
            return store.getItem(key);
        } catch {
            /* ignore */
        }
    }
    return memory.has(key) ? (memory.get(key) as string) : null;
}

export function writeRaw(key: string, value: string): void {
    memory.set(key, value);
    const store = localStore();
    if (store) {
        try {
            store.setItem(key, value);
        } catch {
            /* quota/privado: mantém memória */
        }
    }
}

export function removeKey(key: string): void {
    memory.delete(key);
    const store = localStore();
    if (store) {
        try {
            store.removeItem(key);
        } catch {
            /* ignore */
        }
    }
}

export function readJSON<T>(key: string, fallback: T): T {
    const raw = readRaw(key);
    if (raw === null) return fallback;
    try {
        return JSON.parse(raw) as T;
    } catch {
        return fallback;
    }
}

export function writeJSON(key: string, value: unknown): void {
    writeRaw(key, JSON.stringify(value));
}

export function remove(key: string): void {
    removeKey(key);
}

export function listKeys(prefix: string = ''): string[] {
    const keys = new Set<string>(memory.keys());
    const store = localStore();
    if (store) {
        try {
            for (let i = 0; i < store.length; i += 1) {
                const key = store.key(i);
                if (key) keys.add(key);
            }
        } catch {
            /* ignore */
        }
    }
    return [...keys].filter((key) => key.startsWith(prefix));
}

export function clearPrefix(prefix: string): number {
    let removed = 0;
    for (const key of listKeys(prefix)) {
        removeKey(key);
        removed += 1;
    }
    return removed;
}

/** Limpa caches/fila/ciência local de um motorista/org. */
export function clearDriverScope(orgId?: string, driverId?: string): void {
    if (!orgId || !driverId) return;
    clearPrefix(`${LOCAL_PREFIX}queue.${orgId}.${driverId}`);
    removeKey(`${LOCAL_PREFIX}notice.${orgId}.${driverId}`);
    removeKey(`${LOCAL_PREFIX}last-position.${orgId}.${driverId}`);
}

/** Testes: esvazia o fallback em memória. */
export function __resetMemoryStorage(): void {
    memory.clear();
}
