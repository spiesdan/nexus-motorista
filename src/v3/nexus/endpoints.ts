/**
 * Endpoints do contrato motorista sob o BFF Nexus.
 *
 * Proposta registrada para o Backend fechar o contrato em
 * `/api/v1/expedicao-bff/**` (D-24). Enquanto o contrato real não fecha, a
 * fixture determinística responde estes mesmos caminhos atrás do adapter.
 */

export const MOTORISTA_ENDPOINTS = {
    config: '/api/v1/expedicao-bff/config',
    login: '/api/v1/expedicao-bff/motorista/login',
    logout: '/api/v1/expedicao-bff/motorista/logout',
    me: '/api/v1/expedicao-bff/motorista/me',
} as const;
