import { getSession, setSession, clearSession, __resetTokenMemory, SESSION_STORAGE_KEY } from '../../api/tokenStore';
import { MutationQueue, MAX_ATTEMPTS, sanitizeQueueBody, setIdFactory } from '../../api/queue';
import { readJSON, writeJSON, clearPrefix, __resetMemoryStorage, LOCAL_PREFIX } from '../../api/storage';

function makeStorage() {
    const map = new Map<string, string>();
    return {
        get length() {
            return map.size;
        },
        clear: () => map.clear(),
        getItem: (key: string) => (map.has(key) ? (map.get(key) as string) : null),
        key: (i: number) => Array.from(map.keys())[i] ?? null,
        removeItem: (key: string) => {
            map.delete(key);
        },
        setItem: (key: string, value: string) => {
            map.set(key, String(value));
        },
        _map: map,
    };
}

describe('tokenStore — somente sessionStorage/memória', () => {
    afterEach(() => {
        delete (globalThis as any).window;
        __resetTokenMemory();
    });

    it('grava ndm_ em sessionStorage e nunca em localStorage; reload recupera e clear remove', () => {
        const local = makeStorage();
        const session = makeStorage();
        (globalThis as any).window = { localStorage: local, sessionStorage: session };
        setSession({ token: 'ndm_12345678_abcdef', orgId: 'org1', driverId: 'd1', expiresAt: new Date(Date.now() + 60_000).toISOString() });
        expect(session.getItem(SESSION_STORAGE_KEY)).toContain('ndm_');
        expect(local.getItem(SESSION_STORAGE_KEY)).toBeNull();
        expect(local.length).toBe(0);
        expect(getSession()).toMatchObject({ token: 'ndm_12345678_abcdef', orgId: 'org1', driverId: 'd1' });
        clearSession();
        expect(session.getItem(SESSION_STORAGE_KEY)).toBeNull();
        expect(getSession()).toBeNull();
    });

    it('sessão expirada é apagada e não é devolvida', () => {
        const local = makeStorage();
        const session = makeStorage();
        (globalThis as any).window = { localStorage: local, sessionStorage: session };
        setSession({ token: 'ndm_12345678_x', expiresAt: new Date(Date.now() - 1000).toISOString() });
        expect(getSession()).toBeNull();
        expect(session.getItem(SESSION_STORAGE_KEY)).toBeNull();
    });

    it('usa memória quando sessionStorage não existe (SSR/teste)', () => {
        setSession({ token: 'ndm_12345678_mem' });
        expect(getSession()?.token).toBe('ndm_12345678_mem');
        clearSession();
        expect(getSession()).toBeNull();
    });
});

describe('MutationQueue N1', () => {
    beforeEach(() => {
        __resetMemoryStorage();
    });

    it('isola fila por org+motorista e não herda itens do dono anterior', () => {
        const q = new MutationQueue();
        q.setOwner('org1', 'd1');
        q.enqueue({ method: 'PATCH', path: 'manifest-stops/s1', body: { status: 'arrived' }, label: 'Chegada' });
        expect(q.snapshot().items).toHaveLength(1);
        q.setOwner('org1', 'd2');
        expect(q.snapshot().items).toHaveLength(0);
        q.setOwner('org2', 'd1');
        expect(q.snapshot().items).toHaveLength(0);
        q.setOwner('org1', 'd1');
        expect(q.snapshot().items).toHaveLength(1);
        expect(q.snapshot().items[0].path).toBe('manifest-stops/s1');
    });

    it('descarta entradas locais com mais de 7 dias ao carregar', () => {
        const old = Date.now() - 8 * 24 * 60 * 60 * 1000;
        writeJSON(`${LOCAL_PREFIX}queue.org1.d1`, [
            { id: 'q_old', idempotencyKey: 'k1', method: 'PATCH', path: 'manifest-stops/old', label: 'old', createdAt: old, attempts: 0, status: 'pending' },
            { id: 'q_new', idempotencyKey: 'k2', method: 'PATCH', path: 'manifest-stops/new', label: 'new', createdAt: Date.now(), attempts: 0, status: 'pending' },
        ]);
        const q = new MutationQueue();
        q.setOwner('org1', 'd1');
        expect(q.snapshot().items.map((i) => i.id)).toEqual(['q_new']);
    });

    it('flush é sequencial, mantém ordem e remove itens enviados', async () => {
        const q = new MutationQueue();
        q.setOwner('org1', 'd1');
        const seen: string[] = [];
        q.setSender(async (item) => {
            seen.push(item.path);
            return { ok: true };
        });
        q.enqueue({ method: 'PATCH', path: 'manifest-stops/s1', body: { status: 'arrived' }, label: 'Chegada' });
        q.enqueue({ method: 'POST', path: 'orders/o1/update-activity', body: { activity: 'entregue' }, label: 'Entrega' });
        await q.flush();
        expect(seen).toEqual(['manifest-stops/s1', 'orders/o1/update-activity']);
        expect(q.snapshot().items).toHaveLength(0);
    });

    it('retry reenvia com a mesma Idempotency-Key; falha 4xx vira failed sem retentar', async () => {
        setIdFactory(() => 'fixed-id');
        const q = new MutationQueue();
        q.setOwner('org1', 'd1');
        const keys: string[] = [];
        let first = true;
        q.setSender(async (item) => {
            keys.push(item.idempotencyKey);
            if (first) {
                first = false;
                return { ok: false, status: undefined, message: 'rede caiu' };
            }
            return { ok: true };
        });
        q.enqueue({ method: 'POST', path: 'orders/o1/update-activity', body: { activity: 'entregue' }, label: 'Entrega' });
        await q.flush();
        expect(q.snapshot().items[0]).toMatchObject({ status: 'pending', attempts: 1 });
        await q.flush();
        expect(keys).toHaveLength(2);
        expect(keys[0]).toBe(keys[1]);
        expect(q.snapshot().items).toHaveLength(0);

        q.setSender(async () => ({ ok: false, status: 422, message: 'inválido' }));
        q.enqueue({ method: 'POST', path: 'orders/o1/fail', body: { motivo: 'outro' }, label: 'Devolução' });
        await q.flush();
        expect(q.snapshot().items[0]).toMatchObject({ status: 'failed', lastStatus: 422, attempts: 1 });
        expect(q.snapshot().failedCount).toBe(1);
    });

    it('401/403 definitivo pausa o dreno e mantém o item pendente (sem loop)', async () => {
        const q = new MutationQueue();
        q.setOwner('org1', 'd1');
        let calls = 0;
        q.setSender(async () => {
            calls += 1;
            return { ok: false, status: 401, code: 'token_expired', message: 'expirou', auth: true };
        });
        q.enqueue({ method: 'PATCH', path: 'manifest-stops/s1', body: { status: 'arrived' }, label: 'Chegada' });
        await q.flush();
        expect(calls).toBe(1);
        expect(q.snapshot().paused).toBe(true);
        expect(q.snapshot().items[0].status).toBe('pending');
        await q.flush();
        expect(calls).toBe(1);
    });

    it('429 respeita Retry-After e mantém na fila para depois', async () => {
        const q = new MutationQueue();
        q.setOwner('org1', 'd1');
        let calls = 0;
        q.setSender(async () => {
            calls += 1;
            return { ok: false, status: 429, code: 'rate_limited', message: 'calma', retryAfterMs: 60_000 };
        });
        q.enqueue({ method: 'PATCH', path: 'manifest-stops/s1', body: { status: 'arrived' }, label: 'Chegada' });
        await q.flush();
        const item = q.snapshot().items[0];
        expect(item.status).toBe('pending');
        expect(item.nextAttemptAt).toBeGreaterThan(Date.now() + 50_000);
        await q.flush();
        expect(calls).toBe(1);
    });

    it('clear no logout apaga a fila persistida do escopo e sanitização remove foto/base64', async () => {
        const q = new MutationQueue();
        q.setOwner('org1', 'd1');
        const clean = sanitizeQueueBody({ activity: 'entregue', photos: ['AAAA'], foto_base64: 'BBBB', note: 'ok' });
        expect(clean).toEqual({ activity: 'entregue', note: 'ok' });
        q.enqueue({ method: 'POST', path: 'orders/o1/update-activity', body: clean, label: 'Entrega' });
        expect(readJSON(`${LOCAL_PREFIX}queue.org1.d1`, [])).toHaveLength(1);
        q.clear();
        expect(readJSON(`${LOCAL_PREFIX}queue.org1.d1`, [])).toHaveLength(0);
        expect(q.snapshot().items).toHaveLength(0);
        clearPrefix(`${LOCAL_PREFIX}queue.`);
    });

    it('retryFailed devolve tentativas e limpa erro', async () => {
        const q = new MutationQueue();
        q.setOwner('org1', 'd1');
        q.setSender(async () => ({ ok: false, status: 500, message: 'erro' }));
        q.enqueue({ method: 'PATCH', path: 'manifest-stops/s1', body: { status: 'arrived' }, label: 'Chegada' });
        for (let i = 0; i < MAX_ATTEMPTS; i += 1) await q.flush();
        expect(q.snapshot().items[0].status).toBe('failed');
        expect(q.snapshot().items[0].attempts).toBe(MAX_ATTEMPTS);
        q.retryFailed();
        expect(q.snapshot().items[0]).toMatchObject({ status: 'pending', attempts: 0 });
    });
});
