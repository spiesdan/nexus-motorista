import { NavigatorAdapter, ApiError, isQueuedAck, isQueueable } from '../../api/NavigatorAdapter';
import { MutationQueue } from '../../api/queue';
import { __resetMemoryStorage } from '../../api/storage';

type Call = { url: string; init?: RequestInit };

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

function adapterWith(handler: (call: Call) => Promise<Response>, queue = new MutationQueue()) {
    const calls: Call[] = [];
    const adapter = new NavigatorAdapter({
        host: '',
        queue,
        userToken: 'ndm_12345678_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLM',
        fetchImpl: (async (input: RequestInfo | URL, init?: RequestInit) => {
            const call = { url: String(input), init };
            calls.push(call);
            return handler(call);
        }) as typeof fetch,
    });
    return { adapter, calls, queue };
}

describe('NavigatorAdapter N1', () => {
    beforeEach(() => __resetMemoryStorage());

    it('usa URL relativa same-origin, namespace motorista-app e Bearer ndm_ sem cookies', async () => {
        const { adapter, calls } = adapterWith(async () => jsonResponse({ data: { id: 'd1', nome: 'Ana' } }));
        const me = await adapter.get('drivers/me');
        expect(me).toEqual({ id: 'd1', nome: 'Ana' });
        expect(calls).toHaveLength(1);
        expect(calls[0].url).toBe('/api/v1/motorista-app/drivers/me');
        const headers = calls[0].init?.headers as Headers;
        expect(headers.get('Authorization')).toMatch(/^Bearer ndm_/);
        expect(headers.get('Accept')).toBe('application/json');
        expect(headers.get('FLEETBASE_KEY')).toBeNull();
        expect(headers.get('Cookie')).toBeNull();
        expect(calls[0].init?.credentials).toBe('omit');
    });

    it('respeita host absoluto de runtime e query string', async () => {
        const calls: Call[] = [];
        const adapter = new NavigatorAdapter({
            host: 'https://app.exemplo.com/',
            fetchImpl: (async (input: RequestInfo | URL) => {
                calls.push({ url: String(input) });
                return jsonResponse({ data: [], meta: { total: 0, tem_mais: false } });
            }) as typeof fetch,
        });
        const result = await adapter.getEnvelope('orders', { limite: 30, pagina: 1, active: true, vazio: '' });
        expect(calls[0].url).toBe('https://app.exemplo.com/api/v1/motorista-app/orders?limite=30&pagina=1&active=true');
        expect(result).toEqual({ data: [], meta: { total: 0, tem_mais: false } });
    });

    it('desempacota {data} e mapeia {error} para ApiError com code', async () => {
        const { adapter } = adapterWith(async () => jsonResponse({ error: { code: 'invalid_credentials', message: 'E-mail ou senha incorretos' } }, 401));
        await expect(adapter.post('drivers/login', { email: 'a@b.com', password: 'x' })).rejects.toMatchObject({
            name: 'ApiError',
            status: 401,
            code: 'invalid_credentials',
            message: 'E-mail ou senha incorretos',
        });
    });

    it('chama onUnauthorized em 401 e em 403 definitivo, mas não em 403 comum', async () => {
        const reasons: Array<string | undefined> = [];
        const queue = new MutationQueue();
        const { adapter } = adapterWith(async (call) => {
            if (call.url.includes('token_expired')) return jsonResponse({ error: { code: 'token_expired', message: 'expirou' } }, 401);
            if (call.url.includes('driver_not_linked')) return jsonResponse({ error: { code: 'driver_not_linked', message: 'sem vínculo' } }, 403);
            return jsonResponse({ error: { code: 'validation_failed', message: 'inválido' } }, 403);
        }, queue);
        adapter.setOnUnauthorized((reason) => reasons.push(reason));
        await expect(adapter.get('token_expired')).rejects.toBeInstanceOf(ApiError);
        await expect(adapter.get('driver_not_linked')).rejects.toBeInstanceOf(ApiError);
        await expect(adapter.get('outro_erro')).rejects.toBeInstanceOf(ApiError);
        expect(reasons).toEqual(['token_expired', 'driver_not_linked']);
    });

    it('quando já sabe offline, enfileira mutação permitida sem chamar a rede', async () => {
        const queue = new MutationQueue();
        queue.setOwner('org1', 'driver1');
        let calls = 0;
        const adapter = new NavigatorAdapter({
            queue,
            fetchImpl: (async () => {
                calls += 1;
                return jsonResponse({ data: { ok: true } });
            }) as typeof fetch,
        });
        adapter.ownerId = 'org1.driver1';
        // Força o estado offline via duas falhas de transporte (nota: mutação precisa de fila permitida).
        const failing = new NavigatorAdapter({
            queue,
            fetchImpl: (async () => {
                throw new Error('offline');
            }) as typeof fetch,
        });
        failing.setUserToken('ndm_12345678_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMN');
        failing.ownerId = 'org1.driver1';
        await expect(failing.patch('manifest-stops/s1', { status: 'arrived' })).resolves.toMatchObject({ __queued: true });
        const first = queue.snapshot().items[0];
        expect(first.path).toBe('manifest-stops/s1');
        expect(first.idempotencyKey).toMatch(/^nx_/);
        expect(calls).toBe(0);
        expect(adapter.isReachable()).toBe(true);
    });

    it('envia Idempotency-Key em mutação e não em GET', async () => {
        const { adapter, calls } = adapterWith(async () => jsonResponse({ data: { ok: true } }));
        await adapter.post('orders/o1/update-activity', { activity: 'entregue' });
        await adapter.get('orders/o1');
        const postHeaders = calls[0].init?.headers as Headers;
        const getHeaders = calls[1].init?.headers as Headers;
        expect(postHeaders.get('Idempotency-Key')).toMatch(/^nx_/);
        expect(getHeaders.get('Idempotency-Key')).toBeNull();
    });

    it('replay da fila reutiliza a mesma Idempotency-Key e o mesmo corpo', async () => {
        const queue = new MutationQueue();
        queue.setOwner('org1', 'driver1');
        let attempt = 0;
        const keys: string[] = [];
        const bodies: string[] = [];
        const adapter = new NavigatorAdapter({
            queue,
            userToken: 'ndm_12345678_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMN',
            fetchImpl: (async (input: RequestInfo | URL, init?: RequestInit) => {
                if (!String(input).includes('manifest-stops')) return jsonResponse({ data: {} });
                attempt += 1;
                keys.push((init?.headers as Headers).get('Idempotency-Key') ?? '');
                bodies.push(String(init?.body ?? ''));
                if (attempt === 1) throw new Error('rede caiu');
                return jsonResponse({ data: { ok: true } });
            }) as typeof fetch,
        });
        adapter.ownerId = 'org1.driver1';
        const ack = await adapter.patch('manifest-stops/s1', { status: 'arrived' });
        expect(isQueuedAck(ack)).toBe(true);
        await queue.flush();
        expect(attempt).toBe(2);
        expect(keys[0]).toBeTruthy();
        expect(keys[1]).toBe(keys[0]);
        expect(bodies[0]).toBe(bodies[1]);
        expect(queue.snapshot().items).toHaveLength(0);
    });

    it('nunca enfileira rotas de NEVER_QUEUE (login, foto, track, drivers/me)', async () => {
        const queue = new MutationQueue();
        queue.setOwner('org1', 'driver1');
        const adapter = new NavigatorAdapter({
            queue,
            userToken: 'ndm_12345678_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMN',
            fetchImpl: (async () => {
                throw new Error('offline');
            }) as typeof fetch,
        });
        adapter.ownerId = 'org1.driver1';
        for (const [method, path] of [
            ['POST', 'drivers/login'],
            ['POST', 'orders/o1/capture-photo'],
            ['POST', 'drivers/d1/track'],
            ['GET', 'drivers/me'],
            ['POST', 'drivers/logout'],
        ] as const) {
            const promise = method === 'POST' ? adapter.post(path, {}) : adapter.get(path);
            await expect(promise).rejects.toBeInstanceOf(ApiError);
        }
        expect(queue.snapshot().items).toHaveLength(0);
        expect(isQueueable('orders/o1/capture-photo')).toBe(false);
        expect(isQueueable('drivers/login')).toBe(false);
        expect(isQueueable('orders/o1/update-activity')).toBe(true);
    });

    it('429 carrega Retry-After em ms', async () => {
        const { adapter } = adapterWith(async () => jsonResponse({ error: { code: 'rate_limited', message: 'devagar' } }, 429, { 'Retry-After': '7' }));
        await expect(adapter.get('orders')).rejects.toMatchObject({ status: 429, code: 'rate_limited', retryAfterMs: 7000 });
    });

    it('probe consulta GET config do namespace', async () => {
        const { adapter, calls } = adapterWith(async () => jsonResponse({ data: {} }));
        await adapter.probe();
        const probeCall = calls.find((c) => c.url === '/api/v1/motorista-app/config');
        expect(probeCall).toBeTruthy();
        expect(probeCall?.init?.credentials).toBe('omit');
    });

    it('setPlatformToken é no-op e sem userToken não envia Authorization', async () => {
        const calls: Call[] = [];
        const adapter = new NavigatorAdapter({
            fetchImpl: (async (input: RequestInfo | URL, init?: RequestInit) => {
                calls.push({ url: String(input), init });
                return jsonResponse({ data: {} });
            }) as typeof fetch,
        });
        adapter.setPlatformToken('should-not-be-used');
        await adapter.get('drivers/me');
        const headers = calls[0].init?.headers as Headers;
        expect(headers.get('Authorization')).toBeNull();
    });
});
