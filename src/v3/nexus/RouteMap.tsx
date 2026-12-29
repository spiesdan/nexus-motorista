/**
 * Mapa esquemático da rota publicada em SVG (sem tiles externos): desenha a
 * geometria salva (`polyline` em [lng, lat]) e os pontos das paradas com
 * localização. É só leitura: a rota vem de GET manifests/:id/route, o app
 * nunca recalcula nem chama provedor externo.
 */
import React, { useMemo } from 'react';
import type { RotaManifesto, StopManifesto } from './contract';

const LARGURA = 320;
const ALTURA = 200;
const MARGEM = 18;

function projetor(pontos: Array<[number, number]>) {
    const lngs = pontos.map((p) => p[0]);
    const lats = pontos.map((p) => p[1]);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const dLng = maxLng - minLng || 0.001;
    const dLat = maxLat - minLat || 0.001;
    return (lng: number, lat: number): [number, number] => {
        const x = MARGEM + ((lng - minLng) / dLng) * (LARGURA - MARGEM * 2);
        // Latitude cresce para cima no mapa; SVG cresce para baixo.
        const y = ALTURA - MARGEM - ((lat - minLat) / dLat) * (ALTURA - MARGEM * 2);
        return [Number(x.toFixed(1)), Number(y.toFixed(1))];
    };
}

export function RouteMap({ rota, stops }: { rota: RotaManifesto | null; stops: StopManifesto[] }) {
    const { polylinePoints, paradasComPonto, temGeometria } = useMemo(() => {
        const poly = Array.isArray(rota?.polyline) ? (rota!.polyline as [number, number][]).filter((p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])) : [];
        const comPonto = stops
            .map((s) => ({ stop: s, coord: s.place.location?.coordinates }))
            .filter((item): item is { stop: StopManifesto; coord: [number, number] } => Array.isArray(item.coord) && item.coord.length >= 2 && Number.isFinite(item.coord[0]) && Number.isFinite(item.coord[1]));
        const todos: Array<[number, number]> = [...poly, ...comPonto.map((p) => p.coord)];
        const vazio: Array<{ stop: StopManifesto; x: number; y: number }> = [];
        if (todos.length === 0) return { polylinePoints: '', paradasComPonto: vazio, temGeometria: false };
        const proj = projetor(todos);
        const linha = poly.map((p) => proj(p[0], p[1])).map((p) => `${p[0]},${p[1]}`).join(' ');
        const pontos: Array<{ stop: StopManifesto; x: number; y: number }> = comPonto.map((item) => {
            const [x, y] = proj(item.coord[0], item.coord[1]);
            return { stop: item.stop, x, y };
        });
        return { polylinePoints: linha, paradasComPonto: pontos, temGeometria: true };
    }, [rota, stops]);

    if (!temGeometria) {
        return (
            <div className="nexus-mapa-vazio" role="img" aria-label="Rota sem geometria salva" data-testid="rota-sem-mapa">
                <p className="nexus-muted nexus-small">Esta carga ainda não tem geometria de rota salva. Use a lista de paradas abaixo na ordem publicada.</p>
            </div>
        );
    }

    return (
        <div className="nexus-mapa" data-testid="rota-mapa">
            <svg viewBox={`0 0 ${LARGURA} ${ALTURA}`} role="img" aria-label={`Rota publicada com ${stops.length} paradas`} preserveAspectRatio="xMidYMid meet">
                <rect x="0" y="0" width={LARGURA} height={ALTURA} rx="12" className="nexus-mapa-fundo" />
                {polylinePoints ? <polyline points={polylinePoints} className="nexus-mapa-linha" fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
                {paradasComPonto.map(({ stop, x, y }) => (
                    <g key={stop.id} className={`nexus-mapa-ponto ${stop.status === 'completed' ? 'concluida' : stop.status === 'arrived' ? 'chegou' : ''}`}>
                        <circle cx={x} cy={y} r="9" />
                        <text x={x} y={y + 3.5} textAnchor="middle">
                            {stop.sequence}
                        </text>
                    </g>
                ))}
            </svg>
            <p className="nexus-muted nexus-small">Esquema da geometria salva ({rota?.provider || 'sem provedor'}). Os números seguem a ordem publicada das paradas.</p>
        </div>
    );
}
