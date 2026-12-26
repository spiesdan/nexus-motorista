import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNexus, useQueueSnapshot } from './session';
import { nexusApi, normalizeManifest, type ManifestDetail } from './api';
import { isManifestEmRota, latLngOfPlace, parseRouteGeometry, type LatLng, type RouteGeometry } from './geo';
import { useAsyncData, useLocationTracking, useVisiblePolling } from './hooks';
import { BrandMark } from './components/ui';
import { Icon, type IconName } from './components/Icon';
import { TodayScreen } from './screens/Today';
import { RouteScreen, StopScreen } from './screens/Route';
import { OrdersScreen, OrderDetailScreen } from './screens/Orders';
import { AccountScreen, AboutScreen, HelpScreen, PermissionsScreen, SettingsScreen, SyncQueueScreen } from './screens/Account';

type TabId = 'today' | 'route' | 'orders' | 'account';
type View =
    | { kind: 'tabs'; tab: TabId }
    | { kind: 'stop'; manifestId: string; stopId: string }
    | { kind: 'order'; orderId: string }
    | { kind: 'sync' }
    | { kind: 'permissions' }
    | { kind: 'settings' }
    | { kind: 'help' }
    | { kind: 'about' };

const TABS: Array<{ id: TabId; label: string; icon: IconName }> = [
    { id: 'today', label: 'Hoje', icon: 'home' },
    { id: 'route', label: 'Rota', icon: 'route' },
    { id: 'orders', label: 'Entregas', icon: 'orders' },
    { id: 'account', label: 'Conta', icon: 'account' },
];

export function Shell() {
    const nx = useNexus();
    const { driver, organization, adapter, bumpRefresh, refreshSignal, isOnline, branding } = nx;
    const queue = useQueueSnapshot();
    const driverId = driver?.id ?? '';

    const [stack, setStack] = useState<View[]>([{ kind: 'tabs', tab: 'today' }]);
    const current = stack[stack.length - 1];
    const [selectedManifestId, setSelectedManifestId] = useState<string | undefined>();

    const manifestsQuery = useAsyncData(() => nexusApi.manifests(adapter, driverId, { limite: 30 }), [adapter, driverId, refreshSignal], Boolean(driverId));
    const manifests = manifestsQuery.data?.data ?? [];

    const selectedSummary = useMemo(() => {
        return manifests.find((m) => m.id === selectedManifestId) ?? manifests.find((m) => isManifestEmRota(m)) ?? manifests[0] ?? null;
    }, [manifests, selectedManifestId]);

    useEffect(() => {
        if (selectedSummary && selectedSummary.id !== selectedManifestId) setSelectedManifestId(selectedSummary.id);
    }, [selectedSummary, selectedManifestId]);

    const detailQuery = useAsyncData(() => nexusApi.manifest(adapter, selectedSummary?.id ?? ''), [adapter, selectedSummary?.id, refreshSignal], Boolean(selectedSummary?.id));
    const manifestDetailLoaded = Boolean(detailQuery.data?.id && detailQuery.data.id === selectedSummary?.id);
    const manifest: ManifestDetail | null = manifestDetailLoaded ? (detailQuery.data as ManifestDetail) : selectedSummary ? normalizeManifest({ ...selectedSummary, stops: [] }) : null;

    const routeQuery = useAsyncData(() => nexusApi.route(adapter, selectedSummary?.id ?? ''), [adapter, selectedSummary?.id], Boolean(selectedSummary?.id));
    const route: RouteGeometry | null = routeQuery.data ? parseRouteGeometry(routeQuery.data) : null;

    const ordersQuery = useAsyncData(() => nexusApi.orders(adapter, { limite: 100 }), [adapter, driverId, refreshSignal], Boolean(driverId));
    const orders = ordersQuery.data?.data ?? [];

    const location = useLocationTracking(selectedSummary);
    useVisiblePolling(true);

    const push = useCallback((view: View) => setStack((prev) => [...prev, view]), []);
    const selectTab = useCallback((tab: TabId) => setStack([{ kind: 'tabs', tab }]), []);
    const goBack = useCallback(() => setStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : [{ kind: 'tabs', tab: 'today' }])), []);

    const confirmRoute = useCallback(
        async (manifestId: string, versao: number) => {
            const result = await nexusApi.confirmRoute(adapter, manifestId, versao);
            bumpRefresh();
            return result;
        },
        [adapter, bumpRefresh]
    );

    const arriveStop = useCallback(
        async (stopId: string) => {
            const coords = location.position ? { latitude: location.position.latitude, longitude: location.position.longitude } : undefined;
            const result = await nexusApi.arriveStop(adapter, stopId, coords);
            bumpRefresh();
            return result;
        },
        [adapter, bumpRefresh, location.position]
    );

    const destinationForOrder = useCallback(
        (orderId: string): LatLng | null => {
            for (const stop of manifest?.stops ?? []) {
                const matches = stop.orders?.some((o) => (o.order_id || o.id) === orderId) || stop.order?.order_id === orderId || stop.order?.id === orderId;
                if (matches) {
                    const pos = latLngOfPlace(stop.place?.location);
                    if (pos) return pos;
                }
            }
            return null;
        },
        [manifest]
    );

    const refresh = useCallback(() => {
        manifestsQuery.refresh();
        detailQuery.refresh();
        routeQuery.refresh();
        ordersQuery.refresh();
        bumpRefresh();
    }, [bumpRefresh, detailQuery, manifestsQuery, ordersQuery, routeQuery]);

    const tab: TabId | null = current.kind === 'tabs' ? current.tab : null;
    const pendingOrders = orders.filter((o) => !['entregue', 'devolvido', 'completed', 'returned'].includes(String(o.status ?? ''))).length;
    const manifestsError = manifestsQuery.error ?? detailQuery.error;

    let content: React.ReactNode;
    if (current.kind === 'tabs' && current.tab === 'today') {
        content = (
            <TodayScreen
                manifests={manifests}
                selectedManifestId={selectedSummary?.id}
                onSelectManifest={setSelectedManifestId}
                manifest={manifest}
                manifestDetailLoaded={manifestDetailLoaded}
                manifestLoading={detailQuery.loading || detailQuery.refreshing}
                route={route}
                userPosition={location.position}
                orders={orders}
                loading={manifestsQuery.loading}
                error={manifestsError}
                refresh={refresh}
                onOpenRoute={() => selectTab('route')}
                onOpenOrders={() => selectTab('orders')}
                onOpenStop={(manifestId, stopId) => push({ kind: 'stop', manifestId, stopId })}
                onOpenOrder={(orderId) => push({ kind: 'order', orderId })}
                onOpenSync={() => push({ kind: 'sync' })}
            />
        );
    } else if (current.kind === 'tabs' && current.tab === 'route') {
        content = (
            <RouteScreen
                manifests={manifests}
                selectedManifestId={selectedSummary?.id}
                onSelectManifest={setSelectedManifestId}
                manifest={manifest}
                route={route}
                userPosition={location.position}
                manifestDetailLoaded={manifestDetailLoaded}
                loading={manifestsQuery.loading}
                error={manifestsError}
                refresh={refresh}
                onConfirmRoute={confirmRoute}
                onOpenStop={(manifestId, stopId) => push({ kind: 'stop', manifestId, stopId })}
            />
        );
    } else if (current.kind === 'tabs' && current.tab === 'orders') {
        content = (
            <OrdersScreen
                orders={orders}
                loading={ordersQuery.loading}
                error={ordersQuery.error}
                refresh={refresh}
                onOpenOrder={(orderId) => push({ kind: 'order', orderId })}
                hasMore={ordersQuery.data?.temMais}
            />
        );
    } else if (current.kind === 'tabs' && current.tab === 'account') {
        content = (
            <AccountScreen
                onOpenSync={() => push({ kind: 'sync' })}
                onOpenPermissions={() => push({ kind: 'permissions' })}
                onOpenSettings={() => push({ kind: 'settings' })}
                onOpenHelp={() => push({ kind: 'help' })}
                onOpenAbout={() => push({ kind: 'about' })}
            />
        );
    } else if (current.kind === 'stop') {
        const stop = manifest?.id === current.manifestId ? manifest.stops.find((s) => s.id === current.stopId) ?? null : null;
        content = (
            <StopScreen
                manifest={manifest?.id === current.manifestId ? manifest : null}
                stop={stop}
                route={route}
                userPosition={location.position}
                onBack={goBack}
                onArrive={arriveStop}
                onOpenOrder={(orderId) => push({ kind: 'order', orderId })}
            />
        );
    } else if (current.kind === 'order') {
        content = <OrderDetailScreen orderId={current.orderId} destination={destinationForOrder(current.orderId)} onBack={goBack} />;
    } else if (current.kind === 'sync') {
        content = <SyncQueueScreen onBack={goBack} />;
    } else if (current.kind === 'permissions') {
        content = <PermissionsScreen onBack={goBack} location={location} />;
    } else if (current.kind === 'settings') {
        content = <SettingsScreen onBack={goBack} />;
    } else if (current.kind === 'help') {
        content = <HelpScreen onBack={goBack} />;
    } else {
        content = <AboutScreen onBack={goBack} />;
    }

    const waiting = queue.pendingCount + queue.failedCount;

    return (
        <div className="nx-app" data-testid="app-shell">
            <header className="nx-topbar">
                <div className="nx-topbar-brand">
                    <BrandMark size={26} />
                    <div className="nx-topbar-text">
                        <span className="nx-topbar-name" data-testid="shell-brand">
                            {branding.name}
                        </span>
                        {organization?.nome ? <span className="nx-topbar-org">{organization.nome}</span> : null}
                    </div>
                </div>
                <div className="nx-topbar-status">
                    {!isOnline ? (
                        <span className="nx-pill nx-pill--warning" role="status" data-testid="offline-pill">
                            Sem rede
                        </span>
                    ) : waiting ? (
                        <button type="button" className="nx-pill nx-pill--warning" onClick={() => push({ kind: 'sync' })} data-testid="queue-pill">
                            Fila: {waiting}
                        </button>
                    ) : (
                        <span className="nx-pill nx-pill--success" data-testid="online-pill">
                            Online
                        </span>
                    )}
                </div>
            </header>
            {!isOnline ? (
                <p className="nx-status-strip" role="status" data-testid="offline-strip">
                    Sem conexão com o servidor. Chegadas, entregas e devoluções podem ficar na fila; a foto exige internet.
                </p>
            ) : null}
            {queue.failedCount > 0 ? (
                <p className="nx-status-strip nx-status-strip--danger" role="status" data-testid="sync-failed-strip">
                    {queue.failedCount} item(ns) não enviado(s). <button type="button" className="nx-link-as-btn" onClick={() => push({ kind: 'sync' })}>Ver fila</button>
                </p>
            ) : null}
            <main className="nx-main">{content}</main>
            {current.kind === 'tabs' ? (
                <nav className="nx-tabbar" aria-label="Navegação principal" data-testid="tabbar">
                    {TABS.map((item) => {
                        const active = tab === item.id;
                        const badgeCount = item.id === 'orders' ? pendingOrders : item.id === 'today' ? waiting : 0;
                        return (
                            <button
                                key={item.id}
                                type="button"
                                className={active ? 'nx-tab nx-tab--active' : 'nx-tab'}
                                onClick={() => selectTab(item.id)}
                                aria-current={active ? 'page' : undefined}
                                data-testid={`tab-${item.id}`}
                            >
                                <span className="nx-tab-icon">
                                    <Icon name={item.icon} size={22} />
                                    {badgeCount > 0 ? <span className="nx-tab-badge" aria-hidden="true">{badgeCount > 99 ? '99+' : badgeCount}</span> : null}
                                </span>
                                <span>{item.label}</span>
                            </button>
                        );
                    })}
                </nav>
            ) : null}
        </div>
    );
}

export default Shell;
