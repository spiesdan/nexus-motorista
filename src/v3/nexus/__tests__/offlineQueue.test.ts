import { MAX_ATTEMPTS, OfflineQueue, type QueuedMutation, type SendResult } from '../offlineQueue';

class FakeStorage implements Storage {
    private map = new Map<string, string>();
    get length() {
        return this.map.size;
    }
    clear() {
        this.map.clear();
    }
    getItem(key: string) {
        return this.map.has(key) ? this.map.get(key)! : null;
    }
    key(index: number) {
        return [...this.map.keys()][index] ?? null;
    }
    removeItem(key: string) {
        this.map.delete(key);
    }
    setItem(key: string, value: string) {
        this.map.set(key, String(value));
    }
}

function novaFila(storage = new FakeStorage()) {
    const queue = new OfflineQueue({ storageKey: 'fila.teste', storage });
    queue.setOwner('driver-a');
    return { storage, queue };
}

describe('fila offline idempotente do app motorista', () => {
    it('enfileira com Idempotency-Key, persiste e recarrega como pendente', () => {
        const { storage, queue } = novaFila();
        const item = queue.enqueue({ method: 'POST', path: '/api/v1/expedicao/motorista-app/orders/o1/update-activity', body: { activity: 'entregue' }, label: 'Entrega', ownerId: 'driver-a', idempotencyKey: 'k-1' });
        expect(item.idempotencyKey).toBe('k-1');
        expect(queue.snapshot().pendingCount).toBe(1);
        expect(storage.getItem('fila.teste')).toContain('"idempotencyKey":"k-1"');
        expect(storage.getItem('fila.teste')).not.toMatch(/ndm_|token/i);

        const recarregada = new OfflineQueue({ storageKey: 'fila.teste', storage });
        recarregada.setOwner('driver-a');
        expect(recarregada.snapshot().pendingCount).toBe(1);
        expect(recarregada.snapshot().items[0]?.idempotencyKey).toBe('k-1');
    });

    it('envia em ordem, reaproveita a chave e remove o item concluído', async () => {
        const { storage, queue } = novaFila();
        const sent: QueuedMutation[] = [];
        queue.setSender(async (item) => {
            sent.push({ ...item });
            return { ok: true };
        });
        queue.enqueue({ method: 'PATCH', path: '/stops/s1', body: { status: 'arrived' }, label: 'Cheguei', ownerId: 'driver-a', idempotencyKey: 'k-1' });
        queue.enqueue({ method: 'POST', path: '/orders/o1/update-activity', body: { activity: 'entregue' }, label: 'Entregue', ownerId: 'driver-a', idempotencyKey: 'k-2' });
        await queue.flush();
        expect(sent.map((i) => i.label)).toEqual(['Cheguei', 'Entregue']);
        expect(sent.map((i) => i.idempotencyKey)).toEqual(['k-1', 'k-2']);
        expect(queue.snapshot().pendingCount).toBe(0);
        expect(queue.snapshot().items).toEqual([]);
        expect(storage.getItem('fila.teste')).toBe('[]');
    });

    it('falha de transporte mantém pendente e o retry reusa a MESMA chave', async () => {
        const { queue } = novaFila();
        const chaves: string[] = [];
        let online = false;
        queue.setSender(async (item) => {
            chaves.push(item.idempotencyKey);
            return online ? { ok: true } : { ok: false, message: 'Sem conexão' };
        });
        queue.enqueue({ method: 'POST', path: '/orders/o1/update-activity', body: { activity: 'entregue' }, label: 'Entrega', ownerId: 'driver-a', idempotencyKey: 'k-replay' });
        await queue.flush();
        expect(queue.snapshot().pendingCount).toBe(1);
        expect(queue.snapshot().items[0]?.attempts).toBe(1);
        expect(queue.snapshot().items[0]?.lastError).toBe('Sem conexão');

        online = true;
        await queue.flush();
        expect(chaves).toEqual(['k-replay', 'k-replay']);
        expect(queue.snapshot().pendingCount).toBe(0);
    });

    it('4xx permanente vira falha; retryItem/retryFailed/removeItem funcionam', async () => {
        const { queue } = novaFila();
        let responder: SendResult = { ok: false, status: 422, message: 'Dados inválidos', code: 'validation_failed' };
        const sent: string[] = [];
        queue.setSender(async (item) => {
            sent.push(item.idempotencyKey);
            return responder;
        });
        queue.enqueue({ method: 'POST', path: '/orders/o1/fail', body: { motivo: 'recusado' }, label: 'Devolver', ownerId: 'driver-a', idempotencyKey: 'k-422' });
        await queue.flush();
        expect(sent).toEqual(['k-422']);
        expect(queue.snapshot().failedCount).toBe(1);
        expect(queue.snapshot().items[0]?.status).toBe('failed');

        // Falha permanente não é reenviada sozinha.
        await queue.flush();
        expect(sent).toEqual(['k-422']);

        responder = { ok: true };
        expect(queue.retryItem(queue.snapshot().items[0]!.id)).toBe(true);
        expect(queue.snapshot().pendingCount).toBe(1);
        await queue.flush();
        expect(sent).toEqual(['k-422', 'k-422']);
        expect(queue.snapshot().pendingCount).toBe(0);

        responder = { ok: false, status: 409, message: 'Conflito', code: 'state_conflict' };
        queue.enqueue({ method: 'POST', path: '/orders/o2/fail', body: { motivo: 'outro' }, label: 'Devolver 2', ownerId: 'driver-a', idempotencyKey: 'k-409' });
        queue.enqueue({ method: 'POST', path: '/orders/o3/fail', body: { motivo: 'outro' }, label: 'Devolver 3', ownerId: 'driver-a', idempotencyKey: 'k-409b' });
        await queue.flush();
        expect(queue.snapshot().failedCount).toBe(2);
        responder = { ok: true };
        queue.retryFailed();
        expect(queue.snapshot().pendingCount).toBe(2);
        expect(queue.snapshot().failedCount).toBe(0);
        await queue.flush();
        expect(queue.snapshot().pendingCount).toBe(0);

        const alvo = queue.enqueue({ method: 'POST', path: '/x', label: 'x', ownerId: 'driver-a' });
        expect(queue.removeItem(alvo.id)).toBe(true);
        expect(queue.snapshot().items).toHaveLength(0);
    });

    it('401/403 pausa a fila e preserva o item para o mesmo motorista', async () => {
        const { queue } = novaFila();
        let chamadas = 0;
        queue.setSender(async () => {
            chamadas += 1;
            return { ok: false, status: 401, message: 'Sessão expirada', code: 'unauthenticated' };
        });
        queue.enqueue({ method: 'POST', path: '/orders/o1/update-activity', body: { activity: 'entregue' }, label: 'Entrega', ownerId: 'driver-a', idempotencyKey: 'k-401' });
        await queue.flush();
        expect(chamadas).toBe(1);
        expect(queue.isPaused()).toBe(true);
        expect(queue.snapshot().paused).toBe(true);
        expect(queue.snapshot().pendingCount).toBe(1);
        expect(queue.snapshot().failedCount).toBe(0);

        await queue.flush();
        expect(chamadas).toBe(1);
        queue.resume();
        queue.setSender(async () => {
            chamadas += 1;
            return { ok: true };
        });
        await queue.flush();
        expect(chamadas).toBe(2);
        expect(queue.snapshot().pendingCount).toBe(0);
    });

    it('não envia trabalho de outro motorista (stranded) e limpa no logout', async () => {
        const { storage, queue } = novaFila();
        const sent: string[] = [];
        queue.setSender(async (item) => {
            sent.push(item.label);
            return { ok: true };
        });
        queue.enqueue({ method: 'POST', path: '/orders/o1/update-activity', body: { activity: 'entregue' }, label: 'Trabalho do A', ownerId: 'driver-a' });
        queue.setOwner('driver-b');
        expect(queue.snapshot().strandedCount).toBe(1);
        expect(queue.snapshot().pendingCount).toBe(0);
        await queue.flush();
        expect(sent).toEqual([]);

        queue.setOwner('driver-a');
        await queue.flush();
        expect(sent).toEqual(['Trabalho do A']);

        queue.enqueue({ method: 'POST', path: '/x', label: 'Fica', ownerId: 'driver-a' });
        queue.clear();
        expect(queue.snapshot().items).toEqual([]);
        expect(storage.getItem('fila.teste')).toBe('[]');
    });

    it('item preso em syncing após recarregar volta a pendente', () => {
        const storage = new FakeStorage();
        storage.setItem(
            'fila.teste',
            JSON.stringify([
                {
                    id: 'q1',
                    idempotencyKey: 'k',
                    method: 'POST',
                    path: '/x',
                    label: 'x',
                    createdAt: 1,
                    attempts: 1,
                    status: 'syncing',
                    ownerId: 'driver-a',
                },
            ])
        );
        const queue = new OfflineQueue({ storageKey: 'fila.teste', storage });
        expect(queue.snapshot().items[0]?.status).toBe('pending');
    });

    it('MAX_ATTEMPTS transforma falha transitória persistente em falha', async () => {
        const { queue } = novaFila();
        queue.setSender(async () => ({ ok: false, message: 'Timeout' }));
        queue.enqueue({ method: 'POST', path: '/x', label: 'x', ownerId: 'driver-a' });
        for (let i = 0; i < MAX_ATTEMPTS; i += 1) await queue.flush();
        expect(queue.snapshot().failedCount).toBe(1);
        expect(queue.snapshot().items[0]?.attempts).toBe(MAX_ATTEMPTS);
    });
});
