/** Carrega o Google Maps JavaScript API por script externo (sem inline script/unsafe-eval nosso). */
let pending: { key: string; promise: Promise<any> } | null = null;
let callbackCounter = 0;

export interface LoadGoogleOptions {
    timeoutMs?: number;
}

export function loadGoogleMapsScript(apiKey: string, options: LoadGoogleOptions = {}): Promise<any> {
    const key = apiKey.trim();
    if (!key) return Promise.reject(new Error('Chave pública do Google Maps ausente.'));
    if (pending && pending.key === key) return pending.promise;
    if (typeof window === 'undefined' || typeof document === 'undefined') {
        return Promise.reject(new Error('Google Maps exige navegador.'));
    }
    const existing = (window as any).google;
    if (existing?.maps?.Map) return Promise.resolve(existing);

    const promise = new Promise<any>((resolve, reject) => {
        const timeoutMs = options.timeoutMs ?? 8_000;
        const callbackName = `__nexusMapReady_${++callbackCounter}`;
        const win = window as any;
        let settled = false;
        const cleanup = () => {
            clearTimeout(timer);
            try {
                delete win[callbackName];
            } catch {
                win[callbackName] = undefined;
            }
        };
        const fail = (err: Error) => {
            if (settled) return;
            settled = true;
            cleanup();
            pending = null;
            script.remove();
            reject(err);
        };
        const succeed = () => {
            if (settled) return;
            if (!win.google?.maps?.Map) {
                fail(new Error('SDK do Google Maps não carregou.'));
                return;
            }
            settled = true;
            cleanup();
            resolve(win.google);
        };
        const timer = setTimeout(() => fail(new Error('Tempo esgotado ao carregar o Google Maps.')), timeoutMs);
        win[callbackName] = succeed;

        const script = document.createElement('script');
        script.async = true;
        script.defer = true;
        script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&loading=async&callback=${callbackName}`;
        script.onerror = () => fail(new Error('Falha ao carregar o Google Maps.'));
        script.setAttribute('data-nexus-google-maps', 'true');
        document.head.appendChild(script);
    });
    pending = { key, promise };
    return promise;
}

/** Teste: esquece o carregamento pendente. */
export function __resetGoogleMapsLoader(): void {
    pending = null;
    callbackCounter = 0;
}
