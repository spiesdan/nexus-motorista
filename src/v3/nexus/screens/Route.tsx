import React, { useCallback, useState } from 'react';
import { isQueuedAck } from '../session';
import { friendlyError } from '../errors';
import { formatDistance, formatDuration, latLngOfPlace, navigationUrl, type LatLng, type RouteGeometry } from '../geo';
import { manifestStatusLabel, type ManifestDetail, type ManifestStop } from '../api';
import { Banner, Button, Card, EmptyState, ScreenHeader, Spinner, StatusPill } from '../components/ui';
import { Icon } from '../components/Icon';
import { MapView } from '../maps/MapView';
import type { MapMarkerData } from '../maps/googleMapSurface';

export interface RouteScreenProps {
    manifests: ManifestDetail[];
    selectedManifestId?: string;
    onSelectManifest: (id: string) => void;
    manifest: ManifestDetail | null;
    route: RouteGeometry | null;
    userPosition: LatLng | null;
    manifestDetailLoaded: boolean;
    loading: boolean;
    error: unknown;
    refresh: () => void;
    onConfirmRoute: (manifestId: string, versao: number) => Promise<unknown>;
    onOpenStop: (manifestId: string, stopId: string) => void;
}

function stopLabel(status?: string | null): string {
    if (status === 'completed') return 'Concluída';
    if (status === 'arrived') return 'Você chegou';
    return 'Pendente';
}

export function RouteScreen({
    manifests,
    selectedManifestId,
    onSelectManifest,
    manifest,
    route,
    userPosition,
    manifestDetailLoaded,
    loading,
    error,
    refresh,
    onConfirmRoute,
    onOpenStop,
}: RouteScreenProps) {
    const [savingVersion, setSavingVersion] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const [failure, setFailure] = useState<string | null>(null);

    const confirm = useCallback(async () => {
        if (!manifest) return;
        setSavingVersion(true);
        setMessage(null);
        setFailure(null);
        try {
            const result = await onConfirmRoute(manifest.id, manifest.revision ?? 1);
            if (isQueuedAck(result)) setMessage('Sem conexão: confirmação de versão guardada para enviar depois.');
            else setMessage('Versão publicada confirmada.');
        } catch (err) {
            setFailure(friendlyError(err));
        } finally {
            setSavingVersion(false);
        }
    }, [manifest, onConfirmRoute]);

    const stops = manifest?.stops ?? [];
    const next = stops.find((s) => s.status === 'arrived') ?? stops.find((s) => s.status !== 'completed');
    const markers: MapMarkerData[] = [];
    for (const stop of stops) {
        const pos = latLngOfPlace(stop.place?.location);
        if (!pos) continue;
        markers.push({
            id: stop.id,
            position: pos,
            label: `${stop.sequence}. ${stop.place?.name ?? 'Parada'}`,
            shortLabel: String(stop.sequence),
            tone: stop.status === 'completed' ? 'done' : stop.id === next?.id ? 'next' : 'stop',
        });
    }
    if (userPosition) markers.push({ id: 'me', position: userPosition, label: 'Você', tone: 'me' });
    const noRoute = Boolean(route && route.coordinates.length === 0) || Boolean(route?.warnings?.includes('sem_rota_salva'));
    const isConfirmed = Boolean(manifest && manifest.rota_versao_confirmada != null && Number(manifest.rota_versao_confirmada) >= Number(manifest.revision ?? 1));

    return (
        <div data-testid="route-screen">
            <ScreenHeader
                title="Rota"
                subtitle={manifest ? `${manifest.numero || manifest.id} · ${manifestStatusLabel(manifest)}` : 'Cargas atribuídas a você'}
                action={
                    <button type="button" className="nx-icon-btn" onClick={refresh} aria-label="Atualizar rota" data-testid="route-refresh">
                        <Icon name="refresh" size={20} />
                    </button>
                }
            />
            <div className="nx-scroll nx-stack">
                {error && !manifests.length ? (
                    <Banner tone="danger" testId="route-error">
                        {friendlyError(error)} <Button variant="ghost" onClick={refresh}>Tentar novamente</Button>
                    </Banner>
                ) : null}
                {loading && !manifests.length ? <Spinner label="Carregando a rota..." /> : null}
                {manifests.length > 1 ? (
                    <div className="nx-field">
                        <label className="nx-label" htmlFor="route-manifest-picker">
                            Carga ativa
                        </label>
                        <select
                            id="route-manifest-picker"
                            className="nx-select"
                            value={selectedManifestId ?? manifests[0]?.id ?? ''}
                            onChange={(e) => onSelectManifest(e.target.value)}
                            data-testid="route-manifest-picker"
                        >
                            {manifests.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.numero || m.id} · {manifestStatusLabel(m)}
                                </option>
                            ))}
                        </select>
                    </div>
                ) : null}
                {!loading && !error && !manifests.length ? (
                    <EmptyState icon="route" title="Nenhuma rota publicada" action={<Button variant="secondary" onClick={refresh}>Atualizar</Button>}>
                        O despachante publica a rota para o seu turno. Quando ela chegar, aparece aqui.
                    </EmptyState>
                ) : null}
                {manifest ? (
                    <>
                        <Card className="nx-stack" testId="route-version-card">
                            <div className="nx-row-between">
                                <div>
                                    <p className="nx-eyebrow">Versão publicada</p>
                                    <h2 className="nx-card-title">Versão {manifest.revision ?? 1}</h2>
                                </div>
                                <StatusPill label={isConfirmed ? 'Confirmada' : 'Aguardando confirmação'} tone={isConfirmed ? 'success' : 'warning'} />
                            </div>
                            {manifest.rota_confirmada_em ? <p className="nx-muted">Confirmada em {new Date(manifest.rota_confirmada_em).toLocaleString('pt-BR')}</p> : null}
                            {!isConfirmed ? (
                                <Button variant="secondary" fullWidth onClick={() => void confirm()} loading={savingVersion} testId="route-confirm-version">
                                    Confirmar versão publicada
                                </Button>
                            ) : null}
                            {message ? <Banner tone="success" testId="route-version-message">{message}</Banner> : null}
                            {failure ? <Banner tone="danger" testId="route-version-error">{failure}</Banner> : null}
                        </Card>

                        {route && route.coordinates.length > 0 ? (
                            <Card className="nx-stack" testId="route-geometry-summary">
                                <div className="nx-row-between">
                                    <span className="nx-label">Rota salva</span>
                                    <span className="nx-muted">
                                        {[formatDistance(route.distanceM), formatDuration(route.durationS)].filter(Boolean).join(' · ')}
                                    </span>
                                </div>
                                <MapView testId="route-map" ariaLabel="Mapa da rota publicada" height={220} markers={markers} route={route.coordinates} />
                            </Card>
                        ) : (
                            <>
                                {noRoute ? (
                                    <Banner tone="info" testId="route-no-geometry">
                                        Esta carga ainda não tem uma rota salva. Use o endereço de cada parada para navegar.
                                    </Banner>
                                ) : null}
                                {markers.length ? <MapView testId="route-map" ariaLabel="Mapa das paradas" height={180} markers={markers} route={[]} /> : null}
                            </>
                        )}

                        <div className="nx-section-head">
                            <h2 className="nx-section-title">Paradas em ordem</h2>
                            <span className="nx-muted">{stops.length} parada(s)</span>
                        </div>
                        {manifestDetailLoaded && stops.length === 0 ? (
                            <EmptyState icon="pin" title="Sem paradas atribuídas a você">
                                Esta carga pode ter outros motoristas. Aqui aparecem só as suas paradas e pedidos; o despachante atribui novas paradas pelo console.
                            </EmptyState>
                        ) : stops.length === 0 ? (
                            <Spinner label="Carregando suas paradas..." />
                        ) : (
                            <ol className="nx-stop-list" data-testid="route-stops">
                                {stops.map((stop) => (
                                    <li key={stop.id}>
                                        <button type="button" className="nx-stop-card" onClick={() => onOpenStop(manifest.id, stop.id)} data-testid={`route-stop-${stop.sequence}`}>
                                            <span className={stop.status === 'completed' ? 'nx-seq nx-seq--done' : stop.id === next?.id ? 'nx-seq nx-seq--next' : 'nx-seq'}>{stop.sequence}</span>
                                            <span className="nx-grow">
                                                <span className="nx-stop-name">{stop.place?.name || 'Parada'}</span>
                                                <span className="nx-stop-address">{stop.place?.address || 'Endereço não informado'}</span>
                                                {stop.orders?.length ? <span className="nx-muted">{stop.orders.length} pedido(s)</span> : null}
                                            </span>
                                            <StatusPill label={stopLabel(stop.status)} tone={stop.status === 'completed' ? 'success' : stop.status === 'arrived' ? 'brand' : 'neutral'} />
                                        </button>
                                    </li>
                                ))}
                            </ol>
                        )}
                    </>
                ) : null}
            </div>
        </div>
    );
}

export interface StopScreenProps {
    manifest: ManifestDetail | null;
    stop: ManifestStop | null;
    route: RouteGeometry | null;
    userPosition: LatLng | null;
    onBack: () => void;
    onArrive: (stopId: string) => Promise<unknown>;
    onOpenOrder: (orderId: string) => void;
}

export function StopScreen({ manifest, stop, route, userPosition, onBack, onArrive, onOpenOrder }: StopScreenProps) {
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const [failure, setFailure] = useState<string | null>(null);

    if (!stop) {
        return (
            <div data-testid="stop-screen">
                <ScreenHeader title="Parada" onBack={onBack} />
                <div className="nx-scroll">
                    <EmptyState icon="pin" title="Parada não encontrada" action={<Button variant="secondary" onClick={onBack}>Voltar</Button>}>
                        Atualize a rota e tente novamente.
                    </EmptyState>
                </div>
            </div>
        );
    }

    const pos = latLngOfPlace(stop.place?.location);
    const arrived = stop.status === 'arrived' || stop.status === 'completed';
    const orderId = stop.orders?.[0]?.order_id || stop.orders?.[0]?.id || stop.order?.order_id || stop.order?.id;
    const markers: MapMarkerData[] = pos ? [{ id: stop.id, position: pos, label: stop.place?.name ?? 'Parada', shortLabel: String(stop.sequence), tone: 'next' }] : [];
    if (userPosition) markers.push({ id: 'me', position: userPosition, label: 'Você', tone: 'me' });

    const arrive = async () => {
        setSaving(true);
        setMessage(null);
        setFailure(null);
        try {
            const result = await onArrive(stop.id);
            if (isQueuedAck(result)) setMessage('Sem conexão: sua chegada foi guardada e será enviada quando a rede voltar.');
            else setMessage('Chegada registrada.');
        } catch (err) {
            setFailure(friendlyError(err));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div data-testid="stop-screen">
            <ScreenHeader title={`Parada ${stop.sequence}`} subtitle={manifest?.numero || manifest?.id} onBack={onBack} />
            <div className="nx-scroll nx-stack">
                <Card className="nx-stack" testId="stop-detail-card">
                    <div className="nx-row-between">
                        <div>
                            <h2 className="nx-card-title" data-testid="stop-name">
                                {stop.place?.name || 'Parada'}
                            </h2>
                            <p className="nx-body">{stop.place?.address || 'Endereço não informado'}</p>
                            {stop.place?.city || stop.place?.province ? (
                                <p className="nx-muted">{[stop.place?.city, stop.place?.province, stop.place?.postal_code].filter(Boolean).join(' · ')}</p>
                            ) : null}
                        </div>
                        <StatusPill label={stopLabel(stop.status)} tone={stop.status === 'completed' ? 'success' : arrived ? 'brand' : 'neutral'} />
                    </div>
                    {stop.place?.phone ? (
                        <a className="nx-link" href={`tel:${stop.place.phone.replace(/[^\d+]/g, '')}`} data-testid="stop-phone-link">
                            Ligar para {stop.place.phone}
                        </a>
                    ) : null}
                    {arrived ? (
                        <Banner tone="success" testId="stop-arrived-banner">
                            Chegada registrada nesta parada.
                        </Banner>
                    ) : (
                        <Button fullWidth onClick={() => void arrive()} loading={saving} disabled={saving} testId="stop-arrive">
                            Chegar ao local
                        </Button>
                    )}
                    {message ? <Banner tone={message.startsWith('Sem conexão') ? 'info' : 'success'} testId="stop-message">{message}</Banner> : null}
                    {failure ? <Banner tone="danger" testId="stop-error">{failure}</Banner> : null}
                </Card>

                {pos || route?.coordinates?.length ? (
                    <MapView testId="stop-map" ariaLabel="Mapa da parada" height={200} markers={markers} route={route?.coordinates ?? []} />
                ) : null}

                {pos ? (
                    <a className="nx-btn nx-btn--secondary nx-btn--full" href={navigationUrl(pos, 'google')} target="_blank" rel="noopener noreferrer" data-testid="stop-navigate-google">
                        <span>Navegar no Google Maps</span>
                    </a>
                ) : (
                    <Button variant="secondary" fullWidth disabled testId="stop-navigate-disabled">
                        Navegar (sem coordenadas nesta parada)
                    </Button>
                )}
                {pos ? (
                    <a className="nx-btn nx-btn--ghost nx-btn--full" href={navigationUrl(pos, 'waze')} target="_blank" rel="noopener noreferrer" data-testid="stop-navigate-waze">
                        <span>Abrir no Waze</span>
                    </a>
                ) : null}

                <Card className="nx-stack" testId="stop-orders">
                    <p className="nx-eyebrow">Pedidos nesta parada</p>
                    {orderId ? (
                        <Button fullWidth onClick={() => onOpenOrder(orderId)} testId="stop-open-order">
                            Abrir pedido {stop.orders?.[0]?.numero || stop.order?.numero || ''}
                        </Button>
                    ) : (
                        <p className="nx-body">Nenhum pedido vinculado a esta parada.</p>
                    )}
                    {stop.orders && stop.orders.length > 1
                        ? stop.orders.slice(1).map((order, i) => {
                              const id = order.order_id || order.id;
                              return id ? (
                                  <Button key={id || i} variant="secondary" fullWidth onClick={() => onOpenOrder(id)} testId={`stop-open-extra-order-${i}`}>
                                      Abrir pedido {order.numero || id}
                                  </Button>
                              ) : null;
                          })
                        : null}
                </Card>
            </div>
        </div>
    );
}

export default RouteScreen;
