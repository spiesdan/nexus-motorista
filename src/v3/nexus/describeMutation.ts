/** Rótulos pt-BR da fila de envio N1. */
export function describeQueuedMutation(method: string, path: string): string {
    if (/^manifest-stops\//.test(path)) return 'Registrar chegada';
    if (/\/update-activity$/.test(path)) return 'Atualizar entrega';
    if (/\/fail$/.test(path)) return 'Registrar devolução';
    if (/\/route\/confirm$/.test(path)) return 'Confirmar versão da rota';
    if (/\/track$/.test(path)) return 'Enviar localização';
    if (/\/capture-photo$/.test(path)) return 'Enviar foto';
    return `${method} ${path}`;
}
