import { NavigatorAdapter, isQueuedAck } from '../../api/NavigatorAdapter';
import { MutationQueue } from '../../api/queue';
import { __resetMemoryStorage } from '../../api/storage';
import { shouldRefreshAfterQueueChange, wireQueueRecovery } from '../networkRecovery';

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('A1 — drenagem automática ao voltar a rede', () => {
    beforeEach(() => __resetMemoryStorage());

    it('online drena a fila automaticamente com a mesma Idempotency-Key e sem depender do cache do probe', async () => {
        const queue = new MutationQueue();
        queue.setOwner('org1', 'd1');
        let online = false;
        const calls: Array<{ url: string; key?: string; cache?: string; credentials?: string }> = [];
        const adapter = new NavigatorAdapter({
            queue,
            userToken: 'ndm_12345678_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMN',
            fetchImpl: (async (input: RequestInfo | URL, init?: RequestInit) => {
                const url = String(input);
                const headers = init?.headers as Headers;
                calls.push({ url, key: headers.get('Idempotency-Key') ?? undefined, cache: init?.cache, credentials: init?.credentials as string | undefined });
                if (url.endsWith('/manifest-stops/s1')) {
                    if (!online) throw new Error('offline');
                    return jsonResponse({ data: { manifest_id: 'm1', stop_id: 's1', status: 'arrived' } });
                }
                if (url.endsWith('/config')) {
                    if (!online) throw new Error('offline');
                    return jsonResponse({ data: { maps: { provider: 'fallback' } } });
                }
                return jsonResponse({ data: {} });
            }) as typeof fetch,
        });
        adapter.ownerId = 'org1.d1';
        const target = new EventTarget();
        const off = wireQueueRecovery({ adapter, queue, target });
        const ack = await adapter.patch('manifest-stops/s1', { status: 'arrived' });
        expect(isQueuedAck(ack)).toBe(true);
        const key = queue.snapshot().items[0].idempotencyKey;
        expect(queue.snapshot().items).toHaveLength(1);
        expect(calls[0].cache).toBe('no-store');
        expect(calls[0].credentials).toBe('omit');

        // Rede volta: navegador emite online -> drena sem clique manual, reutilizando a mesma chave.
        online = true;
        target.dispatchEvent(new Event('online'));
        for (let i = 0; i < 30 && queue.snapshot().items.length > 0; i += 1) {
            await new Promise((resolve) => setTimeout(resolve, 0));
        }
        expect(queue.snapshot().items).toHaveLength(0);
        const sent = calls.filter((c) => c.url.endsWith('/manifest-stops/s1'));
        expect(sent.length).toBeGreaterThanOrEqual(2);
        expect(sent[0].key).toBe(key);
        expect(sent[1].key).toBe(key);
        const probe = calls.find((c) => c.url.endsWith('/config'));
        expect(probe?.cache).toBe('no-store');
        expect(probe?.credentials).toBe('omit');
        off();
    });

    it('fila pausada por 401/403 não drena no online (mesmo motorista reentra; outro limpa)', async () => {
        const queue = new MutationQueue();
        queue.setOwner('org1', 'd1');
        let sends = 0;
        const adapter = new NavigatorAdapter({
            queue,
            userToken: 'ndm_12345678_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMN',
            fetchImpl: (async () => {
                sends += 1;
                return jsonResponse({ data: {} });
            }) as typeof fetch,
        });
        queue.setSender(async () => {
            sends += 1;
            return { ok: false, status: 401, code: 'token_expired', message: 'expirou', auth: true };
        });
        queue.enqueue({ method: 'POST', path: 'orders/o1/update-activity', body: { activity: 'entregue' }, label: 'Entrega' });
        await queue.flush();
        expect(queue.pausedState()).toBe(true);
        const before = sends;
        const target = new EventTarget();
        const off = wireQueueRecovery({ adapter, queue, target });
        target.dispatchEvent(new Event('online'));
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(sends).toBe(before);
        expect(queue.snapshot().items).toHaveLength(1);
        off();
    });

    it('A2: sucesso da fila só pede atualização das consultas quando autenticado e a fila diminuiu', () => {
        expect(shouldRefreshAfterQueueChange(1, 0, true)).toBe(true);
        expect(shouldRefreshAfterQueueChange(1, 0, false)).toBe(false);
        expect(shouldRefreshAfterQueueChange(0, 1, true)).toBe(false);
        expect(shouldRefreshAfterQueueChange(1, 1, true)).toBe(false);
    });
});
