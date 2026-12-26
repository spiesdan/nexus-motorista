import React from 'react';
import { useNexus, useQueueSnapshot } from '../session';
import { friendlyError } from '../errors';
import { formatDateShort, manifestProgressCounts, manifestStatusLabel, type ManifestDetail, type OrderProjection } from '../api';
import { formatDistance, formatDuration, latLngOfPlace, isManifestEmRota, type LatLng, type RouteGeometry } from '../geo';
import { Banner, Button, Card, EmptyState, ScreenHeader, Spinner, StatusPill } from '../components/ui';
import { Icon } from '../components/Icon';
import { MapView } from '../maps/MapView';
import type { MapMarkerData } from '../maps/googleMapSurface';

export interface TodayScreenProps {
    manifests: ManifestDetail[];
    selectedManifestId?: string;
    onSelectManifest: (id: string) => void;
    manifest: ManifestDetail | null;
    manifestDetailLoaded: boolean;
    manifestLoading: boolean;
    route: RouteGeometry | null;
    userPosition: LatLng | null;
    orders: OrderProjection[];
    loading: boolean;
    error: unknown;
    refresh: () => void;
    onOpenRoute: () => void;
    onOpenOrders: () => void;
    onOpenStop: (manifestId: string, stopId: string) => void;
    onOpenOrder: (orderId: string) => void;
    onOpenSync: () => void;
}

export function TodayScreen({
    manifests,
    selectedManifestId,
    onSelectManifest,
    manifest,
    manifestDetailLoaded,
    manifestLoading,
    route,
    userPosition,
    orders,
    loading,
    error,
    refresh,
    onOpenRoute,
    onOpenOrders,
    onOpenStop,
    onOpenOrder,
    onOpenSync,
}: TodayScreenProps) {
    const { driver, organization, features } = useNexus();
    const queue = useQueueSnapshot();

    const stops = manifest?.stops ?? [];
    const nextStop = stops.find((s) => s.status === 'arrived') ?? stops.find((s) => s.status !== 'completed');
    const progress = manifestProgressCounts(manifest, manifestDetailLoaded);
    const completed = progress.completed;
    const total = progress.total;
    const pendingOrders = orders.filter((o) => !['entregue', 'devolvido', 'completed', 'returned'].includes(String(o.status ?? '')));
    const vehicleLabel = manifest?.vehicle
        ? 'placa' in (manifest.vehicle as object)
            ? String((manifest.vehicle as { placa?: string }).placa ?? (manifest.vehicle as { name?: string }).name ?? '')
            : String((manifest.vehicle as { name?: string; plate_number?: string }).name ?? (manifest.vehicle as { plate_number?: string }).plate_number ?? '')
        : '';

    const markers: MapMarkerData[] = [];
    for (const stop of stops) {
        const pos = latLngOfPlace(stop.place?.location);
        if (!pos) continue;
        markers.push({
            id: stop.id,
            position: pos,
            label: `${stop.sequence}. ${stop.place?.name ?? 'Parada'}`,
            shortLabel: String(stop.sequence),
            tone: stop.status === 'completed' ? 'done' : stop.id === nextStop?.id ? 'next' : 'stop',
        });
    }
    if (userPosition) markers.push({ id: 'me', position: userPosition, label: 'Você', tone: 'me' });

    const hasRouteOrPoints = markers.length > 0 || Boolean(route?.coordinates?.length);

    return (
        <div data-testid="today-screen">
            <ScreenHeader title="Meu turno" subtitle={`${organization?.nome ?? ''}${driver?.nome ? ` · ${driver.nome}` : ''}`} action={
                <button type="button" className="nx-icon-btn" onClick={refresh} aria-label="Atualizar dados" data-testid="today-refresh">
                    <Icon name="refresh" size={20} />
                </button>
            } />
            <div className="nx-scroll nx-stack">
                {error && !manifests.length ? (
                    <Banner tone="danger" testId="today-error">
                        {friendlyError(error)} <Button variant="ghost" onClick={refresh} testId="today-retry">Tentar novamente</Button>
                    </Banner>
                ) : null}
                {loading && !manifests.length ? <Spinner label="Carregando seu turno..." /> : null}

                {!loading && !error && !manifests.length ? (
                    <EmptyState icon="map" title="Nenhuma carga atribuída" action={<Button variant="secondary" onClick={refresh} testId="today-empty-refresh">Atualizar</Button>}>
                        Quando o despachante publicar uma rota para você, ela aparece aqui.
                    </EmptyState>
                ) : null}

                {manifests.length > 1 ? (
                    <div className="nx-field">
                        <label className="nx-label" htmlFor="manifest-picker">
                            Carga ativa
                        </label>
                        <select
                            id="manifest-picker"
                            className="nx-select"
                            value={selectedManifestId ?? manifests[0]?.id ?? ''}
                            onChange={(e) => onSelectManifest(e.target.value)}
                            data-testid="manifest-picker"
                        >
                            {manifests.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.numero || m.id} · {manifestStatusLabel(m)}
                                </option>
                            ))}
                        </select>
                    </div>
                ) : null}

                {manifest ? (
                    <>
                        <Card className="nx-stack" testId="today-manifest-card">
                            <div className="nx-row-between">
                                <div>
                                    <p className="nx-eyebrow">Carga</p>
                                    <h2 className="nx-card-title" data-testid="today-manifest-number">
                                        {manifest.numero || manifest.id}
                                    </h2>
                                </div>
                                <StatusPill label={manifestStatusLabel(manifest)} tone={isManifestEmRota(manifest) ? 'brand' : 'neutral'} />
                            </div>
                            <div className="nx-meta-grid">
                                {manifest.scheduled_date ? <span>Data: {formatDateShort(manifest.scheduled_date)}</span> : null}
                                {vehicleLabel ? <span>Veículo: {vehicleLabel}</span> : null}
                                {formatDistance(manifest.total_distance_m) ? <span>Distância: {formatDistance(manifest.total_distance_m)}</span> : null}
                                {formatDuration(manifest.total_duration_s) ? <span>Tempo estimado: {formatDuration(manifest.total_duration_s)}</span> : null}
                            </div>
                            {total > 0 ? (
                                <div className="nx-progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={completed} aria-label={`${completed} de ${total} paradas atribuídas a você concluídas`}>
                                    <div className="nx-progress-head">
                                        <span>
                                            {completed} de {total} paradas atribuídas a você
                                        </span>
                                        <span>{Math.round((completed / total) * 100)}%</span>
                                    </div>
                                    <div className="nx-progress-track">
                                        <div className="nx-progress-fill" style={{ width: `${Math.min(100, Math.round((completed / total) * 100))}%` }} />
                                    </div>
                                </div>
                            ) : null}
                            <div className="nx-button-row">
                                <Button onClick={onOpenRoute} testId="today-open-route">
                                    Abrir rota
                                </Button>
                                <Button variant="secondary" onClick={onOpenOrders} testId="today-open-orders">
                                    Minhas entregas
                                </Button>
                            </div>
                        </Card>

                        {hasRouteOrPoints ? (
                            <MapView
                                testId="today-map"
                                ariaLabel="Mapa da carga ativa"
                                height={200}
                                markers={markers}
                                route={route?.coordinates ?? []}
                            />
                        ) : null}

                        {manifestLoading && !stops.length ? <Spinner label="Carregando paradas..." /> : null}

                        {nextStop ? (
                            <Card className="nx-stack" testId="today-next-stop">
                                <p className="nx-eyebrow">Próxima parada</p>
                                <div className="nx-row-start">
                                    <span className="nx-seq">{nextStop.sequence}</span>
                                    <div className="nx-grow">
                                        <h2 className="nx-card-title">{nextStop.place?.name || 'Parada'}</h2>
                                        <p className="nx-body">{nextStop.place?.address || 'Endereço não informado'}</p>
                                        {nextStop.orders?.length ? (
                                            <p className="nx-muted">
                                                {nextStop.orders.length} pedido{nextStop.orders.length > 1 ? 's' : ''} nesta parada
                                            </p>
                                        ) : null}
                                    </div>
                                </div>
                                <div className="nx-button-row">
                                    <Button onClick={() => onOpenStop(manifest.id, nextStop.id)} testId="today-open-stop">
                                        Abrir parada
                                    </Button>
                                    {(() => {
                                        const orderId = nextStop.orders?.[0]?.order_id || nextStop.orders?.[0]?.id || nextStop.order?.order_id || nextStop.order?.id;
                                        return orderId ? (
                                            <Button variant="secondary" onClick={() => onOpenOrder(orderId)} testId="today-open-next-order">
                                                Ver pedido
                                            </Button>
                                        ) : null;
                                    })()}
                                </div>
                            </Card>
                        ) : stops.length ? (
                            <Card testId="today-all-done">
                                <p className="nx-body nx-strong">Todas as paradas atribuídas a você foram concluídas.</p>
                            </Card>
                        ) : manifestDetailLoaded ? (
                            <Card testId="today-no-scoped-stops">
                                <p className="nx-body">Nenhuma parada atribuída a você nesta carga. Esta carga pode ter outros motoristas; aqui aparecem só as suas paradas e pedidos.</p>
                            </Card>
                        ) : null}
                    </>
                ) : null}

                <Card className="nx-stack" testId="today-sync-card">
                    <div className="nx-row-between">
                        <div>
                            <p className="nx-eyebrow">Sincronização</p>
                            <p className="nx-body" data-testid="today-sync-summary">
                                {queue.pendingCount || queue.failedCount
                                    ? `${queue.pendingCount} pendente(s) · ${queue.failedCount} com falha`
                                    : 'Tudo enviado'}
                            </p>
                        </div>
                        <StatusPill
                            label={queue.failedCount ? 'Com falha' : queue.pendingCount ? 'Na fila' : 'Em dia'}
                            tone={queue.failedCount ? 'danger' : queue.pendingCount ? 'warning' : 'success'}
                        />
                    </div>
                    {features.offlineQueue ? (
                        <Button variant="secondary" fullWidth onClick={onOpenSync} testId="today-open-sync">
                            Ver fila de envio
                        </Button>
                    ) : null}
                </Card>

                <Card className="nx-stack" testId="today-orders-summary">
                    <p className="nx-eyebrow">Minhas entregas</p>
                    <p className="nx-body">
                        {pendingOrders.length
                            ? `${pendingOrders.length} entrega(s) em aberto de ${orders.length} no total.`
                            : orders.length
                              ? `${orders.length} entrega(s) concluída(s).`
                              : 'As entregas aparecem aqui quando a carga for publicada.'}
                    </p>
                    <Button variant="secondary" fullWidth onClick={onOpenOrders} testId="today-pending-orders">
                        Ver minhas entregas
                    </Button>
                </Card>
            </div>
        </div>
    );
}


export default TodayScreen;
