/**
 * Entrada web do app do motorista (Nexus, same-origin /motorista/).
 *
 * PR-A: shell mínimo Nexus sobre a base limpa Navigator v3.0.10. O host importa
 * só `index.web.tsx`, que carrega o config público, aplica white-label e monta
 * `NexusApp`.
 */
export { NexusApp as default } from './src/v3/nexus/NexusApp';
