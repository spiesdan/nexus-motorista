/**
 * Barra/painel da fila offline: mostra ações pendentes/falhas, tentativas,
 * último erro e permite reenviar (mesma Idempotency-Key) ou remover uma falha.
 */
import React from 'react';
import type { QueueSnapshot } from './offlineQueue';

export interface QueuePanelProps {
    snapshot: QueueSnapshot;
    online: boolean;
    aberto: boolean;
    onToggle: () => void;
    onFlush: () => void;
    onRetryFailed: () => void;
    onRetryItem: (id: string) => void;
    onRemoveItem: (id: string) => void;
}

function rotuloStatus(status: string): string {
    if (status === 'syncing') return 'Enviando…';
    if (status === 'failed') return 'Falhou';
    return 'Na fila';
}

export function QueuePanel({ snapshot, online, aberto, onToggle, onFlush, onRetryFailed, onRetryItem, onRemoveItem }: QueuePanelProps) {
    const total = snapshot.pendingCount + snapshot.failedCount + snapshot.strandedCount;
    if (total === 0) return null;
    return (
        <section className="nexus-fila" aria-label="Fila offline" data-testid="fila-offline">
            <button type="button" className="nexus-fila-barra" onClick={onToggle} aria-expanded={aberto} data-testid="fila-toggle">
                <span>
                    <strong>Fila offline</strong>: {snapshot.pendingCount} pendente{snapshot.pendingCount === 1 ? '' : 's'}
                    {snapshot.failedCount > 0 ? ` · ${snapshot.failedCount} falha${snapshot.failedCount === 1 ? '' : 's'}` : ''}
                    {snapshot.strandedCount > 0 ? ` · ${snapshot.strandedCount} de outro motorista` : ''}
                </span>
                <span aria-hidden='true'>{aberto ? '▴' : '▾'}</span>
            </button>
            {aberto ? (
                <div className="nexus-fila-painel" data-testid="fila-painel">
                    {!online ? <p className="nexus-banner nexus-banner-warn">Sem conexão. As ações ficam guardadas até o sinal voltar.</p> : null}
                    {snapshot.paused ? (
                        <p className="nexus-banner nexus-banner-warn" role="status">
                            Sessão expirada ou encerrada: a fila está pausada e só será reenviada quando o mesmo motorista entrar de novo.
                        </p>
                    ) : null}
                    {snapshot.strandedCount > 0 ? (
                        <p className="nexus-banner nexus-banner-info" role="status">
                            Há {snapshot.strandedCount} ação(ões) de outro motorista neste aparelho. Elas não serão enviadas com a sua sessão.
                        </p>
                    ) : null}
                    <ul className="nexus-fila-itens">
                        {snapshot.items.map((item) => (
                            <li key={item.id} className="nexus-fila-item" data-testid="fila-item">
                                <div className="nexus-row-between">
                                    <strong>{item.label}</strong>
                                    <span className={`nexus-badge ${item.status === 'failed' ? 'nexus-badge-erro' : item.status === 'syncing' ? 'nexus-badge-info' : 'nexus-badge-neutro'}`}>{rotuloStatus(item.status)}</span>
                                </div>
                                <p className="nexus-muted nexus-small">
                                    {item.attempts > 0 ? `Tentativas: ${item.attempts}` : 'Ainda não enviada'}
                                    {item.lastStatus ? ` · HTTP ${item.lastStatus}` : ''}
                                    {item.lastError ? ` · ${item.lastError}` : ''}
                                </p>
                                {item.status === 'failed' ? (
                                    <div className="nexus-actions">
                                        <button type="button" className="nexus-button nexus-button-secondary nexus-button-compact" onClick={() => onRetryItem(item.id)} data-testid="fila-retry-item">
                                            Tentar de novo
                                        </button>
                                        <button type="button" className="nexus-button nexus-button-ghost nexus-button-compact" onClick={() => onRemoveItem(item.id)} data-testid="fila-remover-item">
                                            Remover
                                        </button>
                                    </div>
                                ) : null}
                            </li>
                        ))}
                    </ul>
                    <div className="nexus-actions">
                        {snapshot.failedCount > 0 ? (
                            <button type="button" className="nexus-button nexus-button-secondary nexus-button-compact" onClick={onRetryFailed} data-testid="fila-retry-todas">
                                Tentar todas as falhas
                            </button>
                        ) : null}
                        {snapshot.pendingCount > 0 ? (
                            <button type="button" className="nexus-button nexus-button-compact" onClick={onFlush} disabled={snapshot.isFlushing || !online || snapshot.paused} data-testid="fila-enviar-agora">
                                {snapshot.isFlushing ? 'Enviando…' : 'Enviar agora'}
                            </button>
                        ) : null}
                    </div>
                </div>
            ) : null}
        </section>
    );
}
