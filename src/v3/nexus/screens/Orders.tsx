import React, { useCallback, useMemo, useRef, useState } from 'react';
import { isQueuedAck, useNexus } from '../session';
import { friendlyError } from '../errors';
import {
    formatMoneyCents,
    isArrivedStatus,
    isDeliveredStatus,
    isReturnedStatus,
    isTerminalOrderStatus,
    orderStatusLabel,
    type OrderProjection,
} from '../api';
import { MOTIVOS_DEVOLUCAO, motivoValido } from '../devolucaoMotivos';
import { latLngOfPlace, navigationUrl, type LatLng } from '../geo';
import { capturePhotoFromInput, useAsyncData } from '../hooks';
import { Banner, Button, Card, Dialog, EmptyState, ScreenHeader, Spinner, StatusPill, TextField } from '../components/ui';
import { Icon } from '../components/Icon';
import { nexusApi } from '../api';

export interface OrdersScreenProps {
    orders: OrderProjection[];
    loading: boolean;
    error: unknown;
    refresh: () => void;
    onOpenOrder: (orderId: string) => void;
    hasMore?: boolean;
}

type Filter = 'pending' | 'delivered' | 'returned';

export function OrdersScreen({ orders, loading, error, refresh, onOpenOrder, hasMore }: OrdersScreenProps) {
    const [filter, setFilter] = useState<Filter>('pending');
    const filtered = useMemo(
        () =>
            orders.filter((order) => {
                if (filter === 'delivered') return isDeliveredStatus(order.status);
                if (filter === 'returned') return isReturnedStatus(order.status);
                return !isTerminalOrderStatus(order.status);
            }),
        [filter, orders]
    );
    const counts = useMemo(
        () => ({
            pending: orders.filter((o) => !isTerminalOrderStatus(o.status)).length,
            delivered: orders.filter((o) => isDeliveredStatus(o.status)).length,
            returned: orders.filter((o) => isReturnedStatus(o.status)).length,
        }),
        [orders]
    );

    return (
        <div data-testid="orders-screen">
            <ScreenHeader
                title="Minhas entregas"
                subtitle="Pedidos das suas cargas"
                action={
                    <button type="button" className="nx-icon-btn" onClick={refresh} aria-label="Atualizar entregas" data-testid="orders-refresh">
                        <Icon name="refresh" size={20} />
                    </button>
                }
            />
            <div className="nx-scroll nx-stack">
                <div className="nx-filter-row" role="group" aria-label="Filtrar entregas">
                    {(
                        [
                            ['pending', 'Pendentes', counts.pending],
                            ['delivered', 'Entregues', counts.delivered],
                            ['returned', 'Devolvidas', counts.returned],
                        ] as const
                    ).map(([key, label, count]) => (
                        <button key={key} type="button" className={filter === key ? 'nx-chip nx-chip--active' : 'nx-chip'} aria-pressed={filter === key} onClick={() => setFilter(key)} data-testid={`orders-filter-${key}`}>
                            {label} <span className="nx-chip-count">{count}</span>
                        </button>
                    ))}
                </div>
                {error && !orders.length ? (
                    <Banner tone="danger" testId="orders-error">
                        {friendlyError(error)} <Button variant="ghost" onClick={refresh}>Tentar novamente</Button>
                    </Banner>
                ) : null}
                {error && orders.length ? (
                    <Banner tone="warning" testId="orders-refresh-error">
                        Não foi possível atualizar a lista agora: {friendlyError(error)}{' '}
                        <Button variant="ghost" onClick={refresh} testId="orders-refresh-retry">
                            Tentar novamente
                        </Button>
                    </Banner>
                ) : null}
                {loading && !orders.length ? <Spinner label="Carregando suas entregas..." /> : null}
                {!loading && !error && !orders.length ? (
                    <EmptyState icon="orders" title="Nenhuma entrega ainda">
                        As entregas aparecem aqui quando o despachante publicar uma carga para você.
                    </EmptyState>
                ) : null}
                {!loading && orders.length > 0 && filtered.length === 0 ? (
                    <EmptyState icon="check" title="Nada neste filtro">
                        Troque o filtro para ver as outras entregas.
                    </EmptyState>
                ) : null}
                {filtered.length ? (
                    <ul className="nx-list" data-testid="orders-list">
                        {filtered.map((order) => (
                            <li key={order.order_id}>
                                <button type="button" className="nx-order-card" onClick={() => onOpenOrder(order.order_id)} data-testid={`order-card-${order.order_id}`}>
                                    <span className="nx-grow">
                                        <span className="nx-stop-name">{order.numero || order.order_id}</span>
                                        <span className="nx-stop-address">{order.cliente_nome || 'Cliente'}</span>
                                        {order.endereco_entrega ? <span className="nx-muted">{order.endereco_entrega}</span> : null}
                                        {formatMoneyCents(order.total_cents) ? <span className="nx-muted">{formatMoneyCents(order.total_cents)}</span> : null}
                                    </span>
                                    <StatusPill
                                        label={orderStatusLabel(order.status)}
                                        tone={isDeliveredStatus(order.status) ? 'success' : isReturnedStatus(order.status) ? 'danger' : isArrivedStatus(order.status) ? 'brand' : 'neutral'}
                                    />
                                </button>
                            </li>
                        ))}
                    </ul>
                ) : null}
                {hasMore ? <p className="nx-muted">Mostrando as primeiras entregas. Atualize para ver as mais recentes.</p> : null}
            </div>
        </div>
    );
}

export interface OrderDetailScreenProps {
    orderId: string;
    destination?: LatLng | null;
    onBack: () => void;
}

export function OrderDetailScreen({ orderId, destination, onBack }: OrderDetailScreenProps) {
    const { adapter, bumpRefresh, isOnline } = useNexus();
    const [localStatus, setLocalStatus] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [message, setMessage] = useState<string | null>(null);
    const [failure, setFailure] = useState<string | null>(null);
    const [returnOpen, setReturnOpen] = useState(false);
    const [motivo, setMotivo] = useState('');
    const [note, setNote] = useState('');
    const fileRef = useRef<HTMLInputElement>(null);

    const orderQuery = useAsyncData(() => nexusApi.order(adapter, orderId), [adapter, orderId], Boolean(orderId));
    const proofsQuery = useAsyncData(() => nexusApi.proofs(adapter, orderId), [adapter, orderId], Boolean(orderId));
    const order = orderQuery.data;
    const proofs = proofsQuery.data ?? [];
    const status = localStatus ?? order?.status;
    const terminal = isTerminalOrderStatus(status);
    const arrived = isArrivedStatus(status);
    const delivered = isDeliveredStatus(status);
    const returned = isReturnedStatus(status);
    const proofWithUrl = proofs.find((p) => typeof p.url === 'string' && p.url) ?? null;
    const geo: LatLng | null = destination ?? latLngOfPlace((order as { latitude?: unknown; longitude?: unknown } | null) ?? null);

    const applyResult = useCallback(
        (result: unknown, nextStatus: string, successText: string, queuedText: string) => {
            if (isQueuedAck(result)) {
                setLocalStatus(nextStatus);
                setMessage(queuedText);
            } else {
                const rawStatus = result && typeof result === 'object' && typeof (result as { status?: unknown }).status === 'string' ? (result as { status: string }).status : nextStatus;
                setLocalStatus(rawStatus);
                setMessage(successText);
            }
            orderQuery.refresh();
            bumpRefresh();
        },
        [bumpRefresh, orderQuery]
    );

    const updateActivity = async (activity: 'em_atendimento' | 'entregue', successText: string, queuedText: string) => {
        setBusy(activity);
        setMessage(null);
        setFailure(null);
        try {
            const result = await nexusApi.updateActivity(adapter, orderId, activity);
            applyResult(result, activity, successText, queuedText);
        } catch (err) {
            setFailure(friendlyError(err));
        } finally {
            setBusy(null);
        }
    };

    const onPhotoPicked = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const input = event.target;
        if (!isOnline) {
            setFailure('A foto exige conexão. Você pode entregar sem foto.');
            input.value = '';
            return;
        }
        setBusy('photo');
        setMessage(null);
        setFailure(null);
        try {
            const photo = await capturePhotoFromInput(input);
            if (!photo) return;
            await nexusApi.capturePhoto(adapter, orderId, photo.base64);
            setMessage('Foto enviada como comprovante.');
            proofsQuery.refresh();
            orderQuery.refresh();
            bumpRefresh();
        } catch (err) {
            const messageText = err instanceof Error && /foto|10 MB|JPEG|PNG|WebP/i.test(err.message) ? err.message : friendlyError(err);
            setFailure(messageText);
        } finally {
            input.value = '';
            setBusy(null);
        }
    };

    const confirmReturn = async () => {
        if (!motivoValido(motivo)) {
            setFailure('Escolha um motivo para devolver.');
            return;
        }
        setBusy('fail');
        setFailure(null);
        setMessage(null);
        try {
            const result = await nexusApi.failOrder(adapter, orderId, motivo, note);
            applyResult(result, 'devolvido', 'Devolução registrada.', 'Sem conexão: a devolução foi guardada e será enviada quando a rede voltar.');
            setReturnOpen(false);
            setMotivo('');
            setNote('');
        } catch (err) {
            setFailure(friendlyError(err));
        } finally {
            setBusy(null);
        }
    };

    const retry = () => {
        orderQuery.refresh();
        proofsQuery.refresh();
    };

    if (orderQuery.loading && !order) {
        return (
            <div data-testid="order-detail-screen">
                <ScreenHeader title="Entrega" onBack={onBack} />
                <div className="nx-scroll">
                    <Spinner label="Carregando a entrega..." />
                </div>
            </div>
        );
    }

    if (!order) {
        return (
            <div data-testid="order-detail-screen">
                <ScreenHeader title="Entrega" onBack={onBack} />
                <div className="nx-scroll nx-stack">
                    {orderQuery.error ? (
                        <Banner tone="danger" testId="order-error">
                            {friendlyError(orderQuery.error)} <Button variant="ghost" onClick={retry}>Tentar novamente</Button>
                        </Banner>
                    ) : (
                        <EmptyState icon="orders" title="Entrega não encontrada" action={<Button variant="secondary" onClick={onBack}>Voltar</Button>}>
                            Atualize a lista de entregas e tente novamente.
                        </EmptyState>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div data-testid="order-detail-screen">
            <ScreenHeader title={`Entrega ${order.numero || ''}`.trim()} subtitle={order.cliente_nome} onBack={onBack} />
            <div className="nx-scroll nx-stack">
                {orderQuery.error ? <Banner tone="warning">Não foi possível atualizar os dados desta entrega agora.</Banner> : null}

                <Card className="nx-stack" testId="order-summary-card">
                    <div className="nx-row-between">
                        <div>
                            <p className="nx-eyebrow">Pedido</p>
                            <h2 className="nx-card-title" data-testid="order-client">
                                {order.numero || order.order_id}
                            </h2>
                        </div>
                        <StatusPill label={orderStatusLabel(status)} tone={delivered ? 'success' : returned ? 'danger' : arrived ? 'brand' : 'neutral'} />
                    </div>
                    <div className="nx-stack-tight">
                        <p className="nx-strong">{order.cliente_nome || 'Cliente'}</p>
                        <p className="nx-body">{order.endereco_entrega || 'Endereço não informado'}</p>
                        {formatMoneyCents(order.total_cents) ? <p className="nx-body nx-strong">{formatMoneyCents(order.total_cents)}</p> : null}
                    </div>
                    {order.itens?.length ? (
                        <div>
                            <p className="nx-label">Itens</p>
                            <ul className="nx-item-list">
                                {order.itens.map((item, index) => (
                                    <li key={`${item.produto_codigo ?? index}`}>
                                        <span>
                                            {Number(item.quantidade ?? 1)}× {item.produto_nome || item.nome || 'Item'}
                                        </span>
                                        {formatMoneyCents(item.preco_unit_cents) ? <span className="nx-muted">{formatMoneyCents(item.preco_unit_cents)}</span> : null}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ) : null}
                </Card>

                {delivered || returned ? (
                    <Banner tone={delivered ? 'success' : 'warning'} testId="order-terminal-banner">
                        {delivered ? 'Entrega concluída.' : 'Entrega devolvida.'}
                    </Banner>
                ) : null}

                {message ? (
                    <Banner tone={message.startsWith('Sem conexão') ? 'info' : 'success'} testId="order-status-message">
                        {message}
                    </Banner>
                ) : null}
                {failure ? (
                    <Banner tone="danger" testId="order-status-error">
                        {failure}
                    </Banner>
                ) : null}

                {!terminal ? (
                    <>
                        <Card className="nx-stack" testId="order-actions-card">
                            <h2 className="nx-section-title">O que fazer agora</h2>
                            {!arrived ? (
                                <Button
                                    variant="secondary"
                                    fullWidth
                                    loading={busy === 'em_atendimento'}
                                    disabled={Boolean(busy)}
                                    onClick={() => void updateActivity('em_atendimento', 'Chegada registrada.', 'Sem conexão: sua chegada foi guardada e será enviada quando a rede voltar.')}
                                    testId="order-arrive"
                                >
                                    Chegar ao cliente
                                </Button>
                            ) : (
                                <p className="nx-muted" data-testid="order-arrived-note">
                                    Chegada registrada. Tire a foto, se quiser, e conclua a entrega.
                                </p>
                            )}
                            <Button
                                variant="secondary"
                                fullWidth
                                icon="camera"
                                loading={busy === 'photo'}
                                disabled={Boolean(busy) || !isOnline}
                                onClick={() => fileRef.current?.click()}
                                testId="order-photo-button"
                            >
                                {proofWithUrl ? 'Trocar foto do comprovante' : 'Tirar ou escolher foto (opcional)'}
                            </Button>
                            <input
                                ref={fileRef}
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                capture="environment"
                                onChange={(e) => void onPhotoPicked(e)}
                                className="nx-file-input"
                                tabIndex={-1}
                                aria-hidden="true"
                                data-testid="order-photo-input"
                            />
                            <p className="nx-muted" data-testid="order-photo-note">
                                A foto é opcional — você pode entregar sem foto. Se alguém aparecer na imagem, avise a pessoa. A foto exige conexão
                                {!isOnline ? ' e não está disponível sem rede agora.' : '.'}
                            </p>
                            <Button
                                fullWidth
                                loading={busy === 'entregue'}
                                disabled={Boolean(busy)}
                                onClick={() => void updateActivity('entregue', 'Entrega registrada.', 'Sem conexão: a entrega foi guardada e será enviada quando a rede voltar.')}
                                testId="order-deliver"
                            >
                                Entregar
                            </Button>
                            <Button variant="danger" fullWidth disabled={Boolean(busy)} onClick={() => setReturnOpen(true)} testId="order-return-button">
                                Devolver
                            </Button>
                        </Card>
                    </>
                ) : null}

                {proofWithUrl ? (
                    <Card className="nx-stack" testId="order-proof-card">
                        <p className="nx-eyebrow">Comprovante por foto</p>
                        <img src={proofWithUrl.url ?? ''} alt="Foto do comprovante de entrega" className="nx-proof-img" />
                        <p className="nx-muted">Enviado em {proofWithUrl.created_at ? new Date(proofWithUrl.created_at).toLocaleString('pt-BR') : 'data não informada'}. O link da imagem expira em pouco tempo por segurança.</p>
                    </Card>
                ) : null}

                {geo ? (
                    <a className="nx-btn nx-btn--secondary nx-btn--full" href={navigationUrl(geo, 'google')} target="_blank" rel="noopener noreferrer" data-testid="order-navigate">
                        <span>Navegar no Google Maps</span>
                    </a>
                ) : (
                    <Button variant="secondary" fullWidth disabled testId="order-navigate-disabled">
                        Navegar (sem coordenadas neste pedido)
                    </Button>
                )}

                <Dialog
                    open={returnOpen}
                    title="Devolver entrega"
                    onClose={() => !busy && setReturnOpen(false)}
                    testId="return-dialog"
                    actions={
                        <>
                            <Button variant="secondary" onClick={() => setReturnOpen(false)} disabled={busy === 'fail'}>
                                Cancelar
                            </Button>
                            <Button variant="danger" onClick={() => void confirmReturn()} loading={busy === 'fail'} disabled={!motivo} testId="return-confirm">
                                Confirmar devolução
                            </Button>
                        </>
                    }
                >
                    <fieldset className="nx-radio-group">
                        <legend className="nx-label">Motivo da devolução</legend>
                        {MOTIVOS_DEVOLUCAO.map((option) => (
                            <label key={option.codigo} className={motivo === option.codigo ? 'nx-radio-row nx-radio-row--selected' : 'nx-radio-row'}>
                                <input type="radio" name="motivo-devolucao" value={option.codigo} checked={motivo === option.codigo} onChange={() => setMotivo(option.codigo)} data-testid={`return-motivo-${option.codigo}`} />
                                <span>{option.rotulo}</span>
                            </label>
                        ))}
                    </fieldset>
                    <TextField label="Observação (opcional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Algo que ajude o despachante a entender" testId="return-note" inputTestId="return-note-input" />
                    <p className="nx-muted">A devolução fica guardada offline se a rede cair e será enviada quando a conexão voltar.</p>
                </Dialog>
            </div>
        </div>
    );
}

export default OrdersScreen;
