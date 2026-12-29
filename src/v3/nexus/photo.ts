/**
 * Comprovante por foto (opcional, só online no envio da imagem):
 * - aceita somente JPEG/PNG/WebP até 10 MB;
 * - re-codifica no canvas para JPEG (máx. 1600 px), removendo EXIF/GPS no
 *   cliente antes de enviar base64 sem data URI ao BFF capture-photo.
 * O upload não entra na fila offline (arquivo grande); a entrega sem foto entra.
 */
export const MAX_FOTO_BYTES = 10 * 1024 * 1024;
const TIPOS_ACEITOS = ['image/jpeg', 'image/png', 'image/webp'];

export function validarArquivoFoto(file: { type?: string; size?: number; name?: string } | null | undefined): string | null {
    if (!file) return 'Escolha uma foto primeiro.';
    if (!file.type || !TIPOS_ACEITOS.includes(file.type)) return 'Escolha uma foto JPEG, PNG ou WebP.';
    if (typeof file.size === 'number' && file.size <= 0) return 'O arquivo da foto está vazio.';
    if (typeof file.size === 'number' && file.size > MAX_FOTO_BYTES) return 'A foto precisa ter até 10 MB.';
    return null;
}

function lerComoDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(new Error('Não foi possível ler a foto.'));
        reader.readAsDataURL(file);
    });
}

function abrirImagem(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Não foi possível abrir a foto.'));
        img.src = src;
    });
}

/** Re-codifica para JPEG (sem EXIF/GPS) e devolve base64 puro, pronto para `{ photo }`. */
export async function prepararFotoBase64(file: File): Promise<string> {
    const invalido = validarArquivoFoto(file);
    if (invalido) throw new Error(invalido);
    if (typeof document === 'undefined' || typeof Image === 'undefined') {
        throw new Error('Este aparelho não consegue preparar a foto. Você pode entregar sem foto.');
    }
    const dataUrl = await lerComoDataUrl(file);
    const img = await abrirImagem(dataUrl);
    const larguraOriginal = img.naturalWidth || img.width;
    const alturaOriginal = img.naturalHeight || img.height;
    if (larguraOriginal < 1 || alturaOriginal < 1) throw new Error('A foto não tem dimensões válidas.');
    const escala = Math.min(1, 1600 / Math.max(larguraOriginal, alturaOriginal));
    const largura = Math.max(1, Math.round(larguraOriginal * escala));
    const altura = Math.max(1, Math.round(alturaOriginal * escala));
    const canvas = document.createElement('canvas');
    canvas.width = largura;
    canvas.height = altura;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Não foi possível preparar a foto neste navegador. Você pode entregar sem foto.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, largura, altura);
    ctx.drawImage(img, 0, 0, largura, altura);
    const jpeg = canvas.toDataURL('image/jpeg', 0.85);
    const base64 = jpeg.slice(jpeg.indexOf(',') + 1);
    if (!base64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
        throw new Error('Não foi possível converter a foto. Tente novamente ou entregue sem foto.');
    }
    const bytesAproximados = Math.floor((base64.length * 3) / 4);
    if (bytesAproximados > MAX_FOTO_BYTES) throw new Error('A foto tratada passou de 10 MB. Escolha uma foto menor ou entregue sem foto.');
    return base64;
}
