import React, { useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import { useNexus } from '../session';
import { chooseMapProvider, MAP_FALLBACK_NOTICE, type MapProviderName } from './provider';
import { loadGoogleMapsScript } from './googleMaps';
import { mountGoogleMap, type MapMarkerData } from './googleMapSurface';
import type { LatLng } from '../geo';

export interface MapViewProps {
    markers: MapMarkerData[];
    route?: LatLng[];
    height?: number;
    testId?: string;
    ariaLabel?: string;
    theme?: 'light' | 'dark';
}

function systemDark(): boolean {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)').matches : false;
}

function attributionFor(url: string): string {
    if (/openfreemap/i.test(url)) return '&copy; <a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> &middot; &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';
    if (/openstreetmap/i.test(url)) return '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';
    return '';
}

const TONE_COLORS: Record<string, string> = { next: '#3D7BFA', done: '#2FBF71', me: '#0B1017', stop: '#F59E0B' };

export function MapView({ markers, route = [], height = 220, testId = 'map-view', ariaLabel = 'Mapa da rota', theme }: MapViewProps) {
    const { config, theme: themePref } = useNexus();
    const [effective, setEffective] = useState<MapProviderName>(() => chooseMapProvider(config));
    const [googleFailed, setGoogleFailed] = useState(false);
    const [tileNote, setTileNote] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const dark = theme ? theme === 'dark' : themePref === 'dark' || (themePref === 'system' && systemDark());

    useEffect(() => {
        const next = chooseMapProvider(config);
        setEffective(next);
        setGoogleFailed(false);
    }, [config]);

    useEffect(() => {
        if (effective !== 'google') return undefined;
        const key = config.maps.browser_key;
        if (!key) {
            setEffective('leaflet');
            setGoogleFailed(true);
            return undefined;
        }
        let alive = true;
        const onAuthFailure = () => {
            if (!alive) return;
            setEffective('leaflet');
            setGoogleFailed(true);
        };
        const previousAuthFailure = typeof window !== 'undefined' ? window.gm_authFailure : undefined;
        if (typeof window !== 'undefined') window.gm_authFailure = onAuthFailure;
        loadGoogleMapsScript(key)
            .then((google) => {
                if (!alive || !containerRef.current) return;
                containerRef.current.innerHTML = '';
                mountGoogleMap(google, containerRef.current, { markers, route, theme: dark ? 'dark' : 'light' });
            })
            .catch(() => {
                if (!alive) return;
                setEffective('leaflet');
                setGoogleFailed(true);
            });
        return () => {
            alive = false;
            if (typeof window !== 'undefined') window.gm_authFailure = previousAuthFailure;
        };
    }, [effective, config.maps.browser_key, config.maps.provider, dark]);

    useEffect(() => {
        if (effective !== 'leaflet') return undefined;
        let alive = true;
        let map: any;
        let observer: ResizeObserver | null = null;
        const container = containerRef.current;
        if (!container) return undefined;
        container.innerHTML = '';
        const tiles = config.maps.fallback_tiles;
        const tileUrl = dark && tiles.dark ? tiles.dark : tiles.light;
        setTileNote(!tileUrl);
        void import('leaflet')
            .then((module) => {
                if (!alive || !containerRef.current) return;
                const L = (module as any).default ?? module;
                map = L.map(container, { zoomControl: false, attributionControl: true, keyboard: true, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false });
                map.attributionControl?.setPrefix?.(false);
                if (tileUrl) {
                    const layer = L.tileLayer(tileUrl, { maxZoom: 19, attribution: attributionFor(tileUrl), className: dark && !tiles.dark ? 'nx-map-tiles-invert' : '' });
                    layer.addTo(map);
                }
                const points: LatLng[] = [...markers.map((m) => m.position), ...route];
                const first = points[0] ?? { latitude: -15.7939, longitude: -47.8828 };
                map.setView([first.latitude, first.longitude], 13);
                for (const marker of markers) {
                    const color = TONE_COLORS[marker.tone ?? 'stop'] ?? TONE_COLORS.stop;
                    const circle = L.circleMarker([marker.position.latitude, marker.position.longitude], {
                        radius: marker.tone === 'next' || marker.tone === 'me' ? 8 : 6,
                        color: '#FFFFFF',
                        weight: 2,
                        fillColor: color,
                        fillOpacity: 1,
                    }).addTo(map);
                    circle.bindTooltip(marker.label, { direction: 'top', offset: [0, -6] });
                }
                if (route.length > 1) {
                    L.polyline(
                        route.map((p) => [p.latitude, p.longitude]),
                        { color: '#3D7BFA', weight: 4, opacity: 0.9 }
                    ).addTo(map);
                }
                if (points.length > 1) {
                    map.fitBounds(
                        points.map((p) => [p.latitude, p.longitude]),
                        { padding: [28, 28], maxZoom: 15, animate: false }
                    );
                } else {
                    map.setView([first.latitude, first.longitude], 14);
                }
                if (typeof ResizeObserver !== 'undefined') {
                    observer = new ResizeObserver(() => {
                        if (!alive) return;
                        try {
                            map?.invalidateSize?.();
                        } catch {
                            /* mapa já desmontado */
                        }
                    });
                    observer.observe(container);
                }
            })
            .catch(() => {
                if (alive) setTileNote(true);
            });
        return () => {
            alive = false;
            try {
                observer?.disconnect();
            } catch {
                /* ignore */
            }
            try {
                map?.stop?.();
                map?.remove?.();
            } catch {
                /* ignore */
            }
        };
    }, [effective, config.maps.fallback_tiles.light, config.maps.fallback_tiles.dark, dark, JSON.stringify(markers), JSON.stringify(route)]);

    const showNotice = effective === 'leaflet' || googleFailed;
    const hasTiles = Boolean(dark ? config.maps.fallback_tiles.dark || config.maps.fallback_tiles.light : config.maps.fallback_tiles.light);
    return (
        <div className="nx-map-wrap" data-testid={testId} role="group" aria-label={ariaLabel}>
            <div
                className="nx-map-canvas"
                ref={containerRef}
                style={{ height }}
                data-provider={effective}
                data-testid="map-canvas"
            />
            {effective === 'leaflet' && (!hasTiles || tileNote) ? (
                <p className="nx-map-no-tiles" data-testid="map-no-tiles">
                    Camada de ruas não configurada pelo operador.
                </p>
            ) : null}
            {showNotice ? (
                <p className="nx-status-strip nx-status-strip--notice" role="status" data-testid="map-degradation-notice">
                    {MAP_FALLBACK_NOTICE}
                </p>
            ) : null}
        </div>
    );
}

export default MapView;
