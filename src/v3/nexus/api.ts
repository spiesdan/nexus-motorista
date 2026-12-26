/** Tipos e chamadas do contrato N1 /api/v1/motorista-app/*. */
import type { NavigatorAdapter } from '../api/NavigatorAdapter';
import { friendlyError } from './errors';
import type { LatLng } from './geo';

export interface NexusDriver {
    id: string;
    nome?: string;
    nome_usual?: string;
    telefone?: string;
    user_id?: string;
    role?: string;
    organization?: NexusOrganization;
}

export interface NexusOrganization {
    id: string;
    nome?: string;
    timezone?: string;
    locale?: string;
}

export interface LoginResult {
    token: string;
    token_type?: string;
    expires_at?: string;
    driver: NexusDriver;
    organization: NexusOrganization;
}

export interface Places {
    id?: string;
    name?: string;
    address?: string;
    number?: string;
    city?: string;
    province?: string;
    postal_code?: string;
    phone?: string;
    location?: unknown;
    [key: string]: unknown;
}

export interface OrderItem {
    produto_codigo?: string;
    produto_nome?: string;
    nome?: string;
    quantidade?: number;
    preco_unit_cents?: number;
    [key: string]: unknown;
}

export interface OrderProjection {
    order_id: string;
    shipment_order_id?: string;
    shipment_id?: string;
    numero?: string;
    cliente_nome?: string;
    status?: string;
    endereco_entrega?: string;
    total_cents?: number;
    itens?: OrderItem[];
    proof?: { id?: string; created_at?: string } | null;
    [key: string]: unknown;
}

export interface ManifestStop {
    id: string;
    sequence: number;
    status?: string;
    place?: Places;
    orders?: Array<{ id?: string; order_id?: string; numero?: string; status?: string; total_cents?: number }>;
    order?: { id?: string; order_id?: string; numero?: string; status?: string } | null;
    itens?: OrderItem[];
    pod_required?: boolean;
    pod_method?: string | null;
}

export interface ManifestSummary {
    id: string;
    numero?: string;
    status?: string;
    status_carga?: string | null;
    revision?: number;
    rota_versao_confirmada?: number | null;
    rota_confirmada_em?: string | null;
    scheduled_date?: string | null;
    started_at?: string | null;
    completed_at?: string | null;
    driver_id?: string;
    driver_name?: string;
    vehicle?: { id?: string; placa?: string; tipo?: string } | { name?: string; plate_number?: string } | null;
    total_distance_m?: number | null;
    total_duration_s?: number | null;
    stops_count?: number;
    orders_count?: number;
    delivered_count?: number;
    pending_count?: number;
    stops?: ManifestStop[];
    [key: string]: unknown;
}

export interface ManifestDetail extends ManifestSummary {
    stops: ManifestStop[];
}

export interface ProofItem {
    id: string;
    order_id?: string;
    method?: string;
    created_at?: string;
    observacao?: string;
    url?: string | null;
    url_expira_em?: string;
}

function num(value: unknown): number | undefined {
    const n = Number(value);
    return Number.isFinite(n) ? n : undefined;
}

export function normalizeStop(raw: any, index: number): ManifestStop {
    const place = (raw?.place && typeof raw.place === 'object' ? raw.place : {}) as Places;
    return {
        ...raw,
        id: String(raw?.id ?? ''),
        sequence: num(raw?.sequence) ?? index + 1,
        status: typeof raw?.status === 'string' ? raw.status : 'pending',
        place: {
            ...place,
            name: place.name ?? raw?.label ?? 'Parada',
            address: place.address ?? place.street1 ?? '',
        },
        orders: Array.isArray(raw?.orders) ? raw.orders : [],
        order: raw?.order ?? null,
        itens: Array.isArray(raw?.itens) ? raw.itens : [],
    };
}

export function normalizeManifest(raw: any): ManifestDetail {
    const stops: ManifestStop[] = Array.isArray(raw?.stops) ? raw.stops.map((s: any, i: number) => normalizeStop(s, i)) : [];
    return {
        ...raw,
        id: String(raw?.id ?? ''),
        status: typeof raw?.status === 'string' ? raw.status : 'active',
        revision: num(raw?.revision) ?? 1,
        stops_count: num(raw?.stops_count) ?? stops.length,
        orders_count: num(raw?.orders_count) ?? stops.reduce((acc, s) => acc + (s.orders?.length ?? (s.order ? 1 : 0)), 0),
        delivered_count: num(raw?.delivered_count) ?? stops.filter((s) => s.status === 'completed').length,
        pending_count: num(raw?.pending_count) ?? stops.filter((s) => s.status !== 'completed').length,
        stops,
    };
}

export function normalizeOrder(raw: any): OrderProjection {
    return {
        ...raw,
        order_id: String(raw?.order_id ?? raw?.id ?? ''),
        numero: raw?.numero ?? raw?.tracking_number ?? raw?.order_id ?? '',
        cliente_nome: raw?.cliente_nome ?? raw?.customer?.name ?? 'Cliente',
        endereco_entrega: raw?.endereco_entrega ?? raw?.dropoff?.address ?? '',
        status: typeof raw?.status === 'string' ? raw.status : 'na_carga',
        total_cents: num(raw?.total_cents),
        itens: Array.isArray(raw?.itens) ? raw.itens : [],
    };
}

export function listOf<T = any>(result: { data: unknown } | unknown): T[] {
    const body = result && typeof result === 'object' && 'data' in (result as Record<string, unknown>) ? (result as { data: unknown }).data : result;
    return Array.isArray(body) ? (body as T[]) : [];
}

export function isTerminalOrderStatus(status?: string | null): boolean {
    return status === 'entregue' || status === 'devolvido' || status === 'completed' || status === 'returned';
}

export function isArrivedStatus(status?: string | null): boolean {
    return status === 'em_atendimento' || status === 'arrived' || status === 'started';
}

export function isDeliveredStatus(status?: string | null): boolean {
    return status === 'entregue' || status === 'completed';
}

export function isReturnedStatus(status?: string | null): boolean {
    return status === 'devolvido' || status === 'returned';
}

export function orderStatusLabel(status?: string | null): string {
    switch (status) {
        case 'na_carga':
        case 'pending':
            return 'Na carga';
        case 'em_rota':
            return 'Em rota';
        case 'em_atendimento':
        case 'arrived':
        case 'started':
            return 'Em atendimento';
        case 'entregue':
        case 'completed':
            return 'Entregue';
        case 'devolvido':
        case 'returned':
            return 'Devolvida';
        default:
            return status || 'Pendente';
    }
}

export function manifestStatusLabel(manifest: Pick<ManifestSummary, 'status' | 'status_carga'>): string {
    const raw = manifest.status_carga || manifest.status;
    switch (raw) {
        case 'em_rota':
        case 'in_progress':
            return 'Em rota';
        case 'active':
        case 'publicada':
            return 'Publicada';
        case 'completed':
        case 'concluida':
            return 'Concluída';
        case 'cancelled':
        case 'cancelada':
            return 'Cancelada';
        case 'montando':
            return 'Aguardando liberação';
        default:
            return raw || 'Ativa';
    }
}

export function formatMoneyCents(cents?: number | null): string {
    if (cents == null || !Number.isFinite(cents)) return '';
    return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function formatDateShort(value?: string | null): string {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function formatTime(value?: string | null): string {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

/** Cliente N1: um método por jornada do contrato. */
export const nexusApi = {
    async login(adapter: NavigatorAdapter, email: string, password: string, organizationId?: string): Promise<LoginResult> {
        const body: Record<string, unknown> = { email, identity: email, password };
        if (organizationId) body.organization_id = organizationId;
        const raw = (await adapter.post('drivers/login', body)) as any;
        const token = typeof raw?.token === 'string' ? raw.token : '';
        if (!token) throw new Error('Resposta de login sem credencial.');
        return {
            token,
            token_type: raw.token_type,
            expires_at: raw.expires_at,
            driver: normalizeDriver(raw.driver, raw.organization),
            organization: normalizeOrganization(raw.organization),
        };
    },
    async logout(adapter: NavigatorAdapter): Promise<void> {
        await adapter.post('drivers/logout', {});
    },
    async me(adapter: NavigatorAdapter): Promise<NexusDriver> {
        const raw = (await adapter.get('drivers/me')) as any;
        return normalizeDriver(raw, raw?.organization);
    },
    async currentOrganization(adapter: NavigatorAdapter): Promise<NexusOrganization> {
        const raw = (await adapter.get('organizations/current')) as any;
        return normalizeOrganization(raw);
    },
    async settings(adapter: NavigatorAdapter): Promise<Record<string, unknown>> {
        const raw = (await adapter.get('navigator/settings')) as any;
        return raw && typeof raw === 'object' ? raw : {};
    },
    async manifests(adapter: NavigatorAdapter, driverId: string, params: { pagina?: number; limite?: number } = {}): Promise<{ data: ManifestDetail[]; total?: number; temMais?: boolean }> {
        const envelope = await adapter.getEnvelope(`drivers/${encodeURIComponent(driverId)}/manifests`, { pagina: params.pagina ?? 1, limite: params.limite ?? 30 });
        const rows = Array.isArray(envelope.data) ? envelope.data.map((m: any) => normalizeManifest(m)) : [];
        const meta = (envelope.meta ?? {}) as { total?: number; tem_mais?: boolean };
        return { data: rows, total: num(meta.total), temMais: meta.tem_mais === true };
    },
    async manifest(adapter: NavigatorAdapter, manifestId: string): Promise<ManifestDetail> {
        return normalizeManifest(await adapter.get(`manifests/${encodeURIComponent(manifestId)}`));
    },
    async route(adapter: NavigatorAdapter, manifestId: string): Promise<unknown> {
        return adapter.get(`manifests/${encodeURIComponent(manifestId)}/route`);
    },
    async confirmRoute(adapter: NavigatorAdapter, manifestId: string, versao: number): Promise<any> {
        return adapter.post(`manifests/${encodeURIComponent(manifestId)}/route/confirm`, { versao });
    },
    async arriveStop(adapter: NavigatorAdapter, stopId: string, coords?: { latitude?: number; longitude?: number }): Promise<any> {
        const body: Record<string, unknown> = { status: 'arrived' };
        if (coords && Number.isFinite(coords.latitude) && Number.isFinite(coords.longitude)) {
            body.latitude = coords.latitude;
            body.longitude = coords.longitude;
        }
        return adapter.patch(`manifest-stops/${encodeURIComponent(stopId)}`, body);
    },
    async orders(adapter: NavigatorAdapter, params: { pagina?: number; limite?: number; active?: boolean } = {}): Promise<{ data: OrderProjection[]; total?: number; temMais?: boolean }> {
        const envelope = await adapter.getEnvelope('orders', {
            pagina: params.pagina ?? 1,
            limite: params.limite ?? 100,
            ...(params.active === true ? { active: 1 } : {}),
        });
        const rows = Array.isArray(envelope.data) ? envelope.data.map((o: any) => normalizeOrder(o)) : [];
        const meta = (envelope.meta ?? {}) as { total?: number; tem_mais?: boolean };
        return { data: rows, total: num(meta.total), temMais: meta.tem_mais === true };
    },
    async order(adapter: NavigatorAdapter, orderId: string): Promise<OrderProjection> {
        return normalizeOrder(await adapter.get(`orders/${encodeURIComponent(orderId)}`));
    },
    async updateActivity(adapter: NavigatorAdapter, orderId: string, activity: 'em_atendimento' | 'entregue' | 'devolvido', extra: Record<string, unknown> = {}): Promise<any> {
        return adapter.post(`orders/${encodeURIComponent(orderId)}/update-activity`, { activity, ...extra });
    },
    async failOrder(adapter: NavigatorAdapter, orderId: string, motivo: string, note?: string, coords?: LatLng): Promise<any> {
        const body: Record<string, unknown> = { motivo };
        if (note?.trim()) body.note = note.trim().slice(0, 300);
        if (coords) {
            body.latitude = coords.latitude;
            body.longitude = coords.longitude;
        }
        return adapter.post(`orders/${encodeURIComponent(orderId)}/fail`, body);
    },
    async capturePhoto(adapter: NavigatorAdapter, orderId: string, base64: string, observacao?: string): Promise<any> {
        const body: Record<string, unknown> = { photos: [base64] };
        if (observacao?.trim()) body.observacao = observacao.trim().slice(0, 500);
        return adapter.post(`orders/${encodeURIComponent(orderId)}/capture-photo`, body);
    },
    async proofs(adapter: NavigatorAdapter, orderId: string): Promise<ProofItem[]> {
        const raw = await adapter.get(`orders/${encodeURIComponent(orderId)}/proofs`);
        return Array.isArray(raw) ? (raw as ProofItem[]).filter((p) => p && typeof p.id === 'string') : [];
    },
    async track(adapter: NavigatorAdapter, driverId: string, body: { shipment_id: string; latitude: number; longitude: number; precisao_m?: number }): Promise<any> {
        return adapter.post(`drivers/${encodeURIComponent(driverId)}/track`, body);
    },
};

export function normalizeOrganization(raw: any): NexusOrganization {
    return {
        id: String(raw?.id ?? ''),
        nome: raw?.nome ?? raw?.name ?? 'Minha empresa',
        timezone: raw?.timezone,
        locale: raw?.locale,
    };
}

export function normalizeDriver(raw: any, organization?: any): NexusDriver {
    return {
        id: String(raw?.id ?? ''),
        nome: raw?.nome ?? raw?.name ?? 'Motorista',
        telefone: raw?.telefone ?? raw?.phone ?? '',
        user_id: raw?.user_id ?? raw?.user ?? '',
        role: raw?.role,
        organization: organization ? normalizeOrganization(organization) : undefined,
    };
}


export interface ManifestProgressCounts {
    total: number;
    completed: number;
    pending: number;
    /** true quando os números vêm das paradas atribuídas ao motorista; false = fallback do resumo durante o carregamento. */
    scoped: boolean;
}

/**
 * S-1 (escopo por motorista dentro da carga): quando o detalhe chegou, o progresso
 * é contado APENAS das paradas devolvidas pelo servidor para este motorista. Os
 * contadores do resumo podem refletir a carga inteira (multi-motorista) e nunca
 * devem ser apresentados como se toda a carga fosse do motorista autenticado.
 */
export function manifestProgressCounts(manifest: Partial<ManifestDetail> | ManifestSummary | null | undefined, detailLoaded: boolean): ManifestProgressCounts {
    const stops = Array.isArray(manifest?.stops) ? manifest!.stops! : [];
    if (detailLoaded || stops.length > 0) {
        const completed = stops.filter((stop) => stop.status === 'completed').length;
        return { total: stops.length, completed, pending: Math.max(0, stops.length - completed), scoped: true };
    }
    const total = Number(manifest?.stops_count ?? 0) || 0;
    const completed = Number(manifest?.delivered_count ?? 0) || 0;
    const pending = Number(manifest?.pending_count ?? Math.max(0, total - completed)) || 0;
    return { total, completed, pending, scoped: false };
}

export { friendlyError };
