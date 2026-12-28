/**
 * Endpoints do contrato motorista sob o BFF Nexus (D-24, PR Backend #1393).
 * O app fala somente same-origin /api/v1/expedicao-bff/**.
 */
export const MOTORISTA_ENDPOINTS = {
    config: '/api/v1/expedicao-bff/motorista/config',
    login: '/api/v1/expedicao-bff/motorista/drivers/login',
    logout: '/api/v1/expedicao-bff/motorista/drivers/logout',
    me: '/api/v1/expedicao-bff/motorista/drivers/me',
} as const;
