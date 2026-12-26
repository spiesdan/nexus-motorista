/**
 * Cliente HTTP do namespace N1 /api/v1/motorista-app/* (fork AGPL).
 *
 * - URL relativa (same-origin) ou base absoluta vinda de runtime config/meta.
 * - Bearer ndm_ somente do usuário; sem platform token, sem FLEETBASE_KEY.
 * - Envelope Nexus: sucesso {data, meta?} -> devolve data; erro {error:{code,message,details?}} -> ApiError.
 * - Idempotency-Key em toda mutação; fila só para mutações permitidas; NEVER_QUEUE nunca enfileira.
 */
import { mutationQueue, type MutationQueue, type QueuedMutation } from './queue';

export class ApiError extends Error {
    readonly status?: number;
    readonly isTransport: boolean;
    readonly code?: string;
    readonly data?: unknown;
    readonly retryAfterMs?: number;

    constructor(message: string, status?: number, isTransport = false, code?: string, data?: unknown, retryAfterMs?: number) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.isTransport = isTransport;
        this.code = code;
        this.data = data;
        this.retryAfterMs = retryAfterMs;
    }
}

export interface QueuedAck {
    __queued: true;
    id: string;
    idempotencyKey: string;
}

export function isQueuedAck(value: unknown): value is QueuedAck {
    return !!value && typeof value === 'object' && (value as QueuedAck).__queued === true;
}

const MUTATIONS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Rotas que NUNCA entram na fila offline (contrato N1 §5 + Segurança §13). */
export const NEVER_QUEUE: RegExp[] = [
    /\/drivers\/login\b/,
    /\/drivers\/logout\b/,
    /\/drivers\/[^/]+\/switch-organization\b/,
    /\/change-password\b/,
    /\/notification-preferences\b/,
    /\/orders\/[^/]+\/capture-photo\b/,
    /\/orders\/[^/]+\/capture-(?:signature|qr|scan)\b/,
    /\/drivers\/[^/]+\/track\b/,
    /\/files\/base64\b/,
    /\/orders\/[^/]+\/start\b/,
    /\/orders\/[^/]+\/decline\b/,
    /\/manifests\/[^/]+\/optimize\b/,
    /\/navigator\/order-preview\b/,
    /\/stops\?dry_run=1\b/,
    /\/chat-channel\b/,
    /(?:^|\/)drivers\/me\b/,
    /\/drivers\/[^/]+\/register-device\b/,
    /\/drivers\/[^/]+\/unregister-device\b/,
];

export function isQueueable(path: string): boolean {
    const normalized = path.startsWith('/') ? path : `/${path}`;
    return !NEVER_QUEUE.some((pattern) => pattern.test(normalized));
}

export interface NavigatorAdapterConfig {
    /** Vazio = same-origin. */
    host?: string;
    /** Default api/v1/motorista-app. */
    namespace?: string;
    userToken?: string;
    queue?: MutationQueue;
    onUnauthorized?: (reason?: string) => void;
    describe?: (method: string, path: string) => string | undefined;
    fetchImpl?: typeof fetch;
}

export const REQUEST_TIMEOUT_MS = 20_000;
export const UPLOAD_TIMEOUT_MS = 120_000;
export const UPLOAD_BODY_CHARS = 256 * 1024;
const PROBE_TIMEOUT_MS = 8_000;
const PROBE_EVERY_MS = 6_000;

const AUTH_403_CODES = new Set(['removed_from_organization', 'driver_not_linked', 'forbidden_role', 'organization_suspended', 'billing_blocked', 'tenant_suspended', 'forbidden_scope']);

function pageActive(): boolean {
    if (typeof document !== 'undefined' && document.visibilityState) return document.visibilityState === 'visible';
    return true;
}

function queryString(query?: Record<string, string | number | boolean | undefined | null>): string {
    if (!query) return '';
    const entries = Object.entries(query).filter(([, value]) => value !== undefined && value !== null && value !== '');
    if (!entries.length) return '';
    return `?${entries.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`).join('&')}`;
}

function safeParse(body: string): unknown {
    try {
        return JSON.parse(body);
    } catch {
        return body;
    }
}

function parseRetryAfter(value: string | null): number | undefined {
    if (!value) return undefined;
    const seconds = Number(value);
    if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
    const date = Date.parse(value);
    if (Number.isFinite(date)) return Math.max(0, date - Date.now());
    return undefined;
}

interface ErrorEnvelope {
    message?: string;
    code?: string;
    data?: unknown;
}

function extractError(json: unknown, status: number, statusText: string): ErrorEnvelope {
    if (json && typeof json === 'object') {
        const body = json as { error?: unknown; errors?: unknown; message?: unknown; code?: unknown };
        if (body.error && typeof body.error === 'object') {
            const err = body.error as { code?: unknown; message?: unknown; details?: unknown };
            return {
                code: typeof err.code === 'string' ? err.code : undefined,
                message: typeof err.message === 'string' && err.message ? err.message : statusText || `Request failed with ${status}`,
                data: json,
            };
        }
        if (typeof body.error === 'string') return { message: body.error, code: typeof body.code === 'string' ? body.code : undefined, data: json };
        if (Array.isArray(body.errors) && body.errors.length) return { message: String(body.errors[0]), code: typeof body.code === 'string' ? body.code : undefined, data: json };
        if (typeof body.message === 'string') return { message: body.message, code: typeof body.code === 'string' ? body.code : undefined, data: json };
    }
    return { message: statusText || `Request failed with ${status}`, data: json };
}

export class NavigatorAdapter {
    host: string;
    namespace: string;
    ownerId?: string;
    private userToken?: string;
    private queue: MutationQueue;
    private onUnauthorized?: (reason?: string) => void;
    private describe?: (method: string, path: string) => string | undefined;
    private fetchImpl: typeof fetch;
    private counter = 0;
    private reachable = true;
    private reachabilityListeners = new Set<(reachable: boolean) => void>();
    private lastAnswerAt = 0;
    private failures = 0;
    private probeTimer: ReturnType<typeof setTimeout> | null = null;

    constructor(config: NavigatorAdapterConfig = {}) {
        this.host = (config.host ?? '').replace(/\/+$/, '');
        this.namespace = (config.namespace ?? 'api/v1/motorista-app').replace(/^\/+|\/+$/g, '');
        this.userToken = config.userToken;
        this.queue = config.queue ?? mutationQueue;
        this.onUnauthorized = config.onUnauthorized;
        this.describe = config.describe;
        this.fetchImpl = config.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
        this.queue.setSender((item) => this.sendQueued(item));
    }

    setUserToken(token?: string): void {
        this.userToken = token;
    }

    setOnUnauthorized(handler?: (reason?: string) => void): void {
        this.onUnauthorized = handler;
    }

    hasUserToken(): boolean {
        return Boolean(this.userToken);
    }

    /** Sem platform token no N1: mantido como no-op para compatibilidade de assinatura. */
    setPlatformToken(_token?: string): void {
        /* no-op: credencial de plataforma Fleetbase removida no N1 */
    }

    setHost(host?: string): void {
        this.host = (host ?? '').replace(/\/+$/, '');
    }

    baseUrl(): string {
        return `${this.host}/${this.namespace}`;
    }

    url(path: string): string {
        if (/^https?:\/\//i.test(path)) return path;
        const clean = path.replace(/^\/+/, '');
        return `${this.baseUrl()}/${clean}`;
    }

    private authHeader(): Record<string, string> {
        return this.userToken ? { Authorization: `Bearer ${this.userToken}` } : {};
    }

    private newKey(): string {
        this.counter += 1;
        const rand = Math.random().toString(36).slice(2, 10);
        return `nx_${Date.now().toString(36)}_${this.counter.toString(36)}_${rand}`;
    }

    private enqueue(path: string, method: QueuedMutation['method'], body: unknown, idempotencyKey: string): QueuedAck {
        const item = this.queue.enqueue({
            method,
            path,
            body,
            label: this.describe?.(method, path) ?? `${method} ${path}`,
            idempotencyKey,
            ownerId: this.ownerId,
        });
        return { __queued: true, id: item.id, idempotencyKey: item.idempotencyKey };
    }

    /**
     * Executa a requisição e devolve o envelope cru ({data, meta?} ou corpo legado).
     */
    async requestEnvelope(
        path: string,
        method = 'GET',
        data: { body?: string } = {},
        options: { headers?: Record<string, string>; mode?: RequestInit['mode'] } = {}
    ): Promise<unknown> {
        const upper = method.toUpperCase();
        const isMutation = MUTATIONS.has(upper);
        const idempotencyKey = isMutation ? this.newKey() : undefined;

        if (isMutation && !this.reachable && isQueueable(path)) {
            return this.enqueue(path, upper as QueuedMutation['method'], data.body ? safeParse(data.body) : undefined, idempotencyKey as string);
        }

        try {
            return await this.dispatch({
                url: this.url(path),
                method: upper,
                body: data.body,
                headers: { ...this.authHeader(), ...(options.headers ?? {}), ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}) },
                mode: options.mode,
            });
        } catch (err) {
            const apiError = err as ApiError;
            if (apiError.status === 401 || (apiError.status === 403 && apiError.code && AUTH_403_CODES.has(apiError.code))) {
                this.onUnauthorized?.(apiError.code);
                throw apiError;
            }
            if (isMutation && apiError.isTransport && isQueueable(path)) {
                return this.enqueue(path, upper as QueuedMutation['method'], data.body ? safeParse(data.body) : undefined, idempotencyKey as string);
            }
            throw apiError;
        }
    }

    async request(path: string, method = 'GET', data: { body?: string } = {}, options: { headers?: Record<string, string>; mode?: RequestInit['mode'] } = {}): Promise<unknown> {
        const envelope = await this.requestEnvelope(path, method, data, options);
        if (envelope && typeof envelope === 'object' && 'data' in (envelope as Record<string, unknown>)) {
            return (envelope as { data: unknown }).data;
        }
        return envelope;
    }

    async getEnvelope(path: string, query?: Record<string, string | number | boolean | undefined | null>): Promise<{ data: unknown; meta?: Record<string, unknown> }> {
        const envelope = await this.requestEnvelope(`${path}${queryString(query)}`, 'GET');
        if (envelope && typeof envelope === 'object' && 'data' in (envelope as Record<string, unknown>)) {
            const body = envelope as { data: unknown; meta?: Record<string, unknown> };
            return { data: body.data, meta: body.meta };
        }
        return { data: envelope };
    }

    async get(path: string, query?: Record<string, string | number | boolean | undefined | null>): Promise<any> {
        return this.request(`${path}${queryString(query)}`, 'GET');
    }

    async post(path: string, body?: unknown, options: { headers?: Record<string, string> } = {}): Promise<any> {
        return this.request(path, 'POST', { body: JSON.stringify(body ?? {}) }, options);
    }

    async patch(path: string, body?: unknown): Promise<any> {
        return this.request(path, 'PATCH', { body: JSON.stringify(body ?? {}) });
    }

    async put(path: string, body?: unknown): Promise<any> {
        return this.request(path, 'PUT', { body: JSON.stringify(body ?? {}) });
    }

    async delete(path: string, body?: unknown): Promise<any> {
        return this.request(path, 'DELETE', body === undefined ? {} : { body: JSON.stringify(body) });
    }

    private async dispatch(req: { url: string; method: string; body?: string; headers: Record<string, string>; mode?: RequestInit['mode'] }): Promise<unknown> {
        let response: Response;
        const startedAt = Date.now();
        const abort = new AbortController();
        const isUpload = (req.body?.length ?? 0) > UPLOAD_BODY_CHARS;
        const timer = setTimeout(() => abort.abort(), isUpload ? UPLOAD_TIMEOUT_MS : REQUEST_TIMEOUT_MS);
        try {
            response = await this.fetchImpl(req.url, {
                method: req.method,
                mode: req.mode ?? 'cors',
                // N1: nunca envia cookies same-origin (nem os do console); só Bearer ndm_.
                credentials: 'omit',
                // A1: nenhuma resposta da API/probe pode ser atendida por cache HTTP (probe /config tem max-age=60).
                cache: 'no-store',
                signal: abort.signal,
                headers: new Headers({ Accept: 'application/json', ...(req.body === undefined ? {} : { 'Content-Type': 'application/json' }), ...req.headers }),
                ...(req.body === undefined ? {} : { body: req.body }),
            });
        } catch (err) {
            const timedOut = abort.signal.aborted;
            if (!(isUpload && timedOut)) this.noteTransportFailure(startedAt);
            throw new ApiError(timedOut ? 'O servidor não respondeu' : ((err as Error)?.message ?? 'Falha de rede'), undefined, true);
        } finally {
            clearTimeout(timer);
        }

        this.noteAnswer();
        const json = await response.json().catch(() => ({}));
        if (!response.ok) {
            const parsed = extractError(json, response.status, response.statusText);
            const retryAfterMs = parseRetryAfter(response.headers?.get?.('Retry-After') ?? null);
            throw new ApiError(parsed.message ?? `Request failed with ${response.status}`, response.status, false, parsed.code, parsed.data, retryAfterMs);
        }
        return json;
    }

    private async sendQueued(item: QueuedMutation): Promise<{ ok: true } | { ok: false; status?: number; message: string; code?: string; auth?: boolean; retryAfterMs?: number }> {
        if (!this.userToken) return { ok: false, status: 401, message: 'Sessão necessária', code: 'unauthenticated', auth: true };
        try {
            await this.dispatch({
                url: this.url(item.path),
                method: item.method,
                body: item.body === undefined ? undefined : JSON.stringify(item.body),
                headers: { ...this.authHeader(), 'Idempotency-Key': item.idempotencyKey },
            });
            return { ok: true };
        } catch (err) {
            const e = err as ApiError;
            const auth = e.status === 401 || (e.status === 403 && !!e.code && AUTH_403_CODES.has(e.code));
            if (auth) this.onUnauthorized?.(e.code);
            return { ok: false, status: e.status, message: e.message, code: e.code, auth, retryAfterMs: e.retryAfterMs };
        }
    }

    isReachable(): boolean {
        return this.reachable;
    }

    onReachabilityChange(fn: (reachable: boolean) => void): () => void {
        this.reachabilityListeners.add(fn);
        return () => {
            this.reachabilityListeners.delete(fn);
        };
    }

    private setReachable(next: boolean): void {
        if (this.reachable === next) return;
        this.reachable = next;
        for (const fn of this.reachabilityListeners) fn(next);
    }

    private noteAnswer(): void {
        this.lastAnswerAt = Date.now();
        this.failures = 0;
        if (this.probeTimer) {
            clearTimeout(this.probeTimer);
            this.probeTimer = null;
        }
        this.setReachable(true);
    }

    private noteTransportFailure(startedAt: number): void {
        if (this.lastAnswerAt >= startedAt) return;
        if (!pageActive()) return;
        this.failures += 1;
        if (this.failures >= 2) this.setReachable(false);
        this.scheduleProbe(this.failures >= 2 ? PROBE_EVERY_MS : 0);
    }

    private scheduleProbe(delay: number): void {
        if (this.probeTimer) return;
        this.probeTimer = setTimeout(() => {
            this.probeTimer = null;
            void this.probe();
        }, delay);
        // Em Node/testes o timer não deve manter o processo vivo; no navegador é número e não tem unref.
        (this.probeTimer as unknown as { unref?: () => void })?.unref?.();
    }

    /** O probe bate em GET {base}/api/v1/motorista-app/config. */
    async probe(): Promise<void> {
        if (!pageActive()) return;
        const abort = new AbortController();
        const timer = setTimeout(() => abort.abort(), PROBE_TIMEOUT_MS);
        try {
            const response = await this.fetchImpl(this.url('config'), {
                method: 'GET',
                credentials: 'omit',
                cache: 'no-store',
                signal: abort.signal,
                headers: new Headers({ Accept: 'application/json' }),
            });
            if (response) this.noteAnswer();
        } catch {
            this.failures += 1;
            this.setReachable(false);
            this.scheduleProbe(PROBE_EVERY_MS);
        } finally {
            clearTimeout(timer);
        }
    }

    recheckReachability(): void {
        if (!this.reachable || this.failures > 0) {
            if (this.probeTimer) {
                clearTimeout(this.probeTimer);
                this.probeTimer = null;
            }
            void this.probe();
        }
    }
}

export default NavigatorAdapter;
