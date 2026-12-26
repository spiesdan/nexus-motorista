import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { NavigatorAdapter, ApiError, isQueuedAck } from '../api/NavigatorAdapter';
import { MutationQueue, mutationQueue, type QueueSnapshot } from '../api/queue';
import { getSession, setSession, clearSession } from '../api/tokenStore';
import { clearDriverScope, readJSON, writeJSON, remove, removeKey, LOCAL_PREFIX } from '../api/storage';
import { applyBrandingToDocument, resolveBranding, type ResolvedBranding } from './branding';
import { loadRuntimeConfig, loginBlockedReason, sanitizeController, fallbackConfig, type RuntimeConfig, type LoadedRuntimeConfig } from '../config/runtime';
import { N1_CAPABILITIES, whitelistServerFeatures } from './capabilities';
import { friendlyError } from './errors';
import { nexusApi, normalizeOrganization, type NexusDriver, type NexusOrganization } from './api';
import { describeQueuedMutation } from './describeMutation';
import { shouldRefreshAfterQueueChange, wireQueueRecovery } from './networkRecovery';
import { acknowledgeNotice, clearNoticeAck, readNoticeAck, type NoticeAck } from './legal';

export type SessionStatus = 'loading' | 'signedOut' | 'signedIn' | 'offline';
export type ThemePreference = 'system' | 'light' | 'dark';

const THEME_KEY = 'nexus.motorista.theme';
const LAST_ACCOUNT_KEY = 'nexus.motorista.last-account';

interface LastAccount {
    orgId: string;
    driverId: string;
    userId: string;
}

export interface NexusContextValue {
    config: RuntimeConfig;
    configLoaded: boolean;
    configError?: string;
    configLoading: boolean;
    reloadConfig: () => Promise<void>;
    branding: ResolvedBranding;
    adapter: NavigatorAdapter;
    queue: MutationQueue;
    status: SessionStatus;
    driver?: NexusDriver;
    organization?: NexusOrganization;
    token?: string;
    signedOutReason?: string;
    signedOutIdentity?: string;
    restoreError?: string;
    retryRestore: () => void;
    signIn: (email: string, password: string, organizationId?: string) => Promise<void>;
    signOut: () => Promise<void>;
    noticeAck: NoticeAck | null;
    acknowledgeNoticeNow: () => void;
    features: typeof N1_CAPABILITIES;
    refreshSignal: number;
    bumpRefresh: () => void;
    isOnline: boolean;
    isProduction: boolean;
    theme: ThemePreference;
    setTheme: (theme: ThemePreference) => void;
}

const NexusContext = createContext<NexusContextValue | null>(null);

function scopeId(orgId?: string, driverId?: string): string | undefined {
    return driverId ? `${orgId ?? 'sem-org'}.${driverId}` : undefined;
}

function userIdOf(driver?: NexusDriver): string {
    return driver?.user_id || driver?.id || '';
}

function initialTheme(): ThemePreference {
    const saved = readJSON<ThemePreference>(THEME_KEY, 'system');
    return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system';
}

function applyTheme(theme: ThemePreference): void {
    if (typeof document === 'undefined') return;
    if (theme === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', theme);
}

export interface NexusProviderProps {
    children?: React.ReactNode;
    initialLoaded?: LoadedRuntimeConfig;
    production?: boolean;
    queue?: MutationQueue;
}

export function NexusProvider({ children, initialLoaded, production, queue = mutationQueue }: NexusProviderProps) {
    const isProduction = production ?? (typeof __DEV__ !== 'undefined' ? !__DEV__ : false);
    const [loaded, setLoaded] = useState<LoadedRuntimeConfig | null>(initialLoaded ?? null);
    const [configLoading, setConfigLoading] = useState(!initialLoaded);
    const [status, setStatus] = useState<SessionStatus>('loading');
    const [driver, setDriver] = useState<NexusDriver | undefined>();
    const [organization, setOrganization] = useState<NexusOrganization | undefined>();
    const [token, setToken] = useState<string | undefined>();
    const [signedOutReason, setSignedOutReason] = useState<string | undefined>();
    const [signedOutIdentity, setSignedOutIdentity] = useState<string | undefined>();
    const [restoreError, setRestoreError] = useState<string | undefined>();
    const [features, setFeatures] = useState<typeof N1_CAPABILITIES>(N1_CAPABILITIES);
    const [refreshSignal, setRefreshSignal] = useState(0);
    const [restoreAttempt, setRestoreAttempt] = useState(0);
    const [ackTick, setAckTick] = useState(0);
    const [theme, setThemeState] = useState<ThemePreference>(() => initialTheme());

    const config = loaded?.config ?? fallbackConfig(loaded?.apiBase ?? '');
    const apiBase = loaded?.apiBase ?? '';
    const branding = useMemo(() => resolveBranding(config), [config]);
    const adapter = useMemo(() => new NavigatorAdapter({ host: loaded?.apiBase ?? '', queue, describe: describeQueuedMutation }), [queue]);

    const unauthorizedRef = useRef<(reason?: string) => void>(() => undefined);
    const tokenRef = useRef<string | undefined>(undefined);
    const driverRef = useRef<NexusDriver | undefined>(undefined);
    const orgRef = useRef<NexusOrganization | undefined>(undefined);
    const statusRef = useRef<SessionStatus>(status);
    tokenRef.current = token;
    driverRef.current = driver;
    orgRef.current = organization;
    statusRef.current = status;

    // Host/API e token sempre sincronizados no adapter.
    useEffect(() => {
        adapter.setHost(apiBase);
    }, [adapter, apiBase]);
    useEffect(() => {
        adapter.setUserToken(token);
        adapter.ownerId = driver ? scopeId(organization?.id, driver.id) : undefined;
    }, [adapter, token, driver, organization?.id]);

    useEffect(() => {
        applyBrandingToDocument(config);
    }, [config]);

    useEffect(() => {
        applyTheme(theme);
    }, [theme]);

    const reloadConfig = useCallback(async () => {
        setConfigLoading(true);
        const result = await loadRuntimeConfig();
        setLoaded(result);
        setConfigLoading(false);
    }, []);

    useEffect(() => {
        if (initialLoaded) return undefined;
        let alive = true;
        void (async () => {
            setConfigLoading(true);
            const result = await loadRuntimeConfig();
            if (!alive) return;
            setLoaded(result);
            setConfigLoading(false);
        })();
        return () => {
            alive = false;
        };
    }, [initialLoaded]);

    const handleUnauthorized = useCallback(
        (reason?: string) => {
            if (!driverRef.current && statusRef.current === 'signedOut') return;
            clearSession();
            adapter.setUserToken(undefined);
            // 401/403 definitivo: limpa token/sessão e caches efêmeros do motorista;
            // a fila escopada fica pausada e só é drenada se o MESMO motorista reentrar.
            if (orgRef.current?.id && driverRef.current) {
                clearNoticeAck(orgRef.current.id, userIdOf(driverRef.current));
                removeKey(`${LOCAL_PREFIX}last-position.${orgRef.current.id}.${driverRef.current.id}`);
            }
            queue.pause();
            if (driverRef.current) setSignedOutIdentity(driverRef.current.nome);
            setToken(undefined);
            setDriver(undefined);
            setSignedOutReason(reason);
            setStatus('signedOut');
        },
        [adapter, queue]
    );
    unauthorizedRef.current = handleUnauthorized;
    useEffect(() => {
        adapter.setOnUnauthorized((reason?: string) => unauthorizedRef.current(reason));
    }, [adapter]);

    /** Restaura a sessão da aba (sessionStorage) e busca drivers/me. */
    useEffect(() => {
        if (!loaded) return undefined;
        let alive = true;
        const stored = getSession();
        if (!stored?.token) {
            setStatus('signedOut');
            return undefined;
        }
        if (!loaded.loaded) {
            setRestoreError(loaded.error || 'Sem conexão com o servidor.');
            setStatus('offline');
            return undefined;
        }
        setStatus('loading');
        setRestoreError(undefined);
        adapter.setHost(loaded.apiBase);
        adapter.setUserToken(stored.token);
        adapter.ownerId = scopeId(stored.orgId, stored.driverId);
        setToken(stored.token);
        queue.setOwner(stored.orgId, stored.driverId);
        void (async () => {
            try {
                const me = await nexusApi.me(adapter);
                const org = normalizeOrganization(me.organization ?? (await nexusApi.currentOrganization(adapter).catch(() => undefined)));
                const settings = await nexusApi.settings(adapter).catch(() => ({}));
                if (!alive) return;
                const resolvedOrg = org.id
                    ? org
                    : normalizeOrganization({ id: stored.orgId ?? '', nome: 'Minha empresa' });
                if (!resolvedOrg.id) resolvedOrg.id = stored.orgId ?? '';
                setDriver(me);
                setOrganization(resolvedOrg);
                setFeatures({ ...N1_CAPABILITIES, ...whitelistServerFeatures((settings as { features?: unknown }).features ?? settings) });
                writeJSON(LAST_ACCOUNT_KEY, { orgId: resolvedOrg.id, driverId: me.id, userId: userIdOf(me) } satisfies LastAccount);
                setStatus('signedIn');
                queue.resume();
                void queue.flush();
            } catch (err) {
                if (!alive) return;
                if (err instanceof ApiError && (err.status === 401 || (err.status === 403 && err.code))) {
                    clearSession();
                    adapter.setUserToken(undefined);
                    queue.pause();
                    setToken(undefined);
                    setSignedOutReason(err.code);
                    setStatus('signedOut');
                } else {
                    setRestoreError(friendlyError(err));
                    setStatus('offline');
                }
            }
        })();
        return () => {
            alive = false;
        };
    }, [restoreAttempt, loaded?.apiBase, loaded?.loaded]);

    const retryRestore = useCallback(() => setRestoreAttempt((n) => n + 1), []);

    const signIn = useCallback(
        async (email: string, password: string, organizationId?: string) => {
            if (!loaded) throw new ApiError('Configuração indisponível.', 503, true);
            const blocked = loginBlockedReason(config, isProduction);
            if (blocked) throw new ApiError(blocked, 503, false, 'controller_not_configured');
            adapter.setHost(loaded.apiBase);
            adapter.setUserToken(undefined);
            const previous = getSession();
            const lastAccount = readJSON<LastAccount | null>(LAST_ACCOUNT_KEY, null);
            const result = await nexusApi.login(adapter, email.trim(), password, organizationId);
            const org = result.organization;
            const drv = result.driver;
            const prevRef = previous
                ? { orgId: previous.orgId, driverId: previous.driverId, userId: lastAccount?.userId }
                : lastAccount
                  ? { orgId: lastAccount.orgId, driverId: lastAccount.driverId, userId: lastAccount.userId }
                  : null;
            if (prevRef && (prevRef.driverId !== drv.id || prevRef.orgId !== org.id)) {
                queue.clearScope(prevRef.orgId, prevRef.driverId);
                if (prevRef.orgId && prevRef.driverId) {
                    if (prevRef.userId) clearNoticeAck(prevRef.orgId, prevRef.userId);
                    clearDriverScope(prevRef.orgId, prevRef.driverId);
                }
            }
            adapter.setUserToken(result.token);
            adapter.ownerId = scopeId(org.id, drv.id);
            setSession({ token: result.token, orgId: org.id, driverId: drv.id, expiresAt: result.expires_at });
            writeJSON(LAST_ACCOUNT_KEY, { orgId: org.id, driverId: drv.id, userId: userIdOf(drv) } satisfies LastAccount);
            queue.setOwner(org.id, drv.id);
            queue.resume();
            setToken(result.token);
            setDriver(drv);
            setOrganization(org);
            setSignedOutReason(undefined);
            setSignedOutIdentity(undefined);
            setRestoreError(undefined);
            setStatus('signedIn');
            setAckTick((n) => n + 1);
            const settings = await nexusApi.settings(adapter).catch(() => ({}));
            setFeatures({ ...N1_CAPABILITIES, ...whitelistServerFeatures((settings as { features?: unknown }).features ?? settings) });
            void queue.flush();
        },
        [adapter, config, isProduction, loaded, queue]
    );

    const signOut = useCallback(async () => {
        const currentOrg = organization;
        const currentDriver = driver;
        if (tokenRef.current) {
            try {
                await nexusApi.logout(adapter);
            } catch {
                /* best-effort: sessão local sempre termina */
            }
        }
        queue.clear();
        queue.setOwner(undefined);
        if (currentOrg?.id && currentDriver) {
            clearNoticeAck(currentOrg.id, userIdOf(currentDriver));
            clearDriverScope(currentOrg.id, currentDriver.id);
        }
        clearSession();
        remove(LAST_ACCOUNT_KEY);
        adapter.setUserToken(undefined);
        adapter.ownerId = undefined;
        setToken(undefined);
        setDriver(undefined);
        setOrganization(undefined);
        setSignedOutReason(undefined);
        setSignedOutIdentity(currentDriver?.nome);
        setFeatures(N1_CAPABILITIES);
        setStatus('signedOut');
        setAckTick((n) => n + 1);
    }, [adapter, driver, organization, queue]);

    const noticeAck = useMemo(() => {
        void ackTick;
        if (!organization?.id || !driver) return null;
        return readNoticeAck(organization.id, userIdOf(driver));
    }, [ackTick, organization?.id, driver]);

    const acknowledgeNoticeNow = useCallback(() => {
        if (!organization?.id || !driver) return;
        acknowledgeNotice(organization.id, userIdOf(driver));
        setAckTick((n) => n + 1);
    }, [driver, organization?.id]);

    const bumpRefresh = useCallback(() => setRefreshSignal((n) => n + 1), []);

    const isOnline = useSyncExternalStore(
        useMemo(() => (fn: () => void) => adapter.onReachabilityChange(() => fn()), [adapter]),
        () => adapter.isReachable(),
        () => true
    );

    useEffect(() => {
        return wireQueueRecovery({ adapter, queue, target: typeof window !== 'undefined' ? window : undefined });
    }, [adapter, queue]);

    // A2: quando um item da fila é enviado com sucesso (manual ou automático), atualiza as consultas
    // abertas (ex.: Minhas entregas) para refletir o novo estado e limpar avisos de erro antigos.
    const queueCountRef = useRef(queue.snapshot().items.length);
    useEffect(() => {
        queueCountRef.current = queue.snapshot().items.length;
        return queue.subscribe((snap) => {
            const previous = queueCountRef.current;
            queueCountRef.current = snap.items.length;
            if (shouldRefreshAfterQueueChange(previous, snap.items.length, statusRef.current === 'signedIn' && adapter.hasUserToken())) {
                setRefreshSignal((n) => n + 1);
            }
        });
    }, [adapter, queue]);

    const setTheme = useCallback((next: ThemePreference) => {
        setThemeState(next);
        writeJSON(THEME_KEY, next);
    }, []);

    const value: NexusContextValue = {
        config,
        configLoaded: loaded?.loaded ?? false,
        configError: loaded?.error,
        configLoading,
        reloadConfig,
        branding,
        adapter,
        queue,
        status,
        driver,
        organization,
        token,
        signedOutReason,
        signedOutIdentity,
        restoreError,
        retryRestore,
        signIn,
        signOut,
        noticeAck,
        acknowledgeNoticeNow,
        features,
        refreshSignal,
        bumpRefresh,
        isOnline,
        isProduction,
        theme,
        setTheme,
    };

    return <NexusContext.Provider value={value}>{children}</NexusContext.Provider>;
}

export function useNexus(): NexusContextValue {
    const ctx = useContext(NexusContext);
    if (!ctx) throw new Error('useNexus precisa estar dentro de NexusProvider');
    return ctx;
}

export function useQueueSnapshot(): QueueSnapshot {
    const { queue } = useNexus();
    const subscribe = useMemo(() => (fn: () => void) => queue.subscribe(() => fn()), [queue]);
    const cached = useRef(queue.snapshot());
    return useSyncExternalStore(subscribe, () => {
        const next = queue.snapshot();
        if (cached.current.revision === next.revision) return cached.current;
        cached.current = next;
        return next;
    });
}

export { isQueuedAck };

/** Medicamento de teste: normaliza controller vindo cru. */
export { sanitizeController };
