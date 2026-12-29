/**
 * Minhas entregas: lista de cargas do motorista do token, dividida entre
 * ativas (montando/em rota) e histórico (concluídas). A carga concluída ou
 * cancelada nunca oferece ação de parada; o BFF também recusa (409).
 */
import React, { useMemo, useState } from 'react';
import { formatarData, formatarDataHora, formatarDistancia, rotuloStatusCarga, type ManifestResumo } from './contract';

export interface DeliveriesScreenProps {
    manifests: ManifestResumo[];
    loading: boolean;
    error: string | null;
    timezone?: string | null;
    initialFilter?: 'ativas' | 'historico';
    onRefresh: () => void;
    onOpenManifest: (id: string) => void;
}

export function DeliveriesScreen({ manifests, loading, error, timezone, initialFilter = 'ativas', onRefresh, onOpenManifest }: DeliveriesScreenProps) {
    const [filtro, setFiltro] = useState<'ativas' | 'historico'>(initialFilter);

    const { ativas, historico } = useMemo(() => {
        const ativas = manifests.filter((m) => m.status_carga !== 'concluida' && m.status_carga !== 'cancelada');
        const historico = manifests.filter((m) => m.status_carga === 'concluida' || m.status_carga === 'cancelada');
        return { ativas, historico };
    }, [manifests]);

    const lista = filtro === 'ativas' ? ativas : historico;

    return (
        <div className="nexus-stack" data-testid="minhas-entregas">
            <section className="nexus-card">
                <div className="nexus-row-between">
                    <h1>Minhas entregas</h1>
                    <button type="button" className="nexus-button nexus-button-secondary nexus-button-compact" onClick={onRefresh} disabled={loading}>
                        {loading ? 'Atualizando…' : 'Atualizar'}
                    </button>
                </div>
                <div className="nexus-segmented" role="tablist" aria-label="Filtrar cargas">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={filtro === 'ativas'}
                        className={filtro === 'ativas' ? 'nexus-segmento ativo' : 'nexus-segmento'}
                        onClick={() => setFiltro('ativas')}
                        data-testid="filtro-ativas"
                    >
                        Ativas ({ativas.length})
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={filtro === 'historico'}
                        className={filtro === 'historico' ? 'nexus-segmento ativo' : 'nexus-segmento'}
                        onClick={() => setFiltro('historico')}
                        data-testid="filtro-historico"
                    >
                        Histórico ({historico.length})
                    </button>
                </div>
            </section>

            {error ? (
                <p className="nexus-banner nexus-banner-error" role="alert">
                    {error}
                </p>
            ) : null}

            {loading && manifests.length === 0 ? (
                <section className="nexus-card" role="status">
                    <p className="nexus-muted">Carregando cargas…</p>
                </section>
            ) : null}

            {!loading && lista.length === 0 ? (
                <section className="nexus-card" data-testid="entregas-vazio">
                    <h2>{filtro === 'ativas' ? 'Nenhuma carga ativa' : 'Nenhuma carga no histórico'}</h2>
                    <p className="nexus-muted">
                        {filtro === 'ativas' ? 'Quando uma carga for atribuída a você, ela aparece aqui.' : 'Cargas concluídas aparecem aqui com o resumo do que foi entregue.'}
                    </p>
                </section>
            ) : null}

            <ul className="nexus-lista-cargas" data-testid="lista-cargas">
                {lista.map((m) => {
                    const pct = m.orders_count > 0 ? Math.min(100, Math.round((m.delivered_count / m.orders_count) * 100)) : 0;
                    return (
                        <li key={m.id}>
                            <article className="nexus-card nexus-delivery-card" data-testid="card-carga">
                                <div className="nexus-row-between">
                                    <h2>Carga {String(m.numero).padStart(3, '0')}</h2>
                                    <span className={`nexus-badge ${m.status_carga === 'em_rota' ? 'nexus-badge-info' : m.status_carga === 'concluida' ? 'nexus-badge-ok' : 'nexus-badge-neutro'}`}>{rotuloStatusCarga(m)}</span>
                                </div>
                                <p className="nexus-muted nexus-small">
                                    {m.status_carga === 'concluida' ? `Concluída em ${formatarDataHora(m.completed_at ?? m.started_at, timezone)}` : `Data: ${formatarData(m.started_at ?? m.scheduled_date, timezone)}`}
                                    {m.vehicle?.placa ? ` · Veículo ${m.vehicle.placa}` : ''}
                                </p>
                                <div className="nexus-progress" aria-hidden='true'>
                                    <span style={{ width: `${pct}%` }} />
                                </div>
                                <p className="nexus-small" data-testid="card-carga-progresso">
                                    <strong>
                                        {m.delivered_count}/{m.orders_count}
                                    </strong>{' '}
                                    entregues · {m.pending_count} pendentes · {m.stops_count} paradas
                                    {m.total_distance_m != null ? ` · ${formatarDistancia(m.total_distance_m)}` : ''}
                                </p>
                                <div className="nexus-actions">
                                    <button type="button" className="nexus-button nexus-button-secondary" onClick={() => onOpenManifest(m.id)} data-testid="abrir-carga">
                                        {m.status_carga === 'em_rota' ? 'Abrir rota e paradas' : 'Ver detalhes'}
                                    </button>
                                </div>
                            </article>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
