/**
 * Fila offline do app motorista (web): mutações sem foto ficam duráveis no
 * localStorage, estritamente em ordem, com a MESMA Idempotency-Key desde o
 * enfileiramento. O corpo nunca leva token/segredo; cada item é escopado ao
 * `ownerId` (driver id do token) para nunca enviar trabalho de um motorista
 * com a sessão de outro. Logout limpa a fila; 401/403 pausa e preserva os
 * itens do mesmo motorista até o novo login.
 */
import { novoIdempotencyKey } from './api';

export type QueueMethod = 'POST' | 'PATCH';
export type QueueStatus = 'pending' | 'syncing' | 'failed';

export interface QueuedMutation {
    id: string;
    idempotencyKey: string;
    method: QueueMethod;
    path: string;
    body?: unknown;
    label: string;
    createdAt: number;
    attempts: number;
    status: QueueStatus;
    lastError?: string;
    lastStatus?: number;
    lastCode?: string;
    ownerId?: string;
}

export interface QueueSnapshot {
    items: QueuedMutation[];
    pendingCount: number;
    failedCount: number;
    strandedCount: number;
    isFlushing: boolean;
    paused: boolean;
    revision: number;
}

export type SendResult = { ok: true } | { ok: false; status?: number; message: string; code?: string };
export type SendFn = (item: QueuedMutation) => Promise<SendResult>;

export const MAX_ATTEMPTS = 8;
export const QUEUE_STORAGE_KEY = 'nexus.motorista.fila.v1';

function storagePadrao(): Storage | null {
    try {
        if (typeof localStorage === 'undefined') return null;
        return localStorage;
    } catch {
        return null;
    }
}

function lerItens(storage: Storage | null, key: string): QueuedMutation[] {
    if (!storage) return [];
    try {
        const raw = storage.getItem(key);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.filter((i): i is QueuedMutation => Boolean(i && typeof i === 'object' && typeof i.id === 'string' && typeof i.path === 'string' && typeof i.idempotencyKey === 'string')).map((i) => (i.status === 'syncing' ? { ...i, status: 'pending' } : i));
    } catch {
        return [];
    }
}

let contador = 0;
function novoItemId(): string {
    contador += 1;
    return `qf_${Date.now().toString(36)}_${contador.toString(36)}`;
}

export class OfflineQueue {
    private items: QueuedMutation[];
    private listeners = new Set<(snapshot: QueueSnapshot) => void>();
    private send: SendFn | null = null;
    private flushing = false;
    private paused = false;
    private ownerId: string | undefined;
    private revision = 0;
    private readonly storage: Storage | null;
    private readonly storageKey: string;

    constructor(opts: { storageKey?: string; storage?: Storage | null } = {}) {
        this.storageKey = opts.storageKey ?? QUEUE_STORAGE_KEY;
        this.storage = opts.storage === undefined ? storagePadrao() : opts.storage;
        this.items = lerItens(this.storage, this.storageKey);
        if (this.items.some((i) => i.status === 'syncing')) this.persist();
    }

    private persist(): void {
        if (!this.storage) return;
        try {
            this.storage.setItem(this.storageKey, JSON.stringify(this.items));
        } catch {
            // Sem espaço no armazenamento local: a fila segue em memória nesta aba.
        }
    }

    private notify(): void {
        this.revision += 1;
        const snap = this.snapshot();
        for (const listener of this.listeners) {
            try {
                listener(snap);
            } catch {
                // Um assinante quebrado não pode parar a fila dos outros.
            }
        }
    }

    subscribe(fn: (snapshot: QueueSnapshot) => void): () => void {
        this.listeners.add(fn);
        return () => {
            this.listeners.delete(fn);
        };
    }

    snapshot(): QueueSnapshot {
        const mine = this.items.filter((i) => this.isMine(i));
        return {
            items: this.items.map((i) => ({ ...i })),
            pendingCount: mine.filter((i) => i.status !== 'failed').length,
            failedCount: mine.filter((i) => i.status === 'failed').length,
            strandedCount: this.items.filter((i) => !this.isMine(i)).length,
            isFlushing: this.flushing,
            paused: this.paused,
            revision: this.revision,
        };
    }

    setSender(send: SendFn): void {
        this.send = send;
    }

    setOwner(ownerId: string | undefined): void {
        if (this.ownerId === ownerId) return;
        this.ownerId = ownerId;
        this.notify();
    }

    private isMine(item: QueuedMutation): boolean {
        return item.ownerId === undefined || item.ownerId === this.ownerId;
    }

    pause(): void {
        if (this.paused) return;
        this.paused = true;
        this.notify();
    }

    resume(): void {
        if (!this.paused) return;
        this.paused = false;
        this.notify();
    }

    isPaused(): boolean {
        return this.paused;
    }

    enqueue(input: { method: QueueMethod; path: string; body?: unknown; label: string; ownerId?: string; idempotencyKey?: string }): QueuedMutation {
        const item: QueuedMutation = {
            id: novoItemId(),
            idempotencyKey: input.idempotencyKey ?? novoIdempotencyKey(),
            method: input.method,
            path: input.path,
            body: input.body,
            label: input.label,
            createdAt: Date.now(),
            attempts: 0,
            status: 'pending',
            ownerId: input.ownerId,
        };
        this.items.push(item);
        this.persist();
        this.notify();
        return item;
    }

    async flush(): Promise<void> {
        if (this.flushing || !this.send || this.paused) return;
        this.flushing = true;
        this.notify();
        try {
            for (;;) {
                const item = this.items.find((i) => i.status === 'pending' && this.isMine(i));
                if (!item) break;
                item.status = 'syncing';
                item.attempts += 1;
                this.persist();
                this.notify();

                const result = await this.send(item);

                if (result.ok) {
                    this.items = this.items.filter((i) => i.id !== item.id);
                    this.persist();
                    this.notify();
                    continue;
                }

                item.lastError = result.message;
                item.lastStatus = result.status;
                item.lastCode = result.code;

                if (result.status === 401 || result.status === 403) {
                    item.status = 'pending';
                    this.persist();
                    this.paused = true;
                    this.notify();
                    break;
                }

                const permanente = typeof result.status === 'number' && result.status >= 400 && result.status < 500 && result.status !== 408 && result.status !== 429;
                if (permanente || item.attempts >= MAX_ATTEMPTS) {
                    item.status = 'failed';
                    this.persist();
                    this.notify();
                    continue;
                }

                item.status = 'pending';
                this.persist();
                this.notify();
                break;
            }
        } finally {
            this.flushing = false;
            this.notify();
        }
    }

    retryFailed(): void {
        let mudou = false;
        for (const item of this.items) {
            if (item.status === 'failed' && this.isMine(item)) {
                item.status = 'pending';
                item.attempts = 0;
                item.lastError = undefined;
                item.lastStatus = undefined;
                item.lastCode = undefined;
                mudou = true;
            }
        }
        if (mudou) {
            this.persist();
            this.notify();
        }
    }

    retryItem(id: string): boolean {
        const item = this.items.find((i) => i.id === id && i.status !== 'syncing');
        if (!item) return false;
        item.status = 'pending';
        item.attempts = 0;
        item.lastError = undefined;
        item.lastStatus = undefined;
        item.lastCode = undefined;
        this.persist();
        this.notify();
        return true;
    }

    removeItem(id: string): boolean {
        const item = this.items.find((i) => i.id === id);
        if (!item || item.status === 'syncing') return false;
        this.items = this.items.filter((i) => i.id !== id);
        this.persist();
        this.notify();
        return true;
    }

    clear(): void {
        this.items = [];
        this.persist();
        this.notify();
    }
}

export const mutationQueue = new OfflineQueue();
