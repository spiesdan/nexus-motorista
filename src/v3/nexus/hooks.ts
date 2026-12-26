import { useCallback, useEffect, useRef, useState } from 'react';
import { useNexus } from './session';
import { nexusApi } from './api';
import type { ManifestSummary } from './api';
import { buildTrackBody, shouldSendTrack, shouldTrack, type LatLng } from './geo';

export interface AsyncState<T> {
    data: T | null;
    error: unknown;
    loading: boolean;
    refreshing: boolean;
    refresh: () => void;
    setData: React.Dispatch<React.SetStateAction<T | null>>;
}

export function useAsyncData<T>(load: () => Promise<T>, deps: React.DependencyList, enabled = true): AsyncState<T> {
    const { refreshSignal } = useNexus();
    const [data, setData] = useState<T | null>(null);
    const [error, setError] = useState<unknown>(null);
    const [loading, setLoading] = useState(enabled);
    const [refreshing, setRefreshing] = useState(false);
    const [tick, setTick] = useState(0);
    const dataRef = useRef<T | null>(null);
    dataRef.current = data;
    const loadRef = useRef(load);
    loadRef.current = load;

    useEffect(() => {
        let cancelled = false;
        if (!enabled) {
            setLoading(false);
            return undefined;
        }
        if (dataRef.current === null) setLoading(true);
        else setRefreshing(true);
        setError(null);
        loadRef
            .current()
            .then((result) => {
                if (!cancelled) {
                    setData(result);
                    setError(null);
                }
            })
            .catch((err) => {
                if (!cancelled) setError(err);
            })
            .finally(() => {
                if (!cancelled) {
                    setLoading(false);
                    setRefreshing(false);
                }
            });
        return () => {
            cancelled = true;
        };
    }, [enabled, tick, refreshSignal, ...deps]);

    const refresh = useCallback(() => setTick((n) => n + 1), []);
    return { data, error, loading, refreshing, refresh, setData };
}

export type GeoPermissionState = 'unknown' | 'granted' | 'denied' | 'unsupported';

export interface LocationTrackingResult {
    position: LatLng | null;
    accuracy: number | null;
    permission: GeoPermissionState;
    active: boolean;
    requestPermission: () => Promise<GeoPermissionState>;
}

/**
 * GPS N1: watchPosition somente autenticado + manifest em rota + app visível.
 * Envia POST drivers/:id/track (payload mínimo, sem fila); para em logout/401/403/aba oculta.
 */
export function useLocationTracking(manifest: Pick<ManifestSummary, 'id' | 'status' | 'status_carga'> | null | undefined): LocationTrackingResult {
    const { adapter, driver, status } = useNexus();
    const [position, setPosition] = useState<LatLng | null>(null);
    const [accuracy, setAccuracy] = useState<number | null>(null);
    const [permission, setPermission] = useState<GeoPermissionState>('unknown');
    const [visible, setVisible] = useState(() => (typeof document === 'undefined' ? true : document.visibilityState !== 'hidden'));
    const lastSent = useRef<{ at: number; coords: LatLng } | null>(null);

    useEffect(() => {
        if (typeof document === 'undefined') return undefined;
        const onVisibility = () => setVisible(document.visibilityState !== 'hidden');
        document.addEventListener('visibilitychange', onVisibility);
        return () => document.removeEventListener('visibilitychange', onVisibility);
    }, []);

    useEffect(() => {
        if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
            setPermission(typeof navigator !== 'undefined' && 'geolocation' in navigator ? 'unknown' : 'unsupported');
            return undefined;
        }
        let alive = true;
        navigator.permissions
            .query({ name: 'geolocation' as PermissionName })
            .then((result) => {
                if (!alive) return;
                setPermission(result.state === 'granted' ? 'granted' : result.state === 'denied' ? 'denied' : 'unknown');
                const onChange = () => setPermission(result.state === 'granted' ? 'granted' : result.state === 'denied' ? 'denied' : 'unknown');
                result.addEventListener?.('change', onChange);
            })
            .catch(() => undefined);
        return () => {
            alive = false;
        };
    }, []);

    const active = shouldTrack({ authenticated: status === 'signedIn', manifest: manifest ?? null, visible });

    useEffect(() => {
        if (!active || !driver?.id || !manifest?.id) {
            if (!active) lastSent.current = null;
            return undefined;
        }
        if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
            setPermission('unsupported');
            return undefined;
        }
        lastSent.current = null;
        const watchId = navigator.geolocation.watchPosition(
            ({ coords }) => {
                const next: LatLng = { latitude: coords.latitude, longitude: coords.longitude };
                setPosition(next);
                setAccuracy(typeof coords.accuracy === 'number' ? coords.accuracy : null);
                setPermission('granted');
                const now = Date.now();
                const last = lastSent.current;
                if (!shouldSendTrack(last, { at: now, coords: next })) return;
                const body = buildTrackBody(manifest, { ...next, accuracy: coords.accuracy });
                if (!body) return;
                lastSent.current = { at: now, coords: next };
                if (!adapter.hasUserToken()) return;
                void nexusApi.track(adapter, driver.id, body).catch(() => undefined);
            },
            (err) => {
                if (err.code === err.PERMISSION_DENIED) setPermission('denied');
            },
            { enableHighAccuracy: true, maximumAge: 15_000, timeout: 20_000 }
        );
        return () => {
            navigator.geolocation.clearWatch(watchId);
        };
        // A carga selecionada e o estado de visibilidade controlam o watch.
    }, [active, adapter, driver?.id, manifest?.id]);

    const requestPermission = useCallback(async (): Promise<GeoPermissionState> => {
        if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
            setPermission('unsupported');
            return 'unsupported';
        }
        return new Promise<GeoPermissionState>((resolve) => {
            navigator.geolocation.getCurrentPosition(
                ({ coords }) => {
                    setPermission('granted');
                    setPosition({ latitude: coords.latitude, longitude: coords.longitude });
                    setAccuracy(typeof coords.accuracy === 'number' ? coords.accuracy : null);
                    resolve('granted');
                },
                (err) => {
                    const next: GeoPermissionState = err.code === err.PERMISSION_DENIED ? 'denied' : 'unknown';
                    setPermission(next);
                    resolve(next);
                },
                { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 }
            );
        });
    }, []);

    return { position, accuracy, permission, active, requestPermission };
}

/** Refresh por foco/visibilidade + polling leve de 60 s enquanto a aba está visível. */
export function useVisiblePolling(enabled: boolean, intervalMs = 60_000): void {
    const { bumpRefresh } = useNexus();
    useEffect(() => {
        if (!enabled || typeof window === 'undefined') return undefined;
        const bumpIfVisible = () => {
            if (typeof document === 'undefined' || document.visibilityState === 'visible') bumpRefresh();
        };
        const timer = window.setInterval(bumpIfVisible, intervalMs);
        window.addEventListener('focus', bumpIfVisible);
        document.addEventListener('visibilitychange', bumpIfVisible);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener('focus', bumpIfVisible);
            document.removeEventListener('visibilitychange', bumpIfVisible);
        };
    }, [enabled, intervalMs, bumpRefresh]);
}

export interface PhotoFile {
    base64: string;
    mime: 'image/jpeg' | 'image/png' | 'image/webp';
    name: string;
    size: number;
}

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

export function fileToBareBase64(file: File): Promise<PhotoFile> {
    return new Promise((resolve, reject) => {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
            reject(new Error('Escolha uma foto JPEG, PNG ou WebP.'));
            return;
        }
        if (file.size > MAX_PHOTO_BYTES) {
            reject(new Error('A foto tem mais de 10 MB. Escolha uma imagem menor.'));
            return;
        }
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Não foi possível ler a foto.'));
        reader.onload = () => {
            const result = typeof reader.result === 'string' ? reader.result : '';
            const comma = result.indexOf(',');
            const base64 = result.startsWith('data:') && comma >= 0 ? result.slice(comma + 1) : result;
            if (!base64) {
                reject(new Error('Arquivo de foto inválido.'));
                return;
            }
            resolve({ base64, mime: file.type as PhotoFile['mime'], name: file.name, size: file.size });
        };
        reader.readAsDataURL(file);
    });
}

/** Lê a foto no navegador (input file) para base64 sem data URI. */
export async function capturePhotoFromInput(input: HTMLInputElement): Promise<PhotoFile | null> {
    const file = input.files?.[0];
    if (!file) return null;
    return fileToBareBase64(file);
}
