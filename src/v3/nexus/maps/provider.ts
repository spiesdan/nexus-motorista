import type { RuntimeConfig } from '../../config/runtime';

export type MapProviderName = 'google' | 'leaflet';

export const MAP_FALLBACK_NOTICE = 'Mapa simplificado: Google Maps indisponível';

/** Escolhe Google Maps só com provider=google e chave browser presente; senão Leaflet. */
export function chooseMapProvider(config: Pick<RuntimeConfig, 'maps'>): MapProviderName {
    const provider = config.maps?.provider;
    const key = config.maps?.browser_key?.trim();
    return provider === 'google' && key ? 'google' : 'leaflet';
}
