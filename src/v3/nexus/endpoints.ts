/**
 * Endpoints do BFF do motorista no Nexus (PR #1393):
 * `/api/v1/expedicao/motorista-app/**`. O app fala somente same-origin; o
 * prefixo antigo `/api/v1/motorista-app/**` continua só para o fork legado.
 */
export const MOTORISTA_API_BASE = '/api/v1/expedicao/motorista-app';

const enc = (value: string) => encodeURIComponent(value);

export const MOTORISTA_ENDPOINTS = {
    config: `${MOTORISTA_API_BASE}/config`,
    login: `${MOTORISTA_API_BASE}/drivers/login`,
    logout: `${MOTORISTA_API_BASE}/drivers/logout`,
    me: `${MOTORISTA_API_BASE}/drivers/me`,
    avisoCiencia: `${MOTORISTA_API_BASE}/avisos/ciencia`,
    manifestsDoMotorista: (driverId: string, pagina = 1, limite = 30) =>
        `${MOTORISTA_API_BASE}/drivers/${enc(driverId)}/manifests?pagina=${pagina}&limite=${limite}`,
    manifest: (manifestId: string) => `${MOTORISTA_API_BASE}/manifests/${enc(manifestId)}`,
    manifestRoute: (manifestId: string) => `${MOTORISTA_API_BASE}/manifests/${enc(manifestId)}/route`,
    manifestRouteConfirm: (manifestId: string) => `${MOTORISTA_API_BASE}/manifests/${enc(manifestId)}/route/confirm`,
    manifestStop: (stopId: string) => `${MOTORISTA_API_BASE}/manifest-stops/${enc(stopId)}`,
    orders: (pagina = 1, limite = 50, active = false) =>
        `${MOTORISTA_API_BASE}/orders?pagina=${pagina}&limite=${limite}${active ? '&active=true' : ''}`,
    order: (orderId: string) => `${MOTORISTA_API_BASE}/orders/${enc(orderId)}`,
    orderActivity: (orderId: string) => `${MOTORISTA_API_BASE}/orders/${enc(orderId)}/update-activity`,
    orderFail: (orderId: string) => `${MOTORISTA_API_BASE}/orders/${enc(orderId)}/fail`,
    orderCapturePhoto: (orderId: string) => `${MOTORISTA_API_BASE}/orders/${enc(orderId)}/capture-photo`,
    orderProofs: (orderId: string) => `${MOTORISTA_API_BASE}/orders/${enc(orderId)}/proofs`,
    track: (driverId: string) => `${MOTORISTA_API_BASE}/drivers/${enc(driverId)}/track`,
} as const;
