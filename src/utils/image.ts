import { FIELD_LIMITS } from '../types';

export function isValidPhotoData(value: string): boolean {
  if (!value) return true;
  if (value.length > FIELD_LIMITS.photoData) return false;
  return (
    /^https?:\/\/\S+$/i.test(value) ||
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value)
  );
}

export function isValidExternalImageUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  return /^https?:\/\/\S+$/i.test(trimmed);
}

function isLikelyImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) return true;
  return /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(file.name);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível abrir esta imagem. Tente usar JPG ou PNG.'));
    img.src = src;
  });
}

function readAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo selecionado.'));
    reader.readAsDataURL(file);
  });
}

function renderToDataUrl(img: HTMLImageElement, maxWidth: number, maxHeight: number, quality: number): string {
  const w = img.naturalWidth || img.width || 1;
  const h = img.naturalHeight || img.height || 1;
  const ratio = Math.min(maxWidth / w, maxHeight / h, 1);
  const targetW = Math.max(1, Math.round(w * ratio));
  const targetH = Math.max(1, Math.round(h * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Navegador não suporta processamento de imagem.');

  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Redimensiona e comprime a foto do veículo no navegador para caber com folga
 * no limite de armazenamento da nuvem (sincronizado entre PC, Android e iOS).
 */
export async function compressVehiclePhoto(file: File): Promise<string> {
  if (!isLikelyImageFile(file)) {
    throw new Error('Escolha um arquivo de imagem válido (JPG, PNG ou WebP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('A imagem é muito grande (máximo 15 MB).');
  }

  let img: HTMLImageElement;
  const objectUrl = URL.createObjectURL(file);
  try {
    try {
      img = await loadImage(objectUrl);
    } catch {
      const dataUrl = await readAsDataURL(file);
      img = await loadImage(dataUrl);
    }

    const attempts: [number, number, number][] = [
      [720, 450, 0.78],
      [640, 400, 0.7],
      [560, 350, 0.62],
      [480, 300, 0.52],
      [380, 240, 0.45],
    ];

    for (const [w, h, q] of attempts) {
      const dataUrl = renderToDataUrl(img, w, h, q);
      if (dataUrl.length <= FIELD_LIMITS.photoData) {
        return dataUrl;
      }
    }

    throw new Error('Não foi possível comprimir a imagem o suficiente. Tente outra foto.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
