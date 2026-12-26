import { decodePolyline, parseRouteGeometry, latLngOfPlace, haversineMeters, navigationUrl, buildTrackBody, shouldTrack, shouldSendTrack, isManifestEmRota, formatDistance, formatDuration } from '../geo';
import { N1_CAPABILITIES, whitelistServerFeatures, isN2Path, isKnownN2Request } from '../capabilities';
import { resolveBranding, brandCssVars, onColorFor } from '../branding';
import { MOTIVOS_DEVOLUCAO, motivoValido, rotuloMotivo } from '../devolucaoMotivos';

describe('rota, polyline e GPS', () => {
    it('decodifica polyline e aceita GeoJSON LineString ou null com aviso honesto', () => {
        // _p~iF~ps|U_ulLnnqC_mqNvxq`@ (Google sample)
        const points = decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
        expect(points).toHaveLength(3);
        expect(points[0].latitude).toBeCloseTo(38.5, 1);
        expect(points[0].longitude).toBeCloseTo(-120.2, 1);
        const geo = parseRouteGeometry({ polyline: { type: 'LineString', coordinates: [[-47.8, -15.7], [-47.9, -15.8]] }, distance_m: 1200, duration_s: 300, warnings: [] });
        expect(geo.coordinates).toEqual([{ latitude: -15.7, longitude: -47.8 }, { latitude: -15.8, longitude: -47.9 }]);
        expect(geo.distanceM).toBe(1200);
        expect(geo.durationS).toBe(300);
        const empty = parseRouteGeometry({ polyline: null, warnings: ['sem_rota_salva'] });
        expect(empty.coordinates).toEqual([]);
        expect(empty.warnings).toEqual(['sem_rota_salva']);
    });

    it('lê location GeoJSON Point ou latitude/longitude e formata distância/tempo', () => {
        expect(latLngOfPlace({ type: 'Point', coordinates: [-47.88, -15.79] })).toEqual({ latitude: -15.79, longitude: -47.88 });
        expect(latLngOfPlace({ latitude: -23.55, longitude: -46.63 })).toEqual({ latitude: -23.55, longitude: -46.63 });
        expect(latLngOfPlace('-15.79,-47.88')).toEqual({ latitude: -15.79, longitude: -47.88 });
        expect(latLngOfPlace(null)).toBeNull();
        expect(formatDistance(850)).toBe('850 m');
        expect(formatDistance(2300)).toContain('km');
        expect(formatDuration(3600)).toBe('1 h');
    });

    it('navigationUrl leva apenas destino (sem token/PII)', () => {
        const url = navigationUrl({ latitude: -15.7939, longitude: -47.8828 });
        expect(url).toBe('https://www.google.com/maps/dir/?api=1&destination=-15.793900,-47.882800&travelmode=driving');
        expect(url).not.toMatch(/token|ndm_|email|phone/i);
        expect(navigationUrl({ latitude: 1, longitude: 2 }, 'waze')).toBe('https://waze.com/ul?ll=1.000000,2.000000&navigate=yes');
    });

    it('payload de track é mínimo, exige carga em rota e não carrega heading/battery', () => {
        const emRota = { id: 'ship1', status: 'in_progress', status_carga: 'em_rota' };
        const body = buildTrackBody(emRota, { latitude: -15.793912345, longitude: -47.882812345, accuracy: 12.6 });
        expect(body).toEqual({ shipment_id: 'ship1', latitude: -15.793912, longitude: -47.882812, precisao_m: 13 });
        expect(Object.keys(body ?? {}).sort()).toEqual(['latitude', 'longitude', 'precisao_m', 'shipment_id']);
        expect(buildTrackBody({ id: 's', status: 'active', status_carga: 'montando' }, { latitude: -15, longitude: -47 })).toBeNull();
        expect(buildTrackBody(null, { latitude: -15, longitude: -47 })).toBeNull();
        expect(buildTrackBody(emRota, { latitude: 200, longitude: 0 })).toBeNull();
        expect(isManifestEmRota(emRota)).toBe(true);
        expect(isManifestEmRota({ id: 's', status: 'completed' })).toBe(false);
    });

    it('só rastreia autenticado, visível e com carga em rota; throttle por tempo ou distância', () => {
        const manifest = { id: 's', status_carga: 'em_rota' };
        expect(shouldTrack({ authenticated: true, manifest, visible: true })).toBe(true);
        expect(shouldTrack({ authenticated: false, manifest, visible: true })).toBe(false);
        expect(shouldTrack({ authenticated: true, manifest, visible: false })).toBe(false);
        expect(shouldTrack({ authenticated: true, manifest: { id: 's', status_carga: 'concluida' }, visible: true })).toBe(false);
        const a = { latitude: -15.7939, longitude: -47.8828 };
        const b = { latitude: -15.7940, longitude: -47.8829 };
        expect(shouldSendTrack(null, { at: 1000, coords: a })).toBe(true);
        expect(shouldSendTrack({ at: 1000, coords: a }, { at: 2000, coords: b })).toBe(false);
        expect(shouldSendTrack({ at: 1000, coords: a }, { at: 40_000, coords: a })).toBe(true);
        const far = { latitude: -15.8, longitude: -47.89 };
        expect(haversineMeters(a, far)).toBeGreaterThan(500);
        expect(shouldSendTrack({ at: 1000, coords: a }, { at: 2000, coords: far })).toBe(true);
    });
});

describe('capacidades N1 e cortes', () => {
    it('cortados/N2 são falsos por padrão e settings do servidor não reabrem N2', () => {
        expect(N1_CAPABILITIES.offers).toBe(false);
        expect(N1_CAPABILITIES.earnings).toBe(false);
        expect(N1_CAPABILITIES.newOrder).toBe(false);
        expect(N1_CAPABILITIES.cash).toBe(false);
        expect(N1_CAPABILITIES.signatureScan).toBe(false);
        expect(N1_CAPABILITIES.chat).toBe(false);
        expect(N1_CAPABILITIES.photoProof).toBe(true);
        const whitelisted = whitelistServerFeatures({ offers: true, earnings: true, photoProof: false, offlineQueue: true });
        expect(whitelisted).toEqual({ photoProof: false, offlineQueue: true });
        const merged = { ...N1_CAPABILITIES, ...whitelisted };
        expect(merged.offers).toBe(false);
        expect(merged.earnings).toBe(false);
    });

    it('reconhece rotas N2 (501) e não confunde rotas N1', () => {
        expect(isKnownN2Request('GET', 'orders?nearby=1')).toBe(true);
        expect(isKnownN2Request('POST', 'orders/abc/capture-signature')).toBe(true);
        expect(isKnownN2Request('POST', 'manifests/m1/optimize')).toBe(true);
        expect(isKnownN2Request('GET', 'orders/abc/tracker')).toBe(true);
        expect(isKnownN2Request('GET', 'earnings')).toBe(true);
        expect(isKnownN2Request('GET', 'orders')).toBe(false);
        expect(isKnownN2Request('POST', 'orders/abc/capture-photo')).toBe(false);
        expect(isKnownN2Request('PATCH', 'manifest-stops/s1')).toBe(false);
        expect(isN2Path('POST', 'orders/abc/capture-qr')).toBe(true);
        expect(isN2Path('POST', 'drivers/login')).toBe(false);
        expect(isN2Path('GET', 'orders')).toBe(false);
    });
});

describe('motivos de devolução (6 do Nexus)', () => {
    it('expõe exatamente os 6 motivos e rejeita as 7 categorias antigas', () => {
        expect(MOTIVOS_DEVOLUCAO.map((m) => m.codigo)).toEqual(['cliente_ausente', 'endereco_incorreto', 'recusado', 'estabelecimento_fechado', 'problema_no_pedido', 'outro']);
        expect(motivoValido('cliente_ausente')).toBe(true);
        expect(motivoValido('not_home')).toBe(false);
        expect(motivoValido('')).toBe(false);
        expect(rotuloMotivo('recusado')).toBe('Recusado');
    });
});

describe('branding runtime', () => {
    it('resolve marca do config e cai no neutro Nexus quando ausente/inválida', () => {
        expect(resolveBranding(null)).toEqual({ name: 'Nexus Entregas', logoUrl: null, primary: null });
        expect(resolveBranding({ branding: { name: '  Cliente  ', logo_url: 'https://cdn.example/logo.png', primary: '#0fa36b' } })).toEqual({
            name: 'Cliente',
            logoUrl: 'https://cdn.example/logo.png',
            primary: '#0FA36B',
        });
        expect(resolveBranding({ branding: { name: '', logo_url: null, primary: 'red' } }).primary).toBeNull();
    });

    it('gera variáveis CSS com contraste do texto sobre a primária', () => {
        expect(onColorFor('#0B1017')).toBe('#FFFFFF');
        expect(onColorFor('#F7F8FA')).toBe('#0B1017');
        expect(onColorFor('#0FA36B')).toBe('#0B1017');
        expect(brandCssVars({ branding: { name: 'X', primary: '#0FA36B' } })).toEqual({ '--nx-primary': '#0FA36B', '--nx-on-primary': '#0B1017' });
        expect(brandCssVars({ branding: { name: 'X', primary: null } })).toEqual({});
    });
});
