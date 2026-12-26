import { chooseMapProvider, MAP_FALLBACK_NOTICE } from '../maps/provider';
import { mountGoogleMap, type MapMarkerData } from '../maps/googleMapSurface';

describe('seleção de mapa e fallback', () => {
    it('escolhe Google só com provider=google e chave browser; senão Leaflet', () => {
        expect(chooseMapProvider({ maps: { provider: 'google', browser_key: 'key123', fallback_tiles: { light: null, dark: null } } })).toBe('google');
        expect(chooseMapProvider({ maps: { provider: 'google', fallback_tiles: { light: null, dark: null } } })).toBe('leaflet');
        expect(chooseMapProvider({ maps: { provider: 'google', browser_key: '   ', fallback_tiles: { light: null, dark: null } } })).toBe('leaflet');
        expect(chooseMapProvider({ maps: { provider: 'fallback', browser_key: 'key123', fallback_tiles: { light: null, dark: null } } })).toBe('leaflet');
    });

    it('texto da faixa de degradação é o aprovado', () => {
        expect(MAP_FALLBACK_NOTICE).toBe('Mapa simplificado: Google Maps indisponível');
    });

    it('monta Google Maps com marcadores, polyline, fitBounds e sem unsafe-eval', () => {
        const created: Array<{ type: string; opts: any }> = [];
        class FakeMap {
            opts: any;
            fitBounds = jest.fn();
            setCenter = jest.fn();
            setZoom = jest.fn();
            constructor(_container: HTMLElement, opts: any) {
                this.opts = opts;
                created.push({ type: 'map', opts });
            }
        }
        class FakeMarker {
            constructor(opts: any) {
                created.push({ type: 'marker', opts });
            }
        }
        class FakePolyline {
            constructor(opts: any) {
                created.push({ type: 'polyline', opts });
            }
        }
        class FakeBounds {
            points: any[] = [];
            extend(p: any) {
                this.points.push(p);
            }
        }
        const markers: MapMarkerData[] = [
            { id: 's1', position: { latitude: -15.79, longitude: -47.88 }, label: '1. Cliente', shortLabel: '1', tone: 'next' },
            { id: 's2', position: { latitude: -15.8, longitude: -47.9 }, label: '2. Cliente', shortLabel: '2', tone: 'stop' },
        ];
        const container = {} as HTMLElement;
        const result = mountGoogleMap(
            { maps: { Map: FakeMap, Marker: FakeMarker, Polyline: FakePolyline, LatLngBounds: FakeBounds } },
            container,
            { markers, route: [{ latitude: -15.78, longitude: -47.87 }, { latitude: -15.8, longitude: -47.9 }], theme: 'dark' }
        );
        expect(result.markers).toHaveLength(2);
        expect(result.polyline).not.toBeNull();
        expect((result.map as unknown as FakeMap).fitBounds).toHaveBeenCalledTimes(1);
        expect(created.filter((c) => c.type === 'marker')).toHaveLength(2);
        expect(created.find((c) => c.type === 'polyline')?.opts.path).toHaveLength(2);
        expect(JSON.stringify(created)).not.toMatch(/eval\(/);
    });

    it('sem SDK válido lança erro para o componente cair no fallback', () => {
        expect(() => mountGoogleMap({}, {} as HTMLElement, { markers: [] })).toThrow();
    });
});
