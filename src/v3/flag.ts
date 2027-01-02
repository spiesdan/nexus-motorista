/**
 * v3 cutover flag.
 *
 * O app nativo da base P5 roda a árvore v3 por padrão; MOTORISTA_V3=false
 * continua permitindo voltar à árvore legada durante a transição.
 */
// Deliberately from utils/tamagui rather than utils/config: the latter
// re-exports from utils/index.js, which imports the **v2 tamagui.config** and
// would pull a second Tamagui config (and the whole v2 util graph) into the v3
// tree. utils/tamagui only reads react-native-config.
import { config } from '../utils/tamagui';

/** Local so this module keeps its single, safe dependency. */
function toBoolean(value: unknown): boolean {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value === 1;
    if (typeof value === 'string') return ['true', '1', 'yes', 'on'].includes(value.trim().toLowerCase());
    return false;
}

export function isV3Enabled(): boolean {
    const raw = config('MOTORISTA_V3', 'true');
    if (raw === undefined || raw === null || raw === '') return true;
    return toBoolean(raw);
}

export const V3_FLAG_KEY = 'MOTORISTA_V3';
