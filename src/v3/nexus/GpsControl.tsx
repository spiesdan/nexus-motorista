/**
 * GPS só em rota: botão explícito dentro do detalhe da carga em `em_rota`.
 * Usa navigator.geolocation.watchPosition enquanto o componente está montado e
 * ativo; para de observar ao desativar, trocar de carga, sair da tela ou
 * ocultar a aba (app aberto, sem segundo plano). Cada amostra vai para
 * POST drivers/:driverId/track com shipment_id da carga ativa e Idempotency-Key.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface GpsSample {
    latitude: number;
    longitude: number;
    precisao_m?: number | null;
}

export interface GpsControlProps {
    shipmentId: string;
    onSample: (sample: GpsSample) => Promise<'enviado' | 'fila' | 'erro'>;
}

const INTERVALO_ENVIO_MS = 15_000;

type GpsStatus = 'inativo' | 'aguardando' | 'ativo' | 'fila' | 'sem_permissao' | 'indisponivel' | 'erro';

const ROTULO: Record<GpsStatus, string> = {
    inativo: 'Localização desativada. Nada é enviado agora.',
    aguardando: 'Aguardando a primeira posição do aparelho…',
    ativo: 'Localização ativa nesta carga em rota.',
    fila: 'Sem conexão: as posições ficam na fila offline até o sinal voltar.',
    sem_permissao: 'Permissão de localização negada. Autorize no navegador para compartilhar a posição em rota.',
    indisponivel: 'Este aparelho ou navegador não oferece localização.',
    erro: 'Não foi possível obter a posição agora. Tentaremos de novo enquanto estiver ativo.',
};

export function GpsControl({ shipmentId, onSample }: GpsControlProps) {
    const [ativo, setAtivo] = useState(false);
    const [status, setStatus] = useState<GpsStatus>('inativo');
    const [ultimoEnvio, setUltimoEnvio] = useState<string | null>(null);
    const [enviadas, setEnviadas] = useState(0);
    const watchIdRef = useRef<number | null>(null);
    const ultimoTsRef = useRef(0);
    const enviandoRef = useRef(false);
    const onSampleRef = useRef(onSample);
    onSampleRef.current = onSample;

    const pararWatch = useCallback(() => {
        if (watchIdRef.current != null && typeof navigator !== 'undefined' && navigator.geolocation) {
            try {
                navigator.geolocation.clearWatch(watchIdRef.current);
            } catch {
                // ignore
            }
        }
        watchIdRef.current = null;
    }, []);

    useEffect(() => {
        // Troca de carga ou saída da tela: desliga o GPS imediatamente.
        setAtivo(false);
        setStatus('inativo');
        setUltimoEnvio(null);
        setEnviadas(0);
        ultimoTsRef.current = 0;
        pararWatch();
        return () => pararWatch();
    }, [shipmentId, pararWatch]);

    useEffect(() => {
        if (!ativo) return;
        if (typeof navigator === 'undefined' || !navigator.geolocation) {
            setStatus('indisponivel');
            setAtivo(false);
            return;
        }
        const aoReceber = (pos: GeolocationPosition) => {
            const agora = Date.now();
            if (enviandoRef.current || agora - ultimoTsRef.current < INTERVALO_ENVIO_MS) return;
            ultimoTsRef.current = agora;
            enviandoRef.current = true;
            const amostra: GpsSample = {
                latitude: pos.coords.latitude,
                longitude: pos.coords.longitude,
                ...(Number.isFinite(pos.coords.accuracy) ? { precisao_m: Math.max(0, pos.coords.accuracy) } : {}),
            };
            void onSampleRef
                .current(amostra)
                .then((resultado) => {
                    if (resultado === 'fila') setStatus('fila');
                    else if (resultado === 'erro') setStatus('erro');
                    else {
                        setStatus('ativo');
                        setEnviadas((n) => n + 1);
                        setUltimoEnvio(new Date().toISOString());
                    }
                })
                .catch(() => setStatus('erro'))
                .finally(() => {
                    enviandoRef.current = false;
                });
        };
        const aoFalhar = (err: GeolocationPositionError) => {
            if (err && err.code === 1) {
                setStatus('sem_permissao');
                setAtivo(false);
                pararWatch();
                return;
            }
            setStatus('erro');
        };
        try {
            watchIdRef.current = navigator.geolocation.watchPosition(aoReceber, aoFalhar, {
                enableHighAccuracy: true,
                maximumAge: INTERVALO_ENVIO_MS,
                timeout: 20_000,
            });
            setStatus('aguardando');
        } catch {
            setStatus('indisponivel');
            setAtivo(false);
            return;
        }
        const pararSeOcultar = () => {
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
                pararWatch();
                setAtivo(false);
                setStatus('inativo');
            }
        };
        if (typeof document !== 'undefined') document.addEventListener('visibilitychange', pararSeOcultar);
        return () => {
            if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', pararSeOcultar);
            pararWatch();
        };
    }, [ativo, pararWatch]);

    const alternar = useCallback(() => {
        if (ativo) {
            pararWatch();
            setAtivo(false);
            setStatus('inativo');
            return;
        }
        setAtivo(true);
    }, [ativo, pararWatch]);

    return (
        <section className="nexus-card nexus-gps" aria-labelledby="nexus-gps-title" data-testid="gps-controle">
            <h2 id="nexus-gps-title">Localização em rota</h2>
            <p className="nexus-muted nexus-small">
                Sua localização só é enviada enquanto esta carga estiver em rota e o app estiver aberto. Nada é rastreado em segundo plano, e ao sair da tela ou trocar de carga o GPS para.
            </p>
            <p className={`nexus-banner ${status === 'ativo' || status === 'aguardando' ? 'nexus-banner-ok' : status === 'inativo' ? 'nexus-banner-info' : 'nexus-banner-warn'}`} role="status" data-testid="gps-status">
                {ROTULO[status]}
                {enviadas > 0 ? ` Posições enviadas: ${enviadas}.` : ''}
                {ultimoEnvio ? ` Última: ${new Date(ultimoEnvio).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}.` : ''}
            </p>
            <div className="nexus-actions">
                <button type="button" className={ativo ? 'nexus-button nexus-button-secondary' : 'nexus-button'} onClick={alternar} data-testid="gps-toggle">
                    {ativo ? 'Desativar localização' : 'Ativar localização em rota'}
                </button>
            </div>
        </section>
    );
}
