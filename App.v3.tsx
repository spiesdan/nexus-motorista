/**
 * The v3 tree and its adaptation of the v2 contexts, shared by the native selector
 * (App.tsx) and the web entry (App.web.tsx).
 */
import React, { useMemo } from 'react';
import { Toasts } from '@backpackapp-io/react-native-toast';

import V3App from './src/v3/App';
import { resolveBuildBffBaseUrl } from './src/v3/api/bff';
import useStorage from './src/hooks/use-storage';
import { clearResponseCache } from './src/v3/data/responseCache';

import { AuthProvider, useAuth } from './src/contexts/AuthContext';
import { ConfigProvider } from './src/contexts/ConfigContext';
import useFleetbaseV2 from './src/hooks/use-fleetbase';
import { LanguageProvider } from './src/contexts/LanguageContext';
import { LocationProvider, useLocation } from './src/contexts/LocationContext';
import { NotificationProvider, useNotification } from './src/contexts/NotificationContext';
import { navigatorConfig } from './src/utils/navigator-config';
import { openSettings, requestPermission } from './src/v3/permissions/permissions';
import { initCrashReporting, setCrashContext } from './src/v3/crash/sentry';
import { CrashBoundary } from './src/v3/crash/CrashBoundary';
import { RootCrashFallback } from './src/v3/crash/RootCrashFallback';
import { AppRestartRoot } from './src/v3/crash/AppRestart';

// Crash reporting starts as early as the v3 tree loads — and only when the build has a SENTRY_DSN.
initCrashReporting();

/**
 * OrderManagerProvider is intentionally absent from the v3 branch: it reads
 * `theme['$red-600']` (OrderManagerContext.tsx:69) from the Tailwind ramp, which
 * the Waypoint config does not carry, so mounting it under the v3 provider
 * throws. Phase 2 replaces it; the screens that need it are Phase 3 and 4b.
 */
function DriverBridge(): React.JSX.Element {
    const { driver, isOnline, toggleOnline, organizations, isAuthenticated, authToken, sessionEpoch, logout, createDriverSession } = useAuth();
    const { fleetbase } = useFleetbaseV2();
    const bffBaseUrl = React.useMemo(() => resolveBuildBffBaseUrl(), []);
    const { addNotificationListener, removeNotificationListener, deviceToken } = useNotification();
    // v2 already runs background geolocation for the whole app; v3 reads its
    // last fix rather than starting a second consumer of the same hardware.
    const { location, isTracking, hasLocationPermission, permissionStatus, refreshPermissionStatus, startTracking } = useLocation();

    /*
     * Background tracking, for Settings' "tracking is off" banner: it only has
     * to run while the driver is on duty, and then it is off when the location
     * permission is missing or the tracker has not started. Turning it on asks
     * for the permission (or opens Settings once it can no longer be asked);
     * with the permission in place the provider starts tracking by itself.
     */
    const trackingEnabled = !isAuthenticated || !isOnline || (!!hasLocationPermission && !!isTracking);
    const enableTracking = React.useCallback(async () => {
        if (permissionStatus === 'blocked') {
            await openSettings().catch(() => {});
            return;
        }
        if (!hasLocationPermission) {
            const outcome = await requestPermission('location');
            await refreshPermissionStatus?.();
            if (outcome.state === 'blocked') await openSettings().catch(() => {});
            return;
        }
        startTracking?.();
    }, [permissionStatus, hasLocationPermission, refreshPermissionStatus, startTracking]);
    const tracking = useMemo(() => ({ enabled: trackingEnabled, onEnable: enableTracking }), [trackingEnabled, enableTracking]);

    // Crash reports carry the organisation's id (never a name); cleared on sign-out.
    const crashOrganizationId = isAuthenticated ? ((driver as { getAttribute?: (k: string) => unknown })?.getAttribute?.('company') as string | undefined) : undefined;
    React.useEffect(() => setCrashContext({ organizationId: crashOrganizationId ?? null }), [crashOrganizationId]);

    const organizationName = useMemo(() => {
        const current = Array.isArray(organizations) ? organizations[0] : undefined;
        return current?.name ?? driver?.getAttribute?.('company_name') ?? 'Nexus Motorista';
    }, [organizations, driver]);

    // Password sign-in. The SDK's driver store already implements it; v2's
    // AuthContext only wires the SMS path, so call it directly and hand the
    // result to createDriverSession, which persists the token the adapter reads.
    const handleSignIn = React.useCallback(
        async (identity, password) => {
            if (!fleetbase) throw new Error('Service is not configured for this build');
            const result = await fleetbase.drivers.login(identity, password);
            await createDriverSession(result);
        },
        [fleetbase, createDriverSession]
    );

    /*
     * v2's NotificationProvider owns the native listeners; v3 subscribes.
     * Its add/remove functions are recreated on every provider render but act
     * on one stable list, so they are read through a ref — a subscribe whose
     * identity changed per render would re-register v3's listener constantly.
     */
    const notificationApi = React.useRef({ add: addNotificationListener, remove: removeNotificationListener });
    notificationApi.current = { add: addNotificationListener, remove: removeNotificationListener };
    const subscribeToPush = React.useCallback(
        (listener: (notification: { payload?: Record<string, unknown> | null }, action: 'received' | 'opened') => void) => {
            notificationApi.current.add(listener);
            return () => notificationApi.current.remove(listener);
        },
        []
    );

    /*
     * First-run steps (organisation, location, notifications) are shown once per
     * person on this phone. Keyed on the user, not the driver: switching
     * organisation makes a new driver and must not start them over.
     */
    const personId = ((driver as { getAttribute?: (k: string) => unknown })?.getAttribute?.('user') as string | undefined) ?? driver?.id;
    const [onboarded, setOnboarded] = useStorage<Record<string, boolean>>('V3_ONBOARDED', {});
    const onboardingComplete = !personId || !!onboarded?.[personId];
    const completeOnboarding = React.useCallback(() => {
        if (personId) setOnboarded({ ...(onboarded ?? {}), [personId]: true });
    }, [personId, onboarded, setOnboarded]);

    // Organisation switches, read once: the config module is not reactive.
    const features = useMemo(() => ({ earnings: Boolean(navigatorConfig('features.earnings', false)) }), []);

    return (
        <V3App
            onSignIn={handleSignIn}
            features={features}
            // BFF Nexus definido no build (HTTPS) ou ausente: sem host externo/default.
            host={bffBaseUrl ?? undefined}
            socketSession={sessionEpoch}
            subscribeToPush={subscribeToPush}
            deviceToken={deviceToken as string | null | undefined}
            userToken={authToken ?? undefined}
            onUnauthorized={logout}
            // Whose session ended, for the signed-out screen: the number (or email) they sign in with.
            driverIdentity={((driver as { getAttribute?: (k: string) => unknown })?.getAttribute?.('phone') as string | undefined) || ((driver as { getAttribute?: (k: string) => unknown })?.getAttribute?.('email') as string | undefined)}
            onSignOut={logout}
            onboardingComplete={onboardingComplete}
            onOnboardingComplete={completeOnboarding}
            // P5: OTP/SMS fora por decisão; login apenas por e-mail e senha.
            authMethods={[]}
            organizationId={(driver as { getAttribute?: (k: string) => unknown })?.getAttribute?.('company') as string | undefined}
            onOrganizationSwitched={createDriverSession}
            organizationName={organizationName}
            subtitle={driver?.getAttribute?.('name')}
            isAuthenticated={!!isAuthenticated}
            driverId={driver?.id}
            // `Resource` defines a getter for `id` only — every other attribute
            // lives in `attributes` and needs getAttribute(). `driver.user` is
            // silently undefined, which read as "I am in no conversation".
            driverUserId={(driver as { getAttribute?: (k: string) => unknown })?.getAttribute?.('user') as string | undefined}
            location={location}
            tracking={tracking}
            isOnline={!!isOnline}
            onToggleOnline={(next) => toggleOnline(next)}
            // Breaks are offered when the organisation lets drivers take them (its Navigator settings).
            // The Inbox badge is v3's own now (chat-channels unread counts,
            // kept live by the chat channels' events) rather than v2's
            // ChatContext, which counted from a different source.
        >
            <Toasts extraInsets={{ bottom: 80 }} />
        </V3App>
    );
}

/*
 * Only the v2 providers v3 still reads from. ChatProvider (it fetched the chat
 * channels v3 fetches for itself), TempStoreProvider and v2's
 * SocketClusterProvider (v3 runs its own SocketProvider) are not mounted.
 * `askOnLaunch={false}`: the notification prompt belongs to v3's onboarding.
 */
function AppV3(): React.JSX.Element {
    // The outer catch: a crash in the v2 providers or above Tamagui gets a plain
    // React Native screen whose one button remounts the whole tree.
    return (
        <AppRestartRoot>
            <CrashBoundary name="root" fallback={RootCrashFallback}>
                <ConfigProvider>
                    <NotificationProvider askOnLaunch={false}>
                        <LanguageProvider>
                            <AuthProvider>
                                <LocationProvider>
                                    <DriverBridge />
                                </LocationProvider>
                            </AuthProvider>
                        </LanguageProvider>
                    </NotificationProvider>
                </ConfigProvider>
            </CrashBoundary>
        </AppRestartRoot>
    );
}

export default AppV3;
