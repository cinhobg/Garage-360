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

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível ler esta imagem.'));
    img.src = src;
  });
}

function renderToDataUrl(img: HTMLImageElement, maxWidth: number, maxHeight: number, quality: number): string {
  const ratio = Math.min(maxWidth / img.width, maxHeight / img.height, 1);
  const targetW = Math.max(1, Math.round(img.width * ratio));
  const targetH = Math.max(1, Math.round(img.height * ratio));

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
  if (!file.type.startsWith('image/')) {
    throw new Error('Escolha um arquivo de imagem (JPG, PNG ou WebP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('A imagem é muito grande (máximo 15 MB).');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);

    const attempts: [number, number, number][] = [
      [720, 450, 0.78],
      [640, 400, 0.7],
      [560, 350, 0.62],
      [480, 300, 0.55],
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
