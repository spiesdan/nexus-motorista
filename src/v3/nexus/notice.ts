/**
 * Ciência local do aviso do primeiro login (sessionStorage apenas, limpa no
 * logout/encerramento de sessão). O registro oficial fica no BFF em
 * POST /api/v1/expedicao/motorista-app/avisos/ciencia, com versão + hash +
 * data/hora; aqui só evitamos repetir a tela na mesma aba enquanto a sessão
 * atual está ativa.
 */
const PREFIXO = 'nexus.motorista.aviso.';

export interface AvisoConfig {
    versao: string;
    hash: string;
    retencao?: Record<string, number>;
}

function chave(driverId: string): string {
    return `${PREFIXO}${driverId}`;
}

function storage(): Storage | null {
    try {
        if (typeof sessionStorage === 'undefined') return null;
        return sessionStorage;
    } catch {
        return null;
    }
}

export function avisoFoiAceito(driverId: string, aviso: AvisoConfig): boolean {
    const st = storage();
    if (!st) return false;
    try {
        const raw = st.getItem(chave(driverId));
        if (!raw) return false;
        const parsed = JSON.parse(raw) as { versao?: string; hash?: string; aceito_em?: string };
        return parsed.versao === aviso.versao && parsed.hash === aviso.hash;
    } catch {
        return false;
    }
}

export function marcarAvisoAceito(driverId: string, aviso: AvisoConfig): void {
    const st = storage();
    if (!st) return;
    try {
        st.setItem(chave(driverId), JSON.stringify({ versao: aviso.versao, hash: aviso.hash, aceito_em: new Date().toISOString() }));
    } catch {
        // Sem sessionStorage: a tela pode reaparecer ao recarregar, sem perder o registro no BFF.
    }
}

export function limparAvisosAceitos(): void {
    const st = storage();
    if (!st) return;
    try {
        const remover: string[] = [];
        for (let i = 0; i < st.length; i += 1) {
            const k = st.key(i);
            if (k && k.startsWith(PREFIXO)) remover.push(k);
        }
        for (const k of remover) st.removeItem(k);
    } catch {
        // ignore
    }
}
