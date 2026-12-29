/**
 * Cliente HTTP mínimo do BFF do motorista (envelope `{ data } / { error }`).
 *
 * - same-origin, `credentials: 'omit'`, `cache: 'no-store'`; token `ndm_` só no
 *   header Authorization (nunca em URL, cookie, localStorage ou log);
 * - toda mutação leva `Idempotency-Key` gerada uma vez e reutilizada no retry;
 * - erro de rede vira `ApiError.isTransport` (a fila offline decide reenviar);
 *   401/403 viram `ApiError` com status para o app encerrar a sessão.
 */
import { MOTORISTA_ENDPOINTS } from './endpoints';
import type { ComprovanteProva, ManifestDetalhe, ManifestResumo, PedidoProjecao, RotaManifesto } from './contract';

export class ApiError extends Error {
    readonly status?: number;
    readonly isTransport: boolean;
    readonly code?: string;
    readonly details?: unknown;

    constructor(message: string, status?: number, isTransport = false, code?: string, details?: unknown) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.isTransport = isTransport;
        this.code = code;
        this.details = details;
    }
}

export interface ApiResult<T> {
    data: T;
    meta?: Record<string, unknown>;
    status: number;
    replay: boolean;
}

export interface RequestOptions {
    method?: 'GET' | 'POST' | 'PATCH';
    body?: unknown;
    token?: string | null;
    idempotencyKey?: string;
    timeoutMs?: number;
    fetchImpl?: typeof fetch;
}

export function novoIdempotencyKey(): string {
    try {
        if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
            return `mq_${crypto.randomUUID()}`;
        }
    } catch {
        // Alguns WebViews antigos não expõem crypto.randomUUID.
    }
    return `mq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}`;
}

function erroPadraoPorStatus(status: number): string {
    if (status === 401) return 'Sua sessão expirou. Entre novamente para continuar.';
    if (status === 403) return 'Sua sessão foi encerrada. Entre novamente para continuar.';
    if (status === 404) return 'Registro não encontrado.';
    if (status === 409) return 'O estado mudou no servidor. Atualize a tela e tente de novo.';
    if (status === 422) return 'Dados inválidos. Confira e tente novamente.';
    if (status === 429) return 'Muitas requisições. Aguarde um instante e tente de novo.';
    if (status >= 500) return 'O servidor não conseguiu concluir agora. Tente novamente.';
    return 'Não foi possível concluir a operação.';
}

/** Requisição bruta ao BFF (usada também pelo sender da fila offline). */
export async function requestJson<T>(path: string, options: RequestOptions = {}): Promise<ApiResult<T>> {
    const method = options.method ?? 'GET';
    const fetchImpl = options.fetchImpl ?? fetch;
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (options.token) headers.Authorization = `Bearer ${options.token}`;
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (method !== 'GET' && options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeout = controller ? setTimeout(() => controller.abort(), options.timeoutMs ?? 25_000) : null;
    let response: Response;
    try {
        response = await fetchImpl(path, {
            method,
            headers,
            credentials: 'omit',
            cache: 'no-store',
            ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
            ...(controller ? { signal: controller.signal } : {}),
        });
    } catch {
        if (timeout) clearTimeout(timeout);
        throw new ApiError('Sem conexão com o servidor. Verifique a rede e tente novamente.', undefined, true, 'network_error');
    }
    if (timeout) clearTimeout(timeout);

    let payload: unknown = null;
    try {
        payload = await response.json();
    } catch {
        payload = null;
    }

    if (!response.ok) {
        const err = (payload && typeof payload === 'object' && 'error' in payload ? (payload as { error?: { code?: string; message?: string; details?: unknown } }).error : undefined) ?? {};
        throw new ApiError(err.message || erroPadraoPorStatus(response.status), response.status, false, err.code, err.details);
    }
    if (response.status === 204) {
        return { data: undefined as T, status: 204, replay: false };
    }
    if (!payload || typeof payload !== 'object' || !('data' in payload)) {
        throw new ApiError('Resposta inválida do servidor.', response.status, false, 'invalid_response');
    }
    const envelope = payload as { data: T; meta?: Record<string, unknown> };
    return {
        data: envelope.data,
        meta: envelope.meta,
        status: response.status,
        replay: response.headers.get('Idempotency-Replayed') === 'true',
    };
}

export interface LoginResposta {
    token: string;
    token_type?: string;
    expires_at: string;
    driver?: { id: string; nome?: string; telefone?: string | null; user_id?: string };
    organization?: { id: string; nome?: string; timezone?: string; locale?: string };
}

export async function loginMotorista(email: string, password: string, fetchImpl: typeof fetch = fetch): Promise<LoginResposta> {
    const r = await requestJson<LoginResposta>(MOTORISTA_ENDPOINTS.login, {
        method: 'POST',
        body: { email: email.trim().toLowerCase(), password },
        fetchImpl,
    });
    return r.data;
}

export interface MeResposta {
    id: string;
    nome?: string;
    telefone?: string | null;
    user_id?: string;
    organization?: { id: string; nome?: string; timezone?: string; locale?: string };
}

export async function obterMe(token: string): Promise<MeResposta> {
    return (await requestJson<MeResposta>(MOTORISTA_ENDPOINTS.me, { token })).data;
}

export async function obterManifestos(
    token: string,
    driverId: string,
    opts: { pagina?: number; limite?: number } = {}
): Promise<{ itens: ManifestResumo[]; meta?: Record<string, unknown> }> {
    const r = await requestJson<ManifestResumo[]>(MOTORISTA_ENDPOINTS.manifestsDoMotorista(driverId, opts.pagina ?? 1, opts.limite ?? 30), { token });
    return { itens: Array.isArray(r.data) ? r.data : [], meta: r.meta };
}

export async function obterManifesto(token: string, manifestId: string): Promise<ManifestDetalhe> {
    return (await requestJson<ManifestDetalhe>(MOTORISTA_ENDPOINTS.manifest(manifestId), { token })).data;
}

export async function obterRotaDoManifesto(token: string, manifestId: string): Promise<RotaManifesto> {
    return (await requestJson<RotaManifesto>(MOTORISTA_ENDPOINTS.manifestRoute(manifestId), { token })).data;
}

export async function confirmarVersaoDaRota(token: string, manifestId: string, versao: number, idempotencyKey?: string): Promise<Record<string, unknown>> {
    const r = await requestJson<Record<string, unknown>>(MOTORISTA_ENDPOINTS.manifestRouteConfirm(manifestId), {
        method: 'POST',
        token,
        body: { versao },
        idempotencyKey: idempotencyKey ?? novoIdempotencyKey(),
    });
    return r.data;
}

export async function marcarChegadaNaParada(
    token: string,
    stopId: string,
    body: { status: 'arrived'; ocorrido_em?: string; latitude?: number; longitude?: number },
    idempotencyKey?: string
): Promise<Record<string, unknown>> {
    const r = await requestJson<Record<string, unknown>>(MOTORISTA_ENDPOINTS.manifestStop(stopId), {
        method: 'PATCH',
        token,
        body,
        idempotencyKey: idempotencyKey ?? novoIdempotencyKey(),
    });
    return r.data;
}

export async function atualizarAtividadeDoPedido(
    token: string,
    orderId: string,
    body: Record<string, unknown>,
    idempotencyKey?: string
): Promise<Record<string, unknown>> {
    const r = await requestJson<Record<string, unknown>>(MOTORISTA_ENDPOINTS.orderActivity(orderId), {
        method: 'POST',
        token,
        body,
        idempotencyKey: idempotencyKey ?? novoIdempotencyKey(),
    });
    return r.data;
}

export async function registrarFalhaDoPedido(
    token: string,
    orderId: string,
    body: Record<string, unknown>,
    idempotencyKey?: string
): Promise<Record<string, unknown>> {
    const r = await requestJson<Record<string, unknown>>(MOTORISTA_ENDPOINTS.orderFail(orderId), {
        method: 'POST',
        token,
        body,
        idempotencyKey: idempotencyKey ?? novoIdempotencyKey(),
    });
    return r.data;
}

export async function capturarFotoDoPedido(
    token: string,
    orderId: string,
    body: { photo: string; observacao?: string },
    idempotencyKey?: string
): Promise<Record<string, unknown>> {
    const r = await requestJson<Record<string, unknown>>(MOTORISTA_ENDPOINTS.orderCapturePhoto(orderId), {
        method: 'POST',
        token,
        body,
        idempotencyKey: idempotencyKey ?? novoIdempotencyKey(),
        timeoutMs: 120_000,
    });
    return r.data;
}

export async function listarComprovantesDoPedido(token: string, orderId: string): Promise<ComprovanteProva[]> {
    const r = await requestJson<ComprovanteProva[]>(MOTORISTA_ENDPOINTS.orderProofs(orderId), { token });
    return Array.isArray(r.data) ? r.data : [];
}

export async function obterPedido(token: string, orderId: string): Promise<PedidoProjecao> {
    return (await requestJson<PedidoProjecao>(MOTORISTA_ENDPOINTS.order(orderId), { token })).data;
}

export async function enviarPosicaoDoMotorista(
    token: string,
    driverId: string,
    body: { shipment_id: string; latitude: number; longitude: number; precisao_m?: number | null },
    idempotencyKey?: string
): Promise<Record<string, unknown>> {
    const r = await requestJson<Record<string, unknown>>(MOTORISTA_ENDPOINTS.track(driverId), {
        method: 'POST',
        token,
        body,
        idempotencyKey: idempotencyKey ?? novoIdempotencyKey(),
    });
    return r.data;
}

export async function registrarCienciaDoAviso(
    token: string,
    body: { versao: string; hash: string; ocorrido_em?: string },
    idempotencyKey?: string
): Promise<Record<string, unknown>> {
    const r = await requestJson<Record<string, unknown>>(MOTORISTA_ENDPOINTS.avisoCiencia, {
        method: 'POST',
        token,
        body,
        idempotencyKey: idempotencyKey ?? novoIdempotencyKey(),
    });
    return r.data;
}
