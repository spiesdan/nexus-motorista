/**
 * Entrada nativa da base P5: árvore v3 (Waypoint) por padrão.
 *
 * A árvore v2 legada (Fleetbase) sai do caminho do app; os contextos v2 que a
 * v3 ainda consome ficam isolados em App.v3.tsx até a migração para o BFF Nexus.
 */
import React from 'react';
import AppV3 from './App.v3';

function App(): React.JSX.Element {
    return <AppV3 />;
}

export default App;
