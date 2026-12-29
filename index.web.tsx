import { createRoot } from 'react-dom/client';
import './web/global.css';
import './src/v3/nexus/nexus.css';
import { loadRuntimeConfig } from './src/v3/config/runtime';
import { setRuntimeBranding } from './src/v3/branding/build-branding';
import { installFixtureFetch } from './src/v3/nexus/fixture';
import { NexusApp } from './src/v3/nexus/NexusApp';

async function boot(): Promise<void> {
    const config = await loadRuntimeConfig();
    // Fixture determinística atrás do mesmo fetch/caminho, só em desenvolvimento.
    if (config.fixture && typeof __DEV__ !== 'undefined' && __DEV__) installFixtureFetch();
    // White-label do tenant antes do primeiro render (tema/tokens do Navigator).
    setRuntimeBranding({
        schemaVersion: 1,
        name: config.branding.name,
        ...(config.branding.primary ? { colors: { primary: config.branding.primary } } : {}),
        boot: { background: '#0b1220' },
        navigation: { tabs: ['Today', 'Orders', 'Route', 'Account'], defaultTab: 'Today' },
        account: {
            hiddenLinks: [],
            privacyPolicyUrl: config.controller.privacy_url ?? '',
            termsUrl: config.controller.terms_url ?? null,
        },
        features: { earnings: false },
    });

    const rootElement = document.getElementById('root');
    if (rootElement) {
        createRoot(rootElement).render(<NexusApp config={config} />);
        // O rodapé React é a fonte única do link "Código-fonte (AGPL)"; remove o fallback estático de pré-boot após o primeiro frame.
        const removeBootOffer = () => document.getElementById('boot-source')?.remove();
        if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => requestAnimationFrame(removeBootOffer));
        } else {
            setTimeout(removeBootOffer, 0);
        }
    }
}

void boot();
