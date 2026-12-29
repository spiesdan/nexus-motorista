/**
 * Tela da parada: "Cheguei", ações por pedido (Entregue com foto opcional
 * online, Devolver com os 6 motivos do Nexus, Não entregue com os 6 motivos)
 * e o histórico dos pedidos já finalizados. Fora de `em_rota` a tela é somente
 * leitura; o BFF também recusa mutações com 409.
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
    MOTIVOS_DEVOLUCAO,
    ROTULO_MOTIVO,
    enderecoDaParada,
    formatoStatusPedidoClasse,
    rotuloStatusPedido,
    type ManifestDetalhe,
    type MotivoDevolucao,
    type StopManifesto,
    type StopOrder,
} from './contract';
import { MAX_FOTO_BYTES, validarArquivoFoto } from './photo';

export interface StopScreenProps {
    manifest: ManifestDetalhe | null;
    stop: StopManifesto | null;
    online: boolean;
    busyAction: string | null;
    actionError: string | null;
    actionOk: string | null;
    onBackToManifest: () => void;
    onRefresh: () => void;
    onCheguei: (stopId: string) => Promise<boolean>;
    onEntregue: (orderId: string, opts: { foto: File | null }) => Promise<boolean>;
    onDevolver: (orderId: string, motivo: MotivoDevolucao) => Promise<boolean>;
    onNaoEntregue: (orderId: string, motivo: MotivoDevolucao) => Promise<boolean>;
}

type Sheet =
    | { tipo: 'entregue'; order: StopOrder }
    | { tipo: 'devolver'; order: StopOrder }
    | { tipo: 'nao_entregue'; order: StopOrder }
    | null;

function rotuloStatusParada(status: StopManifesto['status']): string {
    if (status === 'arrived') return 'Chegou';
    if (status === 'completed') return 'Concluída';
    return 'Pendente';
}

function pedidoFinalizado(status: string): boolean {
    return status === 'entregue' || status === 'devolvido';
}

export function StopScreen({
    manifest,
    stop,
    online,
    busyAction,
    actionError,
    actionOk,
    onBackToManifest,
    onRefresh,
    onCheguei,
    onEntregue,
    onDevolver,
    onNaoEntregue,
}: StopScreenProps) {
    const [sheet, setSheet] = useState<Sheet>(null);
    const [foto, setFoto] = useState<File | null>(null);
    const [fotoPreview, setFotoPreview] = useState<string | null>(null);
    const [motivo, setMotivo] = useState<MotivoDevolucao | ''>('');
    const [erroLocal, setErroLocal] = useState<string | null>(null);

    const fecharSheet = useCallback(() => {
        setSheet(null);
        setFoto(null);
        setFotoPreview(null);
        setMotivo('');
        setErroLocal(null);
    }, []);

    useEffect(() => {
        if (sheet) {
            setFoto(null);
            setFotoPreview(null);
            setMotivo('');
            setErroLocal(null);
        }
    }, [sheet]);

    useEffect(() => {
        if (!foto) {
            setFotoPreview(null);
            return;
        }
        if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
            setFotoPreview(null);
            return;
        }
        const url = URL.createObjectURL(foto);
        setFotoPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [foto]);

    const emRota = manifest?.status_carga === 'em_rota';
    const busyChegada = busyAction === `chegada:${stop?.id ?? ''}`;
    const busyPedido = sheet ? busyAction === `${sheet.tipo}:${sheet.order.order_id}` : false;
    const busyFoto = sheet ? busyAction === `foto:${sheet.order.order_id}` : false;

    const escolherFoto = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0] ?? null;
        if (!file) {
            setFoto(null);
            setErroLocal(null);
            return;
        }
        const invalido = validarArquivoFoto(file);
        if (invalido) {
            setErroLocal(invalido);
            setFoto(null);
            return;
        }
        setErroLocal(null);
        setFoto(file);
    }, []);

    const confirmarChegada = useCallback(async () => {
        if (!stop || !emRota || busyChegada) return;
        await onCheguei(stop.id);
    }, [stop, emRota, busyChegada, onCheguei]);

    const confirmarSheet = useCallback(async () => {
        if (!sheet) return;
        if (sheet.tipo === 'entregue') {
            if (foto) {
                const invalido = validarArquivoFoto(foto);
                if (invalido) {
                    setErroLocal(invalido);
                    return;
                }
                if (!online) {
                    setErroLocal('Sem conexão: a foto precisa de internet. Você pode entregar sem foto ou tentar quando o sinal voltar.');
                    return;
                }
            }
            const ok = await onEntregue(sheet.order.order_id, { foto });
            if (ok) fecharSheet();
            return;
        }
        if (!motivo) {
            setErroLocal('Escolha um dos 6 motivos para continuar.');
            return;
        }
        const ok = sheet.tipo === 'devolver' ? await onDevolver(sheet.order.order_id, motivo) : await onNaoEntregue(sheet.order.order_id, motivo);
        if (ok) fecharSheet();
    }, [sheet, foto, online, motivo, onEntregue, onDevolver, onNaoEntregue, fecharSheet]);

    if (!stop) {
        return (
            <section className="nexus-card" data-testid="parada-nao-encontrada">
                <div className="nexus-row-between">
                    <h1>Parada</h1>
                    <button type="button" className="nexus-button nexus-button-ghost nexus-button-compact" onClick={onBackToManifest}>
                        ← Carga
                    </button>
                </div>
                <p className="nexus-muted">Parada não encontrada nesta carga. Atualize a carga e tente novamente.</p>
            </section>
        );
    }

    return (
        <div className="nexus-stack" data-testid="parada-detalhe">
            <section className="nexus-card">
                <div className="nexus-row-between">
                    <button type="button" className="nexus-button nexus-button-ghost nexus-button-compact" onClick={onBackToManifest} data-testid="voltar-parada">
                        ← Carga
                    </button>
                    <button type="button" className="nexus-button nexus-button-secondary nexus-button-compact" onClick={onRefresh}>
                        Atualizar
                    </button>
                </div>
                <div className="nexus-row-between nexus-mt-12">
                    <h1>
                        <span className="nexus-parada-numero">{stop.sequence}</span> {stop.place.name || 'Parada sem nome'}
                    </h1>
                    <span className={`nexus-badge ${stop.status === 'arrived' ? 'nexus-badge-info' : stop.status === 'completed' ? 'nexus-badge-ok' : 'nexus-badge-neutro'}`}>{rotuloStatusParada(stop.status)}</span>
                </div>
                <p className="nexus-muted">{enderecoDaParada(stop)}</p>
                {stop.place.phone ? <p className="nexus-small">Telefone da parada: {stop.place.phone}</p> : null}
                {stop.itens.length > 0 ? (
                    <p className="nexus-muted nexus-small">Itens desta parada: {stop.itens.map((i) => `${i.quantidade}× ${i.nome || i.codigo || 'item'}`).join(', ')}</p>
                ) : null}

                {emRota ? (
                    <div className="nexus-actions">
                        {stop.status === 'pending' ? (
                            <button type="button" className="nexus-button" onClick={() => void confirmarChegada()} disabled={busyChegada} data-testid="acao-cheguei">
                                {busyChegada ? 'Registrando chegada…' : 'Cheguei'}
                            </button>
                        ) : stop.status === 'arrived' ? (
                            <p className="nexus-banner nexus-banner-info" role="status" data-testid="chegada-registrada">
                                Chegada registrada. Agora registre a entrega ou a devolução de cada pedido.
                            </p>
                        ) : (
                            <p className="nexus-banner nexus-banner-ok" role="status">
                                Parada concluída.
                            </p>
                        )}
                    </div>
                ) : (
                    <p className="nexus-banner nexus-banner-warn" role="status" data-testid="parada-somente-leitura">
                        Esta carga não está em rota ({manifest?.status_carga || 'sem status'}). As ações de chegada e entrega ficam bloqueadas; o histórico segue visível.
                    </p>
                )}

                {!online ? (
                    <p className="nexus-banner nexus-banner-warn" role="status" data-testid="parada-offline">
                        Sem conexão: chegada, entrega sem foto e devolução ficam salvas no aparelho e serão reenviadas com a mesma chave. Foto precisa de internet.
                    </p>
                ) : null}
            </section>

            {actionError ? (
                <p className="nexus-banner nexus-banner-error" role="alert" data-testid="parada-erro">
                    {actionError}
                </p>
            ) : null}
            {actionOk ? (
                <p className="nexus-banner nexus-banner-ok" role="status" data-testid="parada-ok">
                    {actionOk}
                </p>
            ) : null}

            {sheet ? (
                <section className="nexus-card nexus-sheet" role="dialog" aria-modal='false' aria-labelledby="nexus-sheet-title" data-testid="sheet-acao">
                    <div className="nexus-row-between">
                        <h2 id="nexus-sheet-title">
                            {sheet.tipo === 'entregue' ? `Entregar pedido #${sheet.order.numero}` : sheet.tipo === 'devolver' ? `Devolver pedido #${sheet.order.numero}` : `Não entregue: pedido #${sheet.order.numero}`}
                        </h2>
                        <button type="button" className="nexus-button nexus-button-ghost nexus-button-compact" onClick={fecharSheet} data-testid="sheet-fechar">
                            Cancelar
                        </button>
                    </div>

                    {sheet.tipo === 'entregue' ? (
                        <>
                            <p className="nexus-muted nexus-small">
                                A foto do comprovante é opcional. Se escolher uma, ela é tratada no aparelho (sem EXIF/GPS) e enviada só com internet. Sem foto, a entrega pode ser salva mesmo offline.
                            </p>
                            <label className="nexus-field">
                                <span>Foto do comprovante (opcional)</span>
                                <input type="file" accept="image/jpeg,image/png,image/webp" capture='environment' onChange={escolherFoto} disabled={busyPedido || busyFoto} data-testid="foto-comprovante" />
                            </label>
                            <p className="nexus-muted nexus-small">JPEG, PNG ou WebP, até 10 MB. A foto é reduzida para até 1600 px.</p>
                            {foto ? (
                                <div className="nexus-foto-preview" data-testid="foto-selecionada">
                                    {fotoPreview ? <img src={fotoPreview} alt='Prévia da foto do comprovante' /> : null}
                                    <p className="nexus-small">
                                        {foto.name || 'foto'} · {(foto.size / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} MB
                                    </p>
                                    <button type="button" className="nexus-button nexus-button-secondary nexus-button-compact" onClick={() => setFoto(null)} disabled={busyPedido || busyFoto}>
                                        Remover foto
                                    </button>
                                </div>
                            ) : null}
                        </>
                    ) : (
                        <>
                            <p className="nexus-muted nexus-small">
                                {sheet.tipo === 'devolver'
                                    ? 'Devolver registra que o pedido voltou para a transportadora. Escolha um dos 6 motivos do Nexus.'
                                    : 'Não entregue registra que o pedido não foi entregue ao cliente. Escolha um dos 6 motivos do Nexus.'}
                            </p>
                            <fieldset className="nexus-motivos">
                                <legend>Motivo</legend>
                                {MOTIVOS_DEVOLUCAO.map((m) => (
                                    <label key={m.valor} className="nexus-motivo-opcao">
                                        <input type="radio" name='motivo-devolucao' value={m.valor} checked={motivo === m.valor} onChange={() => setMotivo(m.valor)} data-testid={`motivo-${m.valor}`} />
                                        <span>{m.rotulo}</span>
                                    </label>
                                ))}
                            </fieldset>
                            {motivo ? <p className="nexus-muted nexus-small">Motivo selecionado: {ROTULO_MOTIVO[motivo]}.</p> : null}
                        </>
                    )}

                    {erroLocal ? (
                        <p className="nexus-banner nexus-banner-error" role="alert" data-testid="sheet-erro">
                            {erroLocal}
                        </p>
                    ) : null}

                    <div className="nexus-actions">
                        <button type="button" className="nexus-button" onClick={() => void confirmarSheet()} disabled={busyPedido || busyFoto} data-testid="sheet-confirmar">
                            {busyFoto
                                ? 'Enviando foto…'
                                : busyPedido
                                  ? 'Registrando…'
                                  : sheet.tipo === 'entregue'
                                    ? foto
                                        ? 'Enviar foto e confirmar entrega'
                                        : 'Confirmar entrega sem foto'
                                    : sheet.tipo === 'devolver'
                                      ? 'Confirmar devolução'
                                      : 'Confirmar não entregue'}
                        </button>
                        <button type="button" className="nexus-button nexus-button-secondary" onClick={fecharSheet} disabled={busyPedido || busyFoto}>
                            Cancelar
                        </button>
                    </div>
                </section>
            ) : null}

            <section className="nexus-card" aria-labelledby="nexus-pedidos-parada-title">
                <h2 id="nexus-pedidos-parada-title">Pedidos da parada</h2>
                {stop.orders.length === 0 ? (
                    <p className="nexus-muted">Nenhum pedido atribuído a você nesta parada.</p>
                ) : (
                    <ul className="nexus-lista-pedidos" data-testid="lista-pedidos-parada">
                        {stop.orders.map((order) => {
                            const finalizado = pedidoFinalizado(order.status);
                            const podeAgir = emRota && !finalizado;
                            return (
                                <li key={order.shipment_order_id || order.order_id}>
                                    <article className="nexus-parada-card nexus-pedido-card" data-testid="card-pedido">
                                        <div className="nexus-row-between">
                                            <h3>Pedido #{order.numero}</h3>
                                            <span className={formatoStatusPedidoClasse(order.status)} data-testid="pedido-status">
                                                {rotuloStatusPedido(order.status)}
                                            </span>
                                        </div>
                                        <p className="nexus-muted nexus-small">Total: {order.total_cents != null ? `R$ ${(order.total_cents / 100).toFixed(2).replace('.', ',')}` : '—'}</p>
                                        {finalizado ? (
                                            <p className="nexus-muted nexus-small" data-testid="pedido-historico">
                                                Pedido finalizado ({rotuloStatusPedido(order.status)}). O histórico desta parada fica visível aqui.
                                            </p>
                                        ) : null}
                                        {podeAgir ? (
                                            <div className="nexus-actions">
                                                <button type="button" className="nexus-button" onClick={() => setSheet({ tipo: 'entregue', order })} data-testid="acao-entregue">
                                                    Entregue
                                                </button>
                                                <button type="button" className="nexus-button nexus-button-secondary" onClick={() => setSheet({ tipo: 'devolver', order })} data-testid="acao-devolver">
                                                    Devolver
                                                </button>
                                                <button type="button" className="nexus-button nexus-button-secondary" onClick={() => setSheet({ tipo: 'nao_entregue', order })} data-testid="acao-nao-entregue">
                                                    Não entregue
                                                </button>
                                            </div>
                                        ) : null}
                                        {!emRota && !finalizado ? (
                                            <p className="nexus-muted nexus-small">Ações disponíveis quando a carga estiver em rota.</p>
                                        ) : null}
                                    </article>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </section>
        </div>
    );
}
