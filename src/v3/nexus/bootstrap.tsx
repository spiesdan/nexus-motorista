import { createRoot } from 'react-dom/client';
import { NexusApp } from './App';

export function mountApp(): void {
    const root = document.getElementById('root');
    if (!root) return;
    const splash = document.getElementById('bootsplash');
    if (splash) splash.remove();
    createRoot(root).render(<NexusApp />);
}
