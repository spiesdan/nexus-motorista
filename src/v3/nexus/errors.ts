import { ApiError } from '../api/NavigatorAdapter';

const MESSAGES: Record<string, string> = {
    invalid_credentials: 'E-mail ou senha incorretos. Confira os dados e tente de novo.',
    mfa_required: 'Esta conta exige verificação em duas etapas. Fale com o administrador da sua empresa para entrar no app do motorista.',
    driver_not_linked: 'Sua conta não está vinculada a um motorista ativo nesta empresa. Fale com o administrador.',
    forbidden_role: 'Esta conta não tem o papel de motorista nesta empresa.',
    organization_suspended: 'A empresa está temporariamente suspensa. Fale com o administrador.',
    tenant_suspended: 'A empresa está temporariamente suspensa. Fale com o administrador.',
    billing_blocked: 'A empresa está com o acesso temporariamente bloqueado. Fale com o administrador.',
    removed_from_organization: 'Você foi removido da empresa. Entre novamente ou fale com o administrador.',
    token_expired: 'Sua sessão expirou. Entre novamente.',
    token_revoked: 'Sua sessão foi encerrada. Entre novamente.',
    unauthenticated: 'Sua sessão expirou. Entre novamente.',
    rate_limited: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.',
    controller_not_configured: 'O operador da instalação ainda não concluiu a configuração de privacidade do app. Fale com o suporte.',
    state_conflict: 'A carga mudou de estado no servidor. Atualize a tela e tente novamente.',
    validation_failed: 'Não foi possível validar os dados enviados. Confira e tente novamente.',
    idempotency_conflict: 'Esta ação já foi enviada com dados diferentes. Atualize a tela e tente novamente.',
    idempotency_in_progress: 'Esta ação ainda está sendo processada. Aguarde um instante e confira a fila.',
    n2_nao_habilitado: 'Disponível em fase posterior.',
    not_found: 'Não encontramos este item. Atualize a tela e tente novamente.',
    forbidden_scope: 'Esta credencial não tem permissão para esta ação. Entre novamente.',
};

export function friendlyError(err: unknown, fallback = 'Não foi possível concluir a ação. Tente novamente.'): string {
    if (err instanceof ApiError) {
        if (err.isTransport) return 'Sem conexão com o servidor. Verifique a rede e tente novamente.';
        if (err.status === 429) return MESSAGES.rate_limited;
        if (err.code && MESSAGES[err.code]) return MESSAGES[err.code];
        if (err.status === 401 || err.status === 403) return 'Sua sessão expirou ou não tem permissão. Entre novamente.';
        if (err.status === 404) return MESSAGES.not_found;
        if (err.status === 409) return MESSAGES.state_conflict;
        if (err.status === 422) return err.message || MESSAGES.validation_failed;
        if (err.status === 501) return MESSAGES.n2_nao_habilitado;
        if (err.message && err.message.length <= 180) return err.message;
        return fallback;
    }
    if (err && typeof err === 'object' && 'code' in err) {
        const code = String((err as { code?: unknown }).code);
        if (MESSAGES[code]) return MESSAGES[code];
    }
    const message = err instanceof Error ? err.message : '';
    if (message && /network|failed to fetch|load failed|timed out|abort/i.test(message)) return MESSAGES.invalid_credentials ? 'Sem conexão com o servidor. Verifique a rede e tente novamente.' : fallback;
    return fallback;
}

export function errorCode(err: unknown): string | undefined {
    if (err instanceof ApiError) return err.code;
    if (err && typeof err === 'object' && 'code' in err) return String((err as { code?: unknown }).code ?? '') || undefined;
    return undefined;
}
