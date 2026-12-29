import { ApiError, novoIdempotencyKey, requestJson } from '../api';

function fakeFetch(calls: Array<{ url: string; init?: RequestInit }>, responder: (url: string, init?: RequestInit) => Response | Promise<Response>): typeof fetch {
    return (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        calls.push({ url, init });
        return responder(url, init);
    }) as typeof fetch;
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

describe('cliente HTTP do BFF do motorista', () => {
    it('GET usa Bearer, credentials omit, cache no-store e desempacota { data, meta }', async () => {
        const calls: Array<{ url: string; init?: RequestInit }> = [];
        const fetchImpl = fakeFetch(calls, () => json({ data: [{ id: 'm1' }], meta: { total: 1 } }));
        const res = await requestJson<Array<{ id: string }>>('/api/v1/expedicao/motorista-app/drivers/d1/manifests', { token: 'ndm_sintetico', fetchImpl });
        expect(res.data).toEqual([{ id: 'm1' }]);
        expect(res.meta).toEqual({ total: 1 });
        expect(res.replay).toBe(false);
        expect(calls[0]?.url).toContain('/api/v1/expedicao/motorista-app/drivers/d1/manifests');
        const init = calls[0]!.init!;
        expect(init.method).toBe('GET');
        expect(init.credentials).toBe('omit');
        expect(init.cache).toBe('no-store');
        const headers = init.headers as Record<string, string>;
        expect(headers.Authorization).toBe('Bearer ndm_sintetico');
        expect(headers['Idempotency-Key']).toBeUndefined();
        expect(init.body).toBeUndefined();
    });

    it('mutação envia JSON, Idempotency-Key e sinaliza replay', async () => {
        const calls: Array<{ url: string; init?: RequestInit }> = [];
        const fetchImpl = fakeFetch(calls, () => json({ data: { status: 'entregue' } }, 200, { 'Idempotency-Replayed': 'true' }));
        const res = await requestJson('/api/v1/expedicao/motorista-app/orders/o1/update-activity', {
            method: 'POST',
            token: 'ndm_sintetico',
            body: { activity: 'entregue' },
            idempotencyKey: 'k-1',
            fetchImpl,
        });
        expect(res.data).toEqual({ status: 'entregue' });
        expect(res.replay).toBe(true);
        const init = calls[0]!.init!;
        expect(init.method).toBe('POST');
        expect(init.body).toBe(JSON.stringify({ activity: 'entregue' }));
        const headers = init.headers as Record<string, string>;
        expect(headers['Content-Type']).toBe('application/json');
        expect(headers['Idempotency-Key']).toBe('k-1');
        expect(headers.Authorization).toBe('Bearer ndm_sintetico');
    });

    it('erro HTTP vira ApiError com status/code/mensagem do envelope { error }', async () => {
        const fetchImpl = fakeFetch([], () => json({ error: { code: 'state_conflict', message: 'Essa versão não é mais a atual.' } }, 409));
        await expect(requestJson('/x', { method: 'POST', token: 'ndm_sintetico', body: {}, idempotencyKey: 'k', fetchImpl })).rejects.toMatchObject({
            name: 'ApiError',
            status: 409,
            code: 'state_conflict',
            message: 'Essa versão não é mais a atual.',
            isTransport: false,
        });
    });

    it('401/403/422 usam mensagem padrão quando o servidor não manda uma', async () => {
        for (const [status, trecho] of [
            [401, /expirou/],
            [403, /encerrada/],
            [422, /inválidos/],
        ] as const) {
            const fetchImpl = fakeFetch([], () => json({}, status));
            let erro: unknown;
            try {
                await requestJson('/x', { token: 'ndm_sintetico', fetchImpl });
            } catch (e) {
                erro = e;
            }
            expect(erro).toBeInstanceOf(ApiError);
            expect((erro as ApiError).status).toBe(status);
            expect((erro as Error).message).toMatch(trecho);
            expect((erro as ApiError).isTransport).toBe(false);
        }
    });

    it('falha de rede vira ApiError.isTransport sem vazar corpo ou token', async () => {
        const fetchImpl = fakeFetch([], () => {
            throw new Error('network down');
        });
        let erro: unknown;
        try {
            await requestJson('/x', { method: 'PATCH', token: 'ndm_sintetico', body: { a: 1 }, idempotencyKey: 'k', fetchImpl });
        } catch (e) {
            erro = e;
        }
        expect(erro).toBeInstanceOf(ApiError);
        expect((erro as ApiError).isTransport).toBe(true);
        expect((erro as ApiError).code).toBe('network_error');
        expect((erro as Error).message).not.toContain('ndm_sintetico');
    });

    it('resposta sem envelope { data } vira invalid_response', async () => {
        const fetchImpl = fakeFetch([], () => json({ ok: true }));
        await expect(requestJson('/x', { fetchImpl })).rejects.toMatchObject({ code: 'invalid_response' });
    });

    it('novoIdempotencyKey é única, curta o bastante e sem segredo', () => {
        const a = novoIdempotencyKey();
        const b = novoIdempotencyKey();
        expect(a).not.toBe(b);
        expect(a.length).toBeGreaterThan(8);
        expect(a.length).toBeLessThanOrEqual(200);
        expect(a).not.toMatch(/ndm_/);
    });
});
