import fixture from './fixtures/manifest-multi-motorista.json';
import { manifestProgressCounts, normalizeManifest } from '../api';

describe('S-1 — escopo por motorista dentro da carga multi-motorista', () => {
    it('não presume que a carga inteira é do motorista: progresso vem só das paradas devolvidas a ele', () => {
        const manifest = normalizeManifest(fixture);
        // O resumo da carga traz números da carga inteira (5 paradas, 3 concluídas); o app deve ignorar
        // esses totais quando o detalhe já chegou e usar apenas as 2 paradas atribuídas ao motorista.
        expect(manifest.stops).toHaveLength(2);
        expect(manifest.stops.flatMap((s) => s.orders ?? []).map((o) => o.order_id)).toEqual(['order-ana-1', 'order-ana-2']);
        const progress = manifestProgressCounts(manifest, true);
        expect(progress).toEqual({ total: 2, completed: 1, pending: 1, scoped: true });
        expect(progress.total).not.toBe(manifest.stops_count);
    });

    it('detalhe carregado sem paradas do motorista mostra 0/0, nunca os totais da carga inteira', () => {
        const manifest = normalizeManifest({ ...fixture, stops: [] });
        expect(manifestProgressCounts(manifest, true)).toEqual({ total: 0, completed: 0, pending: 0, scoped: true });
    });

    it('só usa contadores do resumo como fallback enquanto o detalhe não chegou', () => {
        const summary = normalizeManifest({ ...fixture, stops: [] });
        expect(manifestProgressCounts(summary, false)).toEqual({ total: 5, completed: 3, pending: 2, scoped: false });
    });
});
