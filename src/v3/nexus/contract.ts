/**
 * Contrato N1 do BFF do motorista (`/api/v1/expedicao/motorista-app/**`).
 * Espelha os tipos de `lib/motorista-app/{expedicao,pedidos,entregas}.ts` do
 * Nexus, sem campos do SDK legado.
 */
export type ManifestStatus = 'active' | 'in_progress' | 'completed' | 'cancelled';

export interface ManifestResumo {
    id: string;
    numero: number;
    status: ManifestStatus;
    status_carga: string;
    revision: number;
    rota_versao_confirmada: number | null;
    rota_confirmada_em: string | null;
    scheduled_date: string | null;
    started_at: string | null;
    completed_at: string | null;
    driver_id: string;
    driver_name: string;
    vehicle: { id: string | null; placa: string | null; tipo: string | null } | null;
    total_distance_m: number | null;
    total_duration_s: number | null;
    stops_count: number;
    orders_count: number;
    delivered_count: number;
    pending_count: number;
}

export interface StopOrder {
    id: string;
    order_id: string;
    shipment_order_id: string;
    numero: number;
    status: string;
    total_cents: number;
}

export interface StopManifesto {
    id: string;
    sequence: number;
    status: 'pending' | 'arrived' | 'completed';
    place: {
        id: string;
        name: string;
        address: string | null;
        number: string | null;
        city: string | null;
        province: string | null;
        postal_code: string | null;
        phone: string | null;
        location: { type: 'Point'; coordinates: [number, number] } | null;
    };
    orders: StopOrder[];
    order: StopOrder | null;
    itens: Array<{ codigo: string; nome: string; quantidade: number }>;
}

export interface ManifestDetalhe extends ManifestResumo {
    stops: StopManifesto[];
}

export interface RotaManifesto {
    polyline: [number, number][] | null;
    legs: unknown[];
    distance_m: number | null;
    duration_s: number | null;
    provider: string | null;
    warnings: string[];
}

export interface PedidoProjecao {
    order_id: string;
    shipment_order_id: string;
    shipment_id: string;
    numero: number | null;
    cliente_nome: string | null;
    status: string;
    endereco_entrega: string | null;
    total_cents: number | null;
    itens: Array<{
        produto_codigo: string | null;
        produto_nome: string | null;
        quantidade: number;
        preco_unit_cents: number | null;
    }>;
    proof: { id: string; created_at: string } | null;
}

export interface ComprovanteProva {
    id: string;
    order_id: string;
    method: string;
    created_at: string;
    observacao?: string;
    url: string;
    url_expira_em: string;
}

export const MOTIVOS_DEVOLUCAO = [
    { valor: 'cliente_ausente', rotulo: 'Cliente ausente' },
    { valor: 'endereco_incorreto', rotulo: 'Endereço incorreto' },
    { valor: 'recusado', rotulo: 'Recusado' },
    { valor: 'estabelecimento_fechado', rotulo: 'Estabelecimento fechado' },
    { valor: 'problema_no_pedido', rotulo: 'Problema com pedido' },
    { valor: 'outro', rotulo: 'Outro' },
] as const;

export type MotivoDevolucao = (typeof MOTIVOS_DEVOLUCAO)[number]['valor'];

export const ROTULO_MOTIVO: Record<MotivoDevolucao, string> = Object.fromEntries(
    MOTIVOS_DEVOLUCAO.map((m) => [m.valor, m.rotulo])
) as Record<MotivoDevolucao, string>;

export function rotuloStatusPedido(status: string): string {
    switch (status) {
        case 'na_carga':
            return 'Na carga';
        case 'em_rota':
            return 'Em rota';
        case 'em_atendimento':
            return 'Em atendimento';
        case 'entregue':
            return 'Entregue';
        case 'devolvido':
            return 'Devolvido';
        default:
            return status || '—';
    }
}

export function formatoStatusPedidoClasse(status: string): string {
    if (status === 'entregue') return 'nexus-badge nexus-badge-ok';
    if (status === 'devolvido') return 'nexus-badge nexus-badge-erro';
    if (status === 'em_atendimento') return 'nexus-badge nexus-badge-info';
    if (status === 'em_rota') return 'nexus-badge nexus-badge-info';
    return 'nexus-badge nexus-badge-neutro';
}

export function rotuloStatusCarga(manifest: Pick<ManifestResumo, 'status' | 'status_carga'>): string {
    if (manifest.status_carga === 'em_rota') return 'Em rota';
    if (manifest.status_carga === 'montando') return 'Montando carga';
    if (manifest.status_carga === 'concluida') return 'Concluída';
    if (manifest.status_carga === 'cancelada') return 'Cancelada';
    if (manifest.status === 'in_progress') return 'Em rota';
    if (manifest.status === 'completed') return 'Concluída';
    if (manifest.status === 'cancelled') return 'Cancelada';
    return 'Ativa';
}

export function cargaEmRota(manifest: Pick<ManifestResumo, 'status_carga'> | null | undefined): boolean {
    return manifest?.status_carga === 'em_rota';
}

export function formatarDataHora(iso: string | null | undefined, timezone?: string | null): string {
    if (!iso) return '—';
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return '—';
    try {
        return d.toLocaleString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            ...(timezone ? { timeZone: timezone } : {}),
        });
    } catch {
        return d.toISOString();
    }
}

export function formatarData(iso: string | null | undefined, timezone?: string | null): string {
    if (!iso) return '—';
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return '—';
    try {
        return d.toLocaleDateString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            ...(timezone ? { timeZone: timezone } : {}),
        });
    } catch {
        return d.toISOString().slice(0, 10);
    }
}

export function formatarDistancia(metros: number | null | undefined): string {
    if (metros == null || !Number.isFinite(metros)) return '—';
    if (metros < 1000) return `${Math.round(metros)} m`;
    return `${(metros / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`;
}

export function formatarDuracao(segundos: number | null | undefined): string {
    if (segundos == null || !Number.isFinite(segundos)) return '—';
    const total = Math.max(0, Math.round(segundos));
    if (total < 60) return `${total} s`;
    const horas = Math.floor(total / 3600);
    const minutos = Math.round((total % 3600) / 60);
    if (horas > 0) return `${horas} h ${String(minutos).padStart(2, '0')} min`;
    return `${minutos} min`;
}

export function formatarMoeda(cents: number | null | undefined): string {
    if (cents == null || !Number.isFinite(cents)) return '—';
    try {
        return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    } catch {
        return `R$ ${(cents / 100).toFixed(2)}`;
    }
}

export function enderecoDaParada(stop: StopManifesto): string {
    const partes = [stop.place.address, stop.place.number, stop.place.city, stop.place.province].filter((p): p is string => Boolean(p && p.trim()));
    return partes.length > 0 ? partes.join(', ') : 'Endereço não informado';
}
