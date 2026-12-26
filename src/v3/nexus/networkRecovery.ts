import type { NavigatorAdapter } from '../api/NavigatorAdapter';
import type { MutationQueue } from '../api/queue';

export function shouldRefreshAfterQueueChange(previousCount: number, nextCount: number, authenticated: boolean): boolean {
    return authenticated && nextCount < previousCount;
}

export interface NetworkTarget {
    addEventListener?: (type: string, listener: () => void) => void;
    removeEventListener?: (type: string, listener: () => void) => void;
}

/**
 * Reconexão (A1): ao voltar a rede, drena imediatamente a fila do motorista
 * com a mesma Idempotency-Key, sem depender do cache HTTP do probe (/config
 * é buscado com cache: 'no-store'). Também reage à volta de alcance do adapter
 * para o caso de o navegador não emitir `online` (rede instável/captiva).
 *
 * Se a fila estiver pausada por 401/403 (sessão inválida), NÃO drena: o
 * motorista precisa entrar novamente; a fila fica preservada para ele.
 */
export function wireQueueRecovery({ adapter, queue, target }: { adapter: NavigatorAdapter; queue: MutationQueue; target?: NetworkTarget | null }): () => void {
    const drain = () => {
        if (!adapter.hasUserToken()) return;
        adapter.recheckReachability();
        if (queue.pausedState()) return;
        queue.resume();
        void queue.flush();
    };
    const onOnline = () => drain();
    target?.addEventListener?.('online', onOnline);
    const offReachability = adapter.onReachabilityChange((reachable) => {
        if (!reachable) return;
        if (!adapter.hasUserToken()) return;
        if (queue.pausedState()) return;
        queue.resume();
        void queue.flush();
    });
    return () => {
        target?.removeEventListener?.('online', onOnline);
        offReachability();
    };
}
