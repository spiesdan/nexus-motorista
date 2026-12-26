import type { LatLng } from '../geo';

export interface MapMarkerData {
    id: string;
    position: LatLng;
    label: string;
    shortLabel?: string;
    tone?: 'stop' | 'next' | 'done' | 'me';
}

export interface MapSurfaceOptions {
    markers: MapMarkerData[];
    route?: LatLng[];
    theme?: 'light' | 'dark';
    padding?: number;
}

const DARK_STYLES = [
    { elementType: 'geometry', stylers: [{ color: '#0E141F' }] },
    { elementType: 'labels.text.fill', stylers: [{ color: '#A8B3C4' }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: '#0B1017' }] },
    { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#243044' }] },
    { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#121927' }] },
    { featureType: 'poi', stylers: [{ visibility: 'off' }] },
];

/** Monta um mapa Google sobre a interface mínima do SDK (testável com mock). */
export function mountGoogleMap(google: any, container: HTMLElement, options: MapSurfaceOptions) {
    const maps = google?.maps;
    if (!maps?.Map) throw new Error('SDK do Google Maps inválido.');
    const theme = options.theme ?? 'light';
    const first = options.markers[0]?.position ?? options.route?.[0] ?? { latitude: -15.7939, longitude: -47.8828 };
    const map = new maps.Map(container, {
        center: first,
        zoom: 13,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: false,
        clickableIcons: false,
        styles: theme === 'dark' ? DARK_STYLES : undefined,
    });

    const markers = options.markers.map((marker, index) =>
        new maps.Marker({
            map,
            position: marker.position,
            title: marker.label,
            label: marker.shortLabel ? { text: marker.shortLabel, color: '#FFFFFF', fontSize: '11px', fontWeight: '700' } : undefined,
            zIndex: marker.tone === 'next' ? 20 : marker.tone === 'me' ? 30 : 10 + index,
        })
    );

    const path = options.route ?? [];
    const polyline =
        path.length > 1
            ? new maps.Polyline({
                  map,
                  path,
                  strokeColor: '#3D7BFA',
                  strokeOpacity: 0.9,
                  strokeWeight: 4,
              })
            : null;

    const boundsPoints = [...options.markers.map((m) => m.position), ...path];
    if (boundsPoints.length > 1 && maps.LatLngBounds) {
        const bounds = new maps.LatLngBounds();
        for (const point of boundsPoints) bounds.extend(point);
        map.fitBounds(bounds, options.padding ?? 36);
    } else if (boundsPoints.length === 1) {
        map.setCenter(boundsPoints[0]);
        map.setZoom(14);
    }

    return { map, markers, polyline };
}
