/**
 * Endpoints do BFF do motorista na main do Nexus (`app/api/v1/motorista-app/**`).
 * O app fala somente same-origin /api/v1/motorista-app/**.
 */
export const MOTORISTA_ENDPOINTS = {
    config: '/api/v1/motorista-app/config',
    login: '/api/v1/motorista-app/drivers/login',
    logout: '/api/v1/motorista-app/drivers/logout',
    me: '/api/v1/motorista-app/drivers/me',
} as const;
