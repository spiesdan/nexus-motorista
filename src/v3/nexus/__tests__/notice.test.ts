import { avisoFoiAceito, limparAvisosAceitos, marcarAvisoAceito } from '../notice';

class FakeStorage {
    private map = new Map<string, string>();
    get length() {
        return this.map.size;
    }
    clear() {
        this.map.clear();
    }
    getItem(key: string) {
        return this.map.has(key) ? this.map.get(key)! : null;
    }
    key(index: number) {
        return [...this.map.keys()][index] ?? null;
    }
    removeItem(key: string) {
        this.map.delete(key);
    }
    setItem(key: string, value: string) {
        this.map.set(key, String(value));
    }
}

describe('ciência local do aviso (sessionStorage por motorista/versão/hash)', () => {
    const original = (globalThis as any).sessionStorage;
    beforeEach(() => {
        (globalThis as any).sessionStorage = new FakeStorage();
    });
    afterEach(() => {
        (globalThis as any).sessionStorage = original;
    });

    const aviso = { versao: 'lgpd-n1-2026-12-26', hash: 'a'.repeat(64) };

    it('começa não aceito e marca só para o mesmo motorista + versão + hash', () => {
        expect(avisoFoiAceito('d1', aviso)).toBe(false);
        marcarAvisoAceito('d1', aviso);
        expect(avisoFoiAceito('d1', aviso)).toBe(true);
        expect(avisoFoiAceito('d2', aviso)).toBe(false);
        expect(avisoFoiAceito('d1', { ...aviso, versao: 'outra' })).toBe(false);
        expect(avisoFoiAceito('d1', { ...aviso, hash: 'b'.repeat(64) })).toBe(false);
    });

    it('limpar no logout remove só as chaves do aviso', () => {
        const st = (globalThis as any).sessionStorage as FakeStorage;
        st.setItem('nexus.motorista.credencial.v1', 'x');
        st.setItem('outra.chave', 'y');
        marcarAvisoAceito('d1', aviso);
        limparAvisosAceitos();
        expect(avisoFoiAceito('d1', aviso)).toBe(false);
        expect(st.getItem('outra.chave')).toBe('y');
        expect(st.getItem('nexus.motorista.credencial.v1')).toBe('x');
    });

    it('sessionStorage indisponível não lança', () => {
        (globalThis as any).sessionStorage = undefined;
        expect(avisoFoiAceito('d1', aviso)).toBe(false);
        expect(() => marcarAvisoAceito('d1', aviso)).not.toThrow();
        expect(() => limparAvisosAceitos()).not.toThrow();
    });
});
