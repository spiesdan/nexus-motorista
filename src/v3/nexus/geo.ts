/** Utilidades geográficas, rota, handoff de navegação e política de GPS (sem background). */

export interface LatLng {
    latitude: number;
    longitude: number;
}

export interface RouteGeometry {
    coordinates: LatLng[];
    distanceM?: number;
    durationS?: number;
    provider?: string;
    warnings: string[];
}

export function decodePolyline(encoded: string | null | undefined, precision = 5): LatLng[] {
    if (!encoded || typeof encoded !== 'string') return [];
    let index = 0;
    let lat = 0;
    let lng = 0;
    const factor = 10 ** precision;
    const out: LatLng[] = [];
    while (index < encoded.length) {
        let result = 0;
        let shift = 0;
        let byte = 0;
        do {
            if (index >= encoded.length) return out;
            byte = encoded.charCodeAt(index++) - 63;
            result |= (byte & 0x1f) << shift;
            shift += 5;
        } while (byte >= 0x20);
        const deltaLat = result & 1 ? ~(result >> 1) : result >> 1;
        lat += deltaLat;

        result = 0;
        shift = 0;
        do {
            if (index >= encoded.length) return out;
            byte = encoded.charCodeAt(index++) - 63;
            result |= (byte & 0x1f) << shift;
            shift += 5;
        } while (byte >= 0x20);
        const deltaLng = result & 1 ? ~(result >> 1) : result >> 1;
        lng += deltaLng;
        out.push({ latitude: lat / factor, longitude: lng / factor });
    }
    return out;
}

export function parseRouteGeometry(raw: unknown): RouteGeometry {
    const body = (raw && typeof raw === 'object' && 'data' in (raw as Record<string, unknown>) ? (raw as { data: unknown }).data : raw) as Record<string, unknown> | null | undefined;
    if (!body || typeof body !== 'object') return { coordinates: [], warnings: [] };
    let coordinates: LatLng[] = [];
    const polyline = body.polyline;
    if (typeof polyline === 'string') {
        coordinates = decodePolyline(polyline);
    } else if (polyline && typeof polyline === 'object') {
        const geo = polyline as { type?: string; coordinates?: unknown };
        if (geo.type === 'LineString' && Array.isArray(geo.coordinates)) {
            coordinates = geo.coordinates
                .filter((pair): pair is [number, number] => Array.isArray(pair) && pair.length >= 2)
                .map(([lng, lat]) => ({ latitude: Number(lat), longitude: Number(lng) }));
        }
    } else if (Array.isArray(body.coordinates)) {
        coordinates = (body.coordinates as unknown[])
            .map((point) => {
                if (Array.isArray(point) && point.length >= 2) return { latitude: Number(point[1]), longitude: Number(point[0]) };
                if (point && typeof point === 'object') {
                    const p = point as { latitude?: unknown; longitude?: unknown };
                    return { latitude: Number(p.latitude), longitude: Number(p.longitude) };
                }
                return null;
            })
            .filter((p): p is LatLng => !!p && Number.isFinite(p.latitude) && Number.isFinite(p.longitude));
    }
    const distance = Number(body.distance_m);
    const duration = Number(body.duration_s);
    return {
        coordinates,
        distanceM: Number.isFinite(distance) && distance > 0 ? distance : undefined,
        durationS: Number.isFinite(duration) && duration > 0 ? duration : undefined,
        provider: typeof body.provider === 'string' ? body.provider : undefined,
        warnings: Array.isArray(body.warnings) ? (body.warnings as unknown[]).map(String) : [],
    };
}

export function latLngOfPlace(location: unknown): LatLng | null {
    if (!location) return null;
    if (typeof location === 'string') {
        const match = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(location);
        if (match) return { latitude: Number(match[1]), longitude: Number(match[2]) };
        return null;
    }
    if (typeof location === 'object') {
        const l = location as { latitude?: unknown; longitude?: unknown; lat?: unknown; lng?: unknown; coordinates?: unknown; type?: unknown };
        if (typeof l.latitude === 'number' && typeof l.longitude === 'number') return { latitude: l.latitude, longitude: l.longitude };
        if (typeof l.lat === 'number' && typeof l.lng === 'number') return { latitude: l.lat, longitude: l.lng };
        if (Array.isArray(l.coordinates) && l.coordinates.length >= 2 && l.type === 'Point') {
            const lng = Number(l.coordinates[0]);
            const lat = Number(l.coordinates[1]);
            if (Number.isFinite(lat) && Number.isFinite(lng)) return { latitude: lat, longitude: lng };
        }
    }
    return null;
}

export function haversineMeters(a: LatLng, b: LatLng): number {
    const R = 6_371_000;
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(b.latitude - a.latitude);
    const dLng = toRad(b.longitude - a.longitude);
    const lat1 = toRad(a.latitude);
    const lat2 = toRad(b.latitude);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function formatDistance(meters: number | undefined | null): string {
    if (meters == null || !Number.isFinite(meters) || meters <= 0) return '';
    if (meters < 1000) return `${Math.round(meters)} m`;
    return `${(meters / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`;
}

export function formatDuration(seconds: number | undefined | null): string {
    if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return '';
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return `${minutes} min`;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m ? `${h} h ${m} min` : `${h} h`;
}

export function formatMinutes(minutes: number): string {
    if (!Number.isFinite(minutes) || minutes <= 0) return '';
    if (minutes < 60) return `${Math.round(minutes)} min`;
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    return m ? `${h} h ${m} min` : `${h} h`;
}

/** Handoff de navegação: só destino (sem token/PII). */
export function navigationUrl(destination: LatLng, app: 'google' | 'waze' = 'google'): string {
    const lat = destination.latitude.toFixed(6);
    const lng = destination.longitude.toFixed(6);
    if (app === 'waze') return `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`;
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
}

export interface TrackManifestLike {
    id: string;
    status?: string | null;
    status_carga?: string | null;
}

export function isManifestEmRota(manifest: TrackManifestLike | null | undefined): boolean {
    if (!manifest) return false;
    if (manifest.status_carga) return manifest.status_carga === 'em_rota';
    return manifest.status === 'in_progress';
}

export interface TrackCoords extends LatLng {
    accuracy?: number | null;
}

export interface TrackBody {
    shipment_id: string;
    latitude: number;
    longitude: number;
    precisao_m?: number;
}

/** Payload mínimo: shipment_id da carga selecionada + lat/lng + precisão. Sem heading/speed/battery. */
export function buildTrackBody(manifest: TrackManifestLike | null | undefined, coords: TrackCoords): TrackBody | null {
    if (!manifest || !isManifestEmRota(manifest)) return null;
    if (!Number.isFinite(coords.latitude) || !Number.isFinite(coords.longitude)) return null;
    if (Math.abs(coords.latitude) > 90 || Math.abs(coords.longitude) > 180) return null;
    const body: TrackBody = {
        shipment_id: manifest.id,
        latitude: Number(coords.latitude.toFixed(6)),
        longitude: Number(coords.longitude.toFixed(6)),
    };
    if (typeof coords.accuracy === 'number' && Number.isFinite(coords.accuracy) && coords.accuracy > 0) body.precisao_m = Math.round(coords.accuracy);
    return body;
}

export interface TrackingPolicyInput {
    authenticated: boolean;
    manifest: TrackManifestLike | null | undefined;
    visible: boolean;
}

export function shouldTrack(input: TrackingPolicyInput): boolean {
    return input.authenticated && input.visible && isManifestEmRota(input.manifest);
}

export const TRACK_MIN_INTERVAL_MS = 30_000;
export const TRACK_MIN_DISTANCE_M = 25;

export function shouldSendTrack(
    last: { at: number; coords: LatLng } | null,
    next: { at: number; coords: LatLng },
    minIntervalMs: number = TRACK_MIN_INTERVAL_MS,
    minDistanceM: number = TRACK_MIN_DISTANCE_M
): boolean {
    if (!last) return true;
    if (next.at - last.at >= minIntervalMs) return true;
    return haversineMeters(last.coords, next.coords) >= minDistanceM;
}
