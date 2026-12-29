/**
 * Detalhe da carga: resumo, versão publicada (CAS/409), mapa esquemático da
 * rota salva e lista de paradas/pedidos na ordem publicada.
 */
import React from 'react';
import {
    enderecoDaParada,
    formatarDataHora,
    formatarDistancia,
    formatarDuracao,
    rotuloStatusCarga,
    rotuloStatusPedido,
    type ManifestDetalhe,
    type RotaManifesto,
    type StopManifesto,
} from './contract';
import { RouteMap } from './RouteMap';

export interface ManifestScreenProps {
    manifestId: string;
    manifest: ManifestDetalhe | null;
    rota: RotaManifesto | null;
    loading: boolean;
    error: string | null;
    timezone?: string | null;
    confirming: boolean;
    confirmError: string | null;
    confirmOk: string | null;
    gps?: React.ReactNode;
    onBack: () => void;
    onRefresh: () => void;
    onConfirmRoute: () => void;
    onOpenStop: (stopId: string) => void;
}

function rotuloStatusParada(status: StopManifesto['status']): string {
    if (status === 'arrived') return 'Chegou';
    if (status === 'completed') return 'Concluída';
    return 'Pendente';
}

function classeStatusParada(status: StopManifesto['status']): string {
    if (status === 'arrived') return 'nexus-badge nexus-badge-info';
    if (status === 'completed') return 'nexus-badge nexus-badge-ok';
    return 'nexus-badge nexus-badge-neutro';
}

export function ManifestScreen({
    manifestId,
    manifest,
    rota,
    loading,
    error,
    timezone,
    confirming,
    confirmError,
    confirmOk,
    gps,
    onBack,
    onRefresh,
    onConfirmRoute,
    onOpenStop,
}: ManifestScreenProps) {
    const stops = manifest?.stops ?? [];
    const emRota = manifest?.status_carga === 'em_rota';
    const confirmada = manifest ? manifest.rota_versao_confirmada === manifest.revision : false;

    return (
        <div className="nexus-stack" data-testid="manifest-detalhe">
            <section className="nexus-card">
                <div className="nexus-row-between">
                    <button type="button" className="nexus-button nexus-button-ghost nexus-button-compact" onClick={onBack} data-testid="voltar-cargas">
                        ← Voltar
                    </button>
                    <button type="button" className="nexus-button nexus-button-secondary nexus-button-compact" onClick={onRefresh} disabled={loading} data-testid="atualizar-carga">
                        {loading ? 'Atualizando…' : 'Atualizar'}
                    </button>
                </div>
                <div className="nexus-row-between nexus-mt-12">
                    <h1>Carga {manifest ? String(manifest.numero).padStart(3, '0') : ''}</h1>
                    {manifest ? <span className={`nexus-badge ${emRota ? 'nexus-badge-info' : manifest.status_carga === 'concluida' ? 'nexus-badge-ok' : 'nexus-badge-neutro'}`}>{rotuloStatusCarga(manifest)}</span> : null}
                </div>
                {manifest ? (
                    <>
                        <p className="nexus-muted nexus-small">
                            {manifest.status_carga === 'concluida'
                                ? `Concluída em ${formatarDataHora(manifest.completed_at ?? manifest.started_at, timezone)}`
                                : `Início: ${formatarDataHora(manifest.started_at ?? manifest.scheduled_date, timezone)}`}
                            {manifest.vehicle?.placa ? ` · Veículo ${manifest.vehicle.placa}` : ''}
                            {manifest.driver_name ? ` · Motorista ${manifest.driver_name}` : ''}
                        </p>
                        <div className="nexus-progress" aria-label={`Progresso: ${manifest.delivered_count} de ${manifest.orders_count} pedidos entregues`}>
                            <span style={{ width: `${manifest.orders_count > 0 ? Math.min(100, Math.round((manifest.delivered_count / manifest.orders_count) * 100)) : 0}%` }} />
                        </div>
                        <dl className="nexus-meta-grid">
                            <div>
                                <dt>Entregues</dt>
                                <dd data-testid="detalhe-entregues">
                                    {manifest.delivered_count}/{manifest.orders_count}
                                </dd>
                            </div>
                            <div>
                                <dt>Pendentes</dt>
                                <dd>{manifest.pending_count}</dd>
                            </div>
                            <div>
                                <dt>Paradas</dt>
                                <dd>{manifest.stops_count}</dd>
                            </div>
                            <div>
                                <dt>Distância</dt>
                                <dd>{formatarDistancia(manifest.total_distance_m ?? rota?.distance_m)}</dd>
                            </div>
                            <div>
                                <dt>Duração</dt>
                                <dd>{formatarDuracao(manifest.total_duration_s ?? rota?.duration_s)}</dd>
                            </div>
                            <div>
                                <dt>Rota publicada</dt>
                                <dd data-testid="detalhe-versao-rota">v{manifest.revision}</dd>
                            </div>
                        </dl>
                    </>
                ) : null}
            </section>

            {error ? (
                <p className="nexus-banner nexus-banner-error" role="alert" data-testid="detalhe-erro">
                    {error}
                </p>
            ) : null}

            {loading && !manifest ? (
                <section className="nexus-card" role="status" aria-live="polite">
                    <p className="nexus-muted">Carregando carga, rota e paradas…</p>
                </section>
            ) : null}

            {manifest ? (
                <section className="nexus-card" aria-labelledby="nexus-versao-rota-title" data-testid="card-versao-rota">
                    <h2 id="nexus-versao-rota-title">Versão publicada da rota</h2>
                    {confirmada ? (
                        <p className="nexus-banner nexus-banner-ok" role="status" data-testid="rota-confirmada">
                            Versão v{manifest.revision} confirmada{manifest.rota_confirmada_em ? ` em ${formatarDataHora(manifest.rota_confirmada_em, timezone)}` : ''}.
                        </p>
                    ) : emRota ? (
                        <>
                            <p className="nexus-banner nexus-banner-warn" role="status" data-testid="rota-a-confirmar">
                                A rota publicada está na versão v{manifest.revision} e ainda não foi confirmada neste aparelho. Se a transportadora publicar outra versão antes de você confirmar, o servidor responde 409 e pede para conferir a rota atualizada.
                            </p>
                            <div className="nexus-actions">
                                <button type="button" className="nexus-button" onClick={onConfirmRoute} disabled={confirming || manifest.revision < 1} data-testid="confirmar-versao-rota">
                                    {confirming ? 'Confirmando…' : `Confirmar versão v${manifest.revision}`}
                                </button>
                            </div>
                        </>
                    ) : (
                        <p className="nexus-muted" data-testid="rota-fora-de-rota">
                            A confirmação da rota fica disponível enquanto a carga estiver em rota. Esta carga está como {rotuloStatusCarga(manifest)}.
                        </p>
                    )}
                    {manifest.revision < 1 && emRota ? <p className="nexus-muted nexus-small">Ainda não há versão de rota publicada para confirmar.</p> : null}
                    {confirmError ? (
                        <p className="nexus-banner nexus-banner-error" role="alert" data-testid="confirmar-rota-erro">
                            {confirmError}
                        </p>
                    ) : null}
                    {confirmOk ? (
                        <p className="nexus-banner nexus-banner-ok" role="status" data-testid="confirmar-rota-ok">
                            {confirmOk}
                        </p>
                    ) : null}
                </section>
            ) : null}

            {manifest && gps ? gps : null}

            {manifest ? (
                <section className="nexus-card" aria-labelledby="nexus-mapa-title">
                    <h2 id="nexus-mapa-title">Rota e paradas</h2>
                    <RouteMap rota={rota} stops={stops} />
                    {rota?.warnings && rota.warnings.length > 0 ? (
                        <p className="nexus-muted nexus-small" data-testid="rota-avisos">
                            Avisos da rota: {rota.warnings.join(', ')}.
                        </p>
                    ) : null}
                    {stops.length === 0 ? (
                        <p className="nexus-muted" data-testid="sem-paradas">
                            Nenhuma parada atribuída a você nesta carga.
                        </p>
                    ) : (
                        <ol className="nexus-lista-paradas" data-testid="lista-paradas">
                            {stops.map((stop) => (
                                <li key={stop.id}>
                                    <article className="nexus-parada-card" data-testid="card-parada">
                                        <div className="nexus-row-between">
                                            <h3>
                                                <span className="nexus-parada-numero">{stop.sequence}</span> {stop.place.name || 'Parada sem nome'}
                                            </h3>
                                            <span className={classeStatusParada(stop.status)}>{rotuloStatusParada(stop.status)}</span>
                                        </div>
                                        <p className="nexus-muted nexus-small">{enderecoDaParada(stop)}</p>
                                        <p className="nexus-small">
                                            {stop.orders.length} pedido{stop.orders.length === 1 ? '' : 's'}
                                            {stop.orders.length > 0 ? `: ${stop.orders.map((o) => `#${o.numero} (${rotuloStatusPedido(o.status)})`).join(', ')}` : ''}
                                        </p>
                                        {stop.itens.length > 0 ? (
                                            <p className="nexus-muted nexus-small">Itens: {stop.itens.map((i) => `${i.quantidade}× ${i.nome || i.codigo || 'item'}`).join(', ')}</p>
                                        ) : null}
                                        <div className="nexus-actions">
                                            <button type="button" className="nexus-button nexus-button-secondary" onClick={() => onOpenStop(stop.id)} data-testid="abrir-parada">
                                                {emRota && stop.status !== 'completed' ? 'Ver pedidos e ações' : 'Ver detalhes da parada'}
                                            </button>
                                        </div>
                                    </article>
                                </li>
                            ))}
                        </ol>
                    )}
                </section>
            ) : null}

            {!loading && !manifest && error ? (
                <section className="nexus-card">
                    <p className="nexus-muted">Não foi possível abrir a carga {manifestId.slice(0, 8)}…</p>
                </section>
            ) : null}
        </div>
    );
}
