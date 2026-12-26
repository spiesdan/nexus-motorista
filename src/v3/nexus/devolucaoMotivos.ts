/** 6 MOTIVOS_DEVOLUCAO do Nexus (decisão Produto 26/12); as 7 categorias antigas não são enviadas. */
export interface DevolucaoMotivo {
    codigo: string;
    rotulo: string;
}

export const MOTIVOS_DEVOLUCAO: DevolucaoMotivo[] = [
    { codigo: 'cliente_ausente', rotulo: 'Cliente ausente' },
    { codigo: 'endereco_incorreto', rotulo: 'Endereço incorreto' },
    { codigo: 'recusado', rotulo: 'Recusado' },
    { codigo: 'estabelecimento_fechado', rotulo: 'Estabelecimento fechado' },
    { codigo: 'problema_no_pedido', rotulo: 'Problema com o pedido' },
    { codigo: 'outro', rotulo: 'Outro' },
];

export function motivoValido(codigo: unknown): codigo is string {
    return typeof codigo === 'string' && MOTIVOS_DEVOLUCAO.some((m) => m.codigo === codigo);
}

export function rotuloMotivo(codigo: string): string {
    return MOTIVOS_DEVOLUCAO.find((m) => m.codigo === codigo)?.rotulo ?? codigo;
}
