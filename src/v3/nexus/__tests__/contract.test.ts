import {
    MOTIVOS_DEVOLUCAO,
    ROTULO_MOTIVO,
    cargaEmRota,
    enderecoDaParada,
    formatarDistancia,
    formatarDuracao,
    formatarMoeda,
    rotuloStatusCarga,
    rotuloStatusPedido,
    type StopManifesto,
} from '../contract';
import { MAX_FOTO_BYTES, validarArquivoFoto } from '../photo';

describe('contrato N1 do motorista', () => {
    it('tem exatamente os 6 motivos de devolução do Nexus com rótulos pt-BR', () => {
        expect(MOTIVOS_DEVOLUCAO).toHaveLength(6);
        expect(MOTIVOS_DEVOLUCAO.map((m) => m.valor)).toEqual(['cliente_ausente', 'endereco_incorreto', 'recusado', 'estabelecimento_fechado', 'problema_no_pedido', 'outro']);
        for (const m of MOTIVOS_DEVOLUCAO) expect(ROTULO_MOTIVO[m.valor]).toBe(m.rotulo);
    });

    it('rótulos de carga/pedido e regra de GPS só em rota', () => {
        expect(rotuloStatusPedido('na_carga')).toBe('Na carga');
        expect(rotuloStatusPedido('em_atendimento')).toBe('Em atendimento');
        expect(rotuloStatusPedido('entregue')).toBe('Entregue');
        expect(rotuloStatusPedido('devolvido')).toBe('Devolvido');
        expect(rotuloStatusCarga({ status: 'in_progress', status_carga: 'em_rota' })).toBe('Em rota');
        expect(rotuloStatusCarga({ status: 'completed', status_carga: 'concluida' })).toBe('Concluída');
        expect(cargaEmRota({ status_carga: 'em_rota' })).toBe(true);
        expect(cargaEmRota({ status_carga: 'montando' })).toBe(false);
        expect(cargaEmRota({ status_carga: 'concluida' })).toBe(false);
        expect(cargaEmRota(null)).toBe(false);
    });

    it('formatadores pt-BR toleram nulos e valores inválidos', () => {
        expect(formatarDistancia(null)).toBe('—');
        expect(formatarDistancia(850)).toMatch(/850 m/);
        expect(formatarDistancia(12500)).toMatch(/12,5 km/);
        expect(formatarDuracao(null)).toBe('—');
        expect(formatarDuracao(45)).toBe('45 s');
        expect(formatarDuracao(2400)).toBe('40 min');
        expect(formatarDuracao(3900)).toBe('1 h 05 min');
        expect(formatarMoeda(null)).toBe('—');
        expect(formatarMoeda(1250)).toMatch(/12,50/);
    });

    it('monta endereço da parada sem campos vazios', () => {
        const stop = {
            id: 's1',
            sequence: 1,
            status: 'pending',
            place: { id: 's1', name: 'Cliente', address: 'Rua A', number: '10', city: 'Blumenau', province: 'SC', postal_code: null, phone: null, location: null },
            orders: [],
            order: null,
            itens: [],
        } satisfies StopManifesto;
        expect(enderecoDaParada(stop)).toBe('Rua A, 10, Blumenau, SC');
        expect(enderecoDaParada({ ...stop, place: { ...stop.place, address: null, number: null, city: null, province: null } })).toBe('Endereço não informado');
    });

    it('valida foto do comprovante no cliente: só JPEG/PNG/WebP até 10 MB', () => {
        expect(validarArquivoFoto(null)).toMatch(/Escolha/);
        expect(validarArquivoFoto({ type: 'image/gif', size: 100 })).toMatch(/JPEG/);
        expect(validarArquivoFoto({ type: 'image/jpeg', size: 0 })).toMatch(/vazio/);
        expect(validarArquivoFoto({ type: 'image/jpeg', size: MAX_FOTO_BYTES + 1 })).toMatch(/10 MB/);
        expect(validarArquivoFoto({ type: 'image/jpeg', size: 1024 })).toBeNull();
        expect(validarArquivoFoto({ type: 'image/png', size: MAX_FOTO_BYTES })).toBeNull();
        expect(validarArquivoFoto({ type: 'image/webp', size: 2048 })).toBeNull();
    });
});
