/** Mapa único de capacidades N1: cortados/N2 nunca viram tela/botão/casca vazia. */
export interface N1Capabilities {
    offers: false;
    earnings: false;
    payouts: false;
    newOrder: false;
    fuel: false;
    cash: false;
    signatureScan: false;
    multiPod: false;
    chat: false;
    inspections: false;
    shifts: false;
    breaks: false;
    reoptimise: false;
    addStop: false;
    editItem: false;
    vehicles: false;
    documents: false;
    issues: false;
    workOrders: false;
    tracker: false;
    shareTrip: false;
    notifications: false;
    push: false;
    profileEdit: false;
    changePassword: false;
    orgSwitcher: false;
    photoProof: boolean;
    offlineQueue: boolean;
    locationTracking: boolean;
    routeVersionConfirm: boolean;
}

export const N1_CAPABILITIES: N1Capabilities = {
    offers: false,
    earnings: false,
    payouts: false,
    newOrder: false,
    fuel: false,
    cash: false,
    signatureScan: false,
    multiPod: false,
    chat: false,
    inspections: false,
    shifts: false,
    breaks: false,
    reoptimise: false,
    addStop: false,
    editItem: false,
    vehicles: false,
    documents: false,
    issues: false,
    workOrders: false,
    tracker: false,
    shareTrip: false,
    notifications: false,
    push: false,
    profileEdit: false,
    changePassword: false,
    orgSwitcher: false,
    photoProof: true,
    offlineQueue: true,
    locationTracking: true,
    routeVersionConfirm: true,
};

/** Features recebidas do servidor só podem confirmar capacidades N1; nunca reabrem N2. */
export function whitelistServerFeatures(raw: unknown): Partial<Pick<N1Capabilities, 'photoProof' | 'offlineQueue' | 'locationTracking' | 'routeVersionConfirm'>> {
    const features = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const out: Partial<Pick<N1Capabilities, 'photoProof' | 'offlineQueue' | 'locationTracking' | 'routeVersionConfirm'>> = {};
    for (const key of ['photoProof', 'offlineQueue', 'locationTracking', 'routeVersionConfirm'] as const) {
        if (typeof features[key] === 'boolean') out[key] = features[key] as boolean;
    }
    return out;
}

/** Rotas N2 conhecidas respondem 501 nomeado no servidor; a UI nunca as chama. */
export function isN2Path(method: string, path: string): boolean {
    const m = method.toUpperCase();
    const clean = path.split('?')[0].replace(/^\/+/, '');
    const rules: [string, RegExp][] = [
        ['GET', /^drivers\/[^/]+\/organizations$/],
        ['POST', /^drivers\/[^/]+\/switch-organization$/],
        ['POST', /^orders\/[^/]+\/(start|decline|returned)$/],
        ['GET', /^orders$/], // GET orders?nearby/adhoc verificado abaixo
        ['POST', /^orders$/],
        ['POST', /^manifests\/[^/]+\/(optimize|sequence|stops)$/],
        ['GET', /^manifests\/[^/]+\/optimize\/progress\//],
        ['DELETE', /^manifests\/[^/]+\/proposals\//],
        ['POST', /^orders\/[^/]+\/(capture-signature|capture-qr|work-orders|cash-collected|tracking-link|waypoint-requests)$/],
        ['GET', /^(orders\/[^/]+\/(tracker|tracking-link|timeline|editable-entity-fields|next-activity)|tracking-statuses|navigator\/order-preview|navigator\/customers\/search|wallet|earnings|payouts|cash-handovers|fuel-reports|issues|inspections|documents|vehicles|trailers|chat-channels|notifications|socket\/token)/],
        ['POST', /^(files\/base64|drivers\/[^/]+\/(register-device|unregister-device|change-password|documents)|cash-handovers|fuel-reports|issues|inspections|vehicles|trailers|chat-channels|wallet|onboard\/)/],
        ['GET', /^drivers\/[^/]+\/(notification-preferences|cash)$/],
        ['PUT', /^(drivers\/[^/]+|notification-preferences)$/],
    ];
    if (m === 'GET' && clean === 'orders' && /(?:^|[?&])(nearby|adhoc|unassigned|dispatched)(?:=|&|$)/.test(path)) return true;
    if (m === 'GET' && clean === 'orders') return false;
    return rules.some(([method, regex]) => method === m && regex.test(clean));
}

const N2_PATHS = [
    /^drivers\/[^/]+\/organizations$/,
    /^orders\/[^/]+\/(start|decline|returned)$/,
    /^manifests\/[^/]+\/(optimize|sequence|stops)$/,
    /^orders\/[^/]+\/(capture-signature|capture-qr|work-orders|cash-collected|tracking-link)$/,
    /^(orders\/[^/]+\/(tracker|tracking-link|timeline|next-activity)|tracking-statuses|navigator\/order-preview|wallet|earnings|payouts|cash-handovers|fuel-reports|issues|inspections|documents|vehicles|trailers|chat-channels|notifications|socket\/token)/,
    /^files\/base64$/,
];
export function isKnownN2Request(method: string, path: string): boolean {
    const clean = path.split('?')[0].replace(/^\/+/, '');
    const mutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase());
    if (method.toUpperCase() === 'GET' && clean === 'orders' && /(?:^|[?&])(nearby|adhoc|unassigned|dispatched)(?:=|&|$)/.test(path)) return true;
    if (method.toUpperCase() === 'GET' && clean === 'orders') return false;
    if (method.toUpperCase() === 'POST' && clean === 'orders') return true;
    return (mutating || method.toUpperCase() === 'GET') && N2_PATHS.some((regex) => regex.test(clean));
}
