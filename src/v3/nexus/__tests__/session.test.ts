import { clearCredential, CREDENTIAL_STORAGE_KEY, describeSignedOut, readCredential, saveCredential } from '../../session/nexusSession';
import { FIXTURE_TOKEN } from '../fixture';

class FakeStorage {
    private map = new Map<string, string>();
    getItem(k: string) { return this.map.has(k) ? this.map.get(k)! : null; }
    setItem(k: string, v: string) { this.map.set(k, String(v)); }
    removeItem(k: string) { this.map.delete(k); }
    clear() { this.map.clear(); }
    key(i: number) { return [...this.map.keys()][i] ?? null; }
    get length() { return this.map.size; }
}

describe('sessão ndm_ (sessionStorage/memória apenas)', () => {
    const original = (globalThis as any).sessionStorage;
    beforeEach(() => { (globalThis as any).sessionStorage = new FakeStorage(); clearCredential(); });
    afterEach(() => { (globalThis as any).sessionStorage = original; clearCredential(); });

    it('guarda só em sessionStorage, nunca em localStorage', () => {
        const expires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
        saveCredential({ token: FIXTURE_TOKEN, expires_at: expires, driver: { id: 'd1', nome: 'Sintético' } });
        const st = (globalThis as any).sessionStorage as FakeStorage;
        const saved = JSON.parse(st.getItem(CREDENTIAL_STORAGE_KEY)!);
        expect(saved.token).toBe(FIXTURE_TOKEN);
        expect((globalThis as any).localStorage).toBeUndefined();
        expect(readCredential()?.token).toBe(FIXTURE_TOKEN);
    });

    it('recusa token fora do formato ndm_ e sessão vencida (>24h ou passada)', () => {
        saveCredential({ token: 'nao-e-ndm', expires_at: new Date(Date.now() + 3600_000).toISOString() });
        expect(readCredential()).toBeNull();

        saveCredential({ token: FIXTURE_TOKEN, expires_at: new Date(Date.now() - 10_000).toISOString() });
        expect(readCredential()).toBeNull();

        saveCredential({ token: FIXTURE_TOKEN, expires_at: new Date(Date.now() + 25 * 3600_000).toISOString() });
        expect(readCredential()).toBeNull();
    });

    it('expira sozinha ao ler e limpa o storage', () => {
        const now = Date.now();
        saveCredential({ token: FIXTURE_TOKEN, expires_at: new Date(now + 60_000).toISOString() });
        expect(readCredential(now + 61_000)).toBeNull();
        expect((globalThis as any).sessionStorage.getItem(CREDENTIAL_STORAGE_KEY)).toBeNull();
    });

    it('logout/clear remove credencial', () => {
        saveCredential({ token: FIXTURE_TOKEN, expires_at: new Date(Date.now() + 60_000).toISOString() });
        clearCredential();
        expect(readCredential()).toBeNull();
        expect(describeSignedOut('expirada')).toMatch(/expirou/);
    });
});
