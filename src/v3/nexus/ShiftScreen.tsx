/**
 * Tela Turno: saudação, sessão e carga ativa (em rota primeiro; em preparação
 * quando ainda não há rota). Dados vêm de GET drivers/:driverId/manifests.
 */
import React from 'react';
import { formatarDataHora, formatarDistancia, rotuloStatusCarga, type ManifestResumo } from './contract';

export interface ShiftScreenProps {
    driverName?: string;
    organizationName?: string;
    timezone?: string | null;
    expiresAt: string;
    manifests: ManifestResumo[];
    loading: boolean;
    error: string | null;
    onRefresh: () => void;
    onOpenManifest: (id: string) => void;
    onOpenDeliveries: () => void;
    onOpenHistory: () => void;
}

function resumoCarga(m: ManifestResumo): string {
    const partes = [`${m.delivered_count}/${m.orders_count} pedidos entregues`, `${m.stops_count} paradas`];
    const dist = formatarDistancia(m.total_distance_m);
    if (dist !== '—') partes.push(dist);
    return partes.join(' · ');
}

export function ShiftScreen({ driverName, organizationName, timezone, expiresAt, manifests, loading, error, onRefresh, onOpenManifest, onOpenDeliveries, onOpenHistory }: ShiftScreenProps) {
    const emRota = manifests.filter((m) => m.status_carga === 'em_rota');
    const emPreparacao = manifests.filter((m) => m.status_carga === 'montando');
    const ativas = emRota.length > 0 ? emRota : emPreparacao;
    const outrasAtivas = ativas.length === 0 ? manifests.filter((m) => m.status !== 'completed' && m.status !== 'cancelled') : [];

    return (
        <div className="nexus-stack" data-testid="nexus-home">
            <section className="nexus-card" aria-labelledby="nexus-home-title">
                <h1 id="nexus-home-title">Turno</h1>
                <p className="nexus-muted">
                    {driverName ? `Olá, ${driverName}.` : 'Sessão do motorista ativa.'}
                    {organizationName ? ` Organização: ${organizationName}.` : ''}
                </p>
                <p className="nexus-muted nexus-small" data-testid="session-expiry">
                    Sessão válida até {formatarDataHora(expiresAt, timezone)}. Ela não é renovada sozinha: ao expirar, entre novamente.
                </p>
                <div className="nexus-actions">
                    <button type="button" className="nexus-button nexus-button-secondary" onClick={onRefresh} disabled={loading} data-testid="refresh-turno">
                        {loading ? 'Atualizando…' : 'Atualizar'}
                    </button>
                </div>
            </section>

            {error ? (
                <p className="nexus-banner nexus-banner-error" role="alert" data-testid="turno-error">
                    {error}
                </p>
            ) : null}

            {loading && manifests.length === 0 ? (
                <section className="nexus-card" role="status" aria-live="polite" data-testid="turno-carregando">
                    <p className="nexus-muted">Carregando suas cargas…</p>
                </section>
            ) : null}

            {!loading && manifests.length === 0 && !error ? (
                <section className="nexus-card" data-testid="turno-sem-carga">
                    <h2>Nenhuma carga atribuída</h2>
                    <p className="nexus-muted">Quando a transportadora publicar uma carga para você, ela aparece aqui e em Minhas entregas.</p>
                </section>
            ) : null}

            {ativas.map((m) => (
                <section key={m.id} className="nexus-card nexus-card-destaque" aria-labelledby={`carga-${m.id}`} data-testid="carga-ativa">
                    <div className="nexus-row-between">
                        <h2 id={`carga-${m.id}`}>Carga {String(m.numero).padStart(3, '0')}</h2>
                        <span className={`nexus-badge ${m.status_carga === 'em_rota' ? 'nexus-badge-info' : 'nexus-badge-neutro'}`}>{rotuloStatusCarga(m)}</span>
                    </div>
                    <p className="nexus-muted">{resumoCarga(m)}</p>
                    <div className="nexus-progress" aria-label={`Progresso: ${m.delivered_count} de ${m.orders_count} pedidos entregues`}>
                        <span style={{ width: `${m.orders_count > 0 ? Math.min(100, Math.round((m.delivered_count / m.orders_count) * 100)) : 0}%` }} />
                    </div>
                    <dl className="nexus-meta-grid">
                        <div>
                            <dt>Pendentes</dt>
                            <dd>{m.pending_count}</dd>
                        </div>
                        <div>
                            <dt>Paradas</dt>
                            <dd>{m.stops_count}</dd>
                        </div>
                        <div>
                            <dt>Veículo</dt>
                            <dd>{m.vehicle?.placa || 'Não informado'}</dd>
                        </div>
                        <div>
                            <dt>Rota publicada</dt>
                            <dd>
                                v{m.revision} {m.rota_versao_confirmada === m.revision ? 'confirmada' : 'a confirmar'}
                            </dd>
                        </div>
                    </dl>
                    <div className="nexus-actions">
                        <button type="button" className="nexus-button" onClick={() => onOpenManifest(m.id)} data-testid="abrir-carga-ativa">
                            Abrir rota e paradas
                        </button>
                    </div>
                </section>
            ))}

            {ativas.length === 0 && outrasAtivas.length > 0 ? (
                <section className="nexus-card" data-testid="turno-outras-cargas">
                    <h2>Outras cargas</h2>
                    <ul className="nexus-lista-simples">
                        {outrasAtivas.map((m) => (
                            <li key={m.id}>
                                <button type="button" className="nexus-link-button" onClick={() => onOpenManifest(m.id)}>
                                    Carga {String(m.numero).padStart(3, '0')} · {rotuloStatusCarga(m)} · {m.delivered_count}/{m.orders_count}
                                </button>
                            </li>
                        ))}
                    </ul>
                </section>
            ) : null}

            <section className="nexus-card" aria-labelledby="nexus-atalhos-title">
                <h2 id="nexus-atalhos-title">Minhas entregas</h2>
                <p className="nexus-muted">Acompanhe cargas ativas, paradas e o histórico de cargas concluídas.</p>
                <div className="nexus-actions">
                    <button type="button" className="nexus-button nexus-button-secondary" onClick={onOpenDeliveries} data-testid="atalho-entregas">
                        Ver cargas ativas
                    </button>
                    <button type="button" className="nexus-button nexus-button-ghost" onClick={onOpenHistory} data-testid="atalho-historico">
                        Histórico
                    </button>
                </div>
            </section>
        </div>
    );
}
