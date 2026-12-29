import { readFileSync } from 'fs';
import { resolve } from 'path';

const RAIZ = resolve(__dirname, '../../../../');
const ler = (rel: string) => readFileSync(resolve(RAIZ, rel), 'utf8');

describe('rodapé AGPL único e contraste claro/escuro (regressão do PR-A)', () => {
    it('HTML de pré-boot não tem rodapé fixo sobrepondo o app', () => {
        const html = ler('web/index.html');
        expect(html).toContain('id="boot-source"');
        expect(html).not.toMatch(/position:\s*fixed/);
        expect(html).toMatch(/html\[data-theme='dark'\]\s+#boot-source/);
        expect(html).toContain("html[data-theme='light'] #boot-source");
    });

    it('bootstrap remove o fallback #boot-source quando o React monta o rodapé único', () => {
        const index = ler('index.web.tsx');
        expect(index).toContain("getElementById('boot-source')?.remove()");
    });

    it('login não repete o link; oferta fica só no LegalFooter (SourceOffer único)', () => {
        const app = ler('src/v3/nexus/NexusApp.tsx');
        expect(app).toContain('LegalFooter');
        expect(app).not.toContain('<SourceOffer');
        const legal = ler('src/v3/nexus/legal.tsx');
        expect(legal.match(/Código-fonte \(AGPL\)/g) ?? []).toHaveLength(1);
        expect(legal).toContain('data-testid="source-offer"');
    });

    it('CSS pinta #root e rodapé com tokens do tema e link com contraste', () => {
        const css = ler('src/v3/nexus/nexus.css');
        expect(css).toMatch(/html body #root\s*\{[^}]*background:\s*var\(--nx-bg\)/s);
        expect(css).toMatch(/\.nexus-app\s*\{[^}]*background:\s*var\(--nx-bg\)/s);
        expect(css).toMatch(/\.nexus-legal\s*\{[^}]*background:\s*var\(--nx-bg\)[^}]*color:\s*var\(--nx-muted\)/s);
        expect(css).toMatch(/\.nexus-legal a,\s*\.nexus-source\s*\{[^}]*color:\s*var\(--nx-primary\)/s);
        expect(css).toMatch(/:root\[data-theme='dark'\]/s);
    });
});
