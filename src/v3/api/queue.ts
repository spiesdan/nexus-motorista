/**
 * Fila offline mínima do N1.
 *
 * - Sequencial (chegar antes de entregar); mesma Idempotency-Key em todo retry.
 * - Escopo por org+motorista; nunca mistura filas de motoristas diferentes.
 * - Entradas locais expiram em 7 dias.
 * - Foto nunca entra na fila (NEVER_QUEUE no adapter + sanitização de corpo).
 * - 401/403 definitivo pausa o dreno sem apagar a fila em silêncio.
 */
import { readJSON, writeJSON, removeKey, LOCAL_PREFIX } from './storage';

export type QueueStatus = 'pending' | 'syncing' | 'failed';

export interface QueuedMutation {
    id: string;
    idempotencyKey: string;
    method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    path: string;
    body?: unknown;
    label: string;
    labelKey?: string;
    createdAt: number;
    attempts: number;
    status: QueueStatus;
    lastError?: string;
    lastStatus?: number;
    lastCode?: string;
    nextAttemptAt?: number;
    /** Scope org.driver dono do item. */
    ownerId?: string;
}

export interface QueueSnapshot {
    items: QueuedMutation[];
    pendingCount: number;
    failedCount: number;
    isFlushing: boolean;
    paused: boolean;
    revision: number;
}

export const MAX_ATTEMPTS = 8;
export const QUEUE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const STORAGE_PREFIX = `${LOCAL_PREFIX}queue.`;

export type SendResult = { ok: true } | { ok: false; status?: number; message: string; code?: string; auth?: boolean; retryAfterMs?: number };
export type SendFn = (item: QueuedMutation) => Promise<SendResult>;

let makeId = (): string => {
    const random = Math.random().toString(36).slice(2, 10);
    return `q_${Date.now().toString(36)}_${random}`;
};

/** Test seam. */
export function setIdFactory(fn: () => string) {
    makeId = fn;
}

function scopeOf(orgId?: string, driverId?: string): string | null {
    if (!driverId) return null;
    return `${orgId ?? 'sem-org'}.${driverId}`;
}

function storageKey(scope: string): string {
    return `${STORAGE_PREFIX}${scope}`;
}

/** Remove qualquer foto/base64 antes de persistir (defesa em profundidade). */
export function sanitizeQueueBody(value: unknown): unknown {
    if (typeof value === 'string') {
        if (value.startsWith('data:image/') || value.length > 200_000) return undefined;
        return value;
    }
    if (Array.isArray(value)) {
        return value.map(sanitizeQueueBody).filter((item) => item !== undefined);
    }
    if (value && typeof value === 'object') {
        const out: Record<string, unknown> = {};
        for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
            if (/^(photos?|photo_base64|foto_base64|base64|signature|assinatura|image|imagem)$/i.test(key)) continue;
            const clean = sanitizeQueueBody(child);
            if (clean !== undefined) out[key] = clean;
        }
        return out;
    }
    return value;
}

export class MutationQueue {
    private items: QueuedMutation[] = [];
    private listeners = new Set<(s: QueueSnapshot) => void>();
    private flushing = false;
    private paused = false;
    private revision = 0;
    private send: SendFn | null = null;
    private ownerId: string | undefined;
    private scope: string | null = null;

    constructor() {
        this.items = [];
    }

    setSender(send: SendFn | null) {
        this.send = send;
    }

    /**
     * Define o dono atual (org + motorista). Troca de dono descarta o estado em
     * memória do anterior e carrega apenas a fila persistida do novo escopo.
     */
    setOwner(orgId?: string, driverId?: string): void {
        const next = scopeOf(orgId, driverId);
        if (next === this.scope) return;
        this.scope = next;
        this.ownerId = next ?? undefined;
        this.paused = false;
        this.items = next ? this.load(next) : [];
        this.notify();
    }

    currentScope(): string | null {
        return this.scope;
    }

    private load(scope: string): QueuedMutation[] {
        const raw = readJSON<QueuedMutation[]>(storageKey(scope), []);
        if (!Array.isArray(raw)) return [];
        const now = Date.now();
        const kept = raw
            .filter((item) => item && typeof item.id === 'string' && typeof item.idempotencyKey === 'string' && now - Number(item.createdAt) < QUEUE_MAX_AGE_MS)
            .map((item) => ({ ...item, ownerId: scope, status: item.status === 'syncing' ? 'pending' : item.status })) as QueuedMutation[];
        if (kept.length !== raw.length) writeJSON(storageKey(scope), kept);
        return kept;
    }

    private expire(now = Date.now()): boolean {
        const before = this.items.length;
        this.items = this.items.filter((item) => now - item.createdAt < QUEUE_MAX_AGE_MS);
        if (this.items.length !== before) {
            this.persist();
            return true;
        }
        return false;
    }

    snapshot(): QueueSnapshot {
        this.expire();
        return {
            items: this.items.map((item) => ({ ...item })),
            pendingCount: this.items.filter((i) => i.status !== 'failed').length,
            failedCount: this.items.filter((i) => i.status === 'failed').length,
            isFlushing: this.flushing,
            paused: this.paused,
            revision: this.revision,
        };
    }

    subscribe(fn: (s: QueueSnapshot) => void): () => void {
        this.listeners.add(fn);
        return () => {
            this.listeners.delete(fn);
        };
    }

    enqueue(input: {
        method: QueuedMutation['method'];
        path: string;
        body?: unknown;
        label: string;
        labelKey?: string;
        idempotencyKey?: string;
        ownerId?: string;
    }): QueuedMutation {
        const item: QueuedMutation = {
            id: makeId(),
            idempotencyKey: input.idempotencyKey ?? makeId(),
            method: input.method,
            path: input.path,
            body: sanitizeQueueBody(input.body),
            label: input.label,
            labelKey: input.labelKey,
            createdAt: Date.now(),
            attempts: 0,
            status: 'pending',
            ownerId: input.ownerId ?? this.ownerId,
        };
        this.items.push(item);
        this.persist();
        return item;
    }

    private isMine(item: QueuedMutation): boolean {
        return item.ownerId === undefined || item.ownerId === this.ownerId;
    }

    pausedState(): boolean {
        return this.paused;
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

    async flush(): Promise<void> {
        if (this.flushing || !this.send || !this.scope || this.paused) return;
        this.expire();
        this.flushing = true;
        this.notify();
        try {
            for (;;) {
                if (this.paused) break;
                const now = Date.now();
                // Cabeça da fila: nunca deixa um item posterior ultrapassar o primeiro pendente.
                const head = this.items.find((i) => i.status === 'pending' && this.isMine(i));
                if (!head) break;
                if (head.nextAttemptAt && head.nextAttemptAt > now) break;
                const item = head;

                item.status = 'syncing';
                item.attempts += 1;
                this.persist();

                const result = await this.send(item);

                if (result.ok) {
                    this.items = this.items.filter((i) => i.id !== item.id);
                    this.persist();
                    continue;
                }

                item.lastError = result.message;
                item.lastStatus = result.status;
                item.lastCode = result.code;

                if (result.auth || result.status === 401 || result.status === 403) {
                    item.status = 'pending';
                    this.paused = true;
                    this.persist();
                    break;
                }

                if (result.status === 429) {
                    item.status = 'pending';
                    item.nextAttemptAt = Date.now() + (result.retryAfterMs && result.retryAfterMs > 0 ? result.retryAfterMs : 5_000);
                    this.persist();
                    break;
                }

                const permanent = typeof result.status === 'number' && result.status >= 400 && result.status < 500 && result.status !== 408;
                if (permanent || item.attempts >= MAX_ATTEMPTS) {
                    item.status = 'failed';
                    this.persist();
                    continue;
                }

                item.status = 'pending';
                this.persist();
                break;
            }
        } finally {
            this.flushing = false;
            this.notify();
        }
    }

    retryFailed(): void {
        let changed = false;
        for (const item of this.items) {
            if (item.status === 'failed') {
                item.status = 'pending';
                item.attempts = 0;
                item.nextAttemptAt = undefined;
                changed = true;
            }
        }
        if (changed) this.persist();
    }

    discard(id: string): void {
        const before = this.items.length;
        this.items = this.items.filter((i) => i.id !== id);
        if (this.items.length !== before) this.persist();
    }

    clear(): void {
        this.items = [];
        if (this.scope) removeKey(storageKey(this.scope));
        this.persist();
    }

    /** Limpa a fila persistida de um escopo (troca de motorista/logout). */
    clearScope(orgId?: string, driverId?: string): void {
        const keyScope = scopeOf(orgId, driverId);
        if (!keyScope) return;
        removeKey(storageKey(keyScope));
        if (this.scope === keyScope) {
            this.items = [];
            this.notify();
        }
    }

    private persist() {
        if (this.scope) writeJSON(storageKey(this.scope), this.items);
        this.notify();
    }

    private notify() {
        this.revision += 1;
        const snap: QueueSnapshot = {
            items: this.items.map((item) => ({ ...item })),
            pendingCount: this.items.filter((i) => i.status !== 'failed').length,
            failedCount: this.items.filter((i) => i.status === 'failed').length,
            isFlushing: this.flushing,
            paused: this.paused,
            revision: this.revision,
        };
        for (const fn of this.listeners) fn(snap);
    }
}

/** Fila única do app web. */
export const mutationQueue = new MutationQueue();
