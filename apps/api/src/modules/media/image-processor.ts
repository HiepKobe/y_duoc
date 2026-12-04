import { createHash } from 'node:crypto';
import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';
import { Errors } from '../../common/errors/app-exception.js';

/** Định dạng nhận (kiểm tra theo magic bytes, không tin Content-Type/đuôi file). */
export const ALLOWED_IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp'] as const;
/** Kích thước biến thể (chiều rộng tối đa, px). */
export const IMAGE_VARIANTS = { thumb: 200, md: 600, lg: 1200 } as const;
/** Ảnh gốc được thu về tối đa cạnh này. */
const MAX_MAIN_EDGE = 2000;
/** Chặn "decompression bomb". */
const MAX_INPUT_PIXELS = 40_000_000;

export interface ProcessedImage {
  checksumSha256: string;
  main: { buffer: Buffer; width: number; height: number };
  variants: Record<keyof typeof IMAGE_VARIANTS, { buffer: Buffer; width: number; height: number }>;
}

/** Kiểm tra magic bytes và trả về mime thật. */
export async function detectImageMime(
  buffer: Buffer,
): Promise<(typeof ALLOWED_IMAGE_MIME)[number]> {
  const type = await fileTypeFromBuffer(buffer);
  const mime = type?.mime;
  if (!mime || !(ALLOWED_IMAGE_MIME as readonly string[]).includes(mime)) {
    throw Errors.unsupportedMedia('Chỉ nhận ảnh JPG, PNG hoặc WebP');
  }
  return mime as (typeof ALLOWED_IMAGE_MIME)[number];
}

async function toWebp(input: Buffer, maxWidth: number, maxHeight = maxWidth) {
  const { data, info } = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS })
    .rotate() // theo EXIF orientation, sau đó metadata bị loại bỏ (sharp mặc định không giữ EXIF/GPS)
    .resize({ width: maxWidth, height: maxHeight, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  return { buffer: data, width: info.width, height: info.height };
}

/** Kiểm tra, chuẩn hóa sang WebP, sinh biến thể. Ảnh hỏng → 415. */
export async function processImage(buffer: Buffer): Promise<ProcessedImage> {
  await detectImageMime(buffer);
  try {
    const meta = await sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
    if (!meta.width || !meta.height) throw new Error('no dimensions');
    const [main, thumb, md, lg] = await Promise.all([
      toWebp(buffer, MAX_MAIN_EDGE),
      toWebp(buffer, IMAGE_VARIANTS.thumb),
      toWebp(buffer, IMAGE_VARIANTS.md),
      toWebp(buffer, IMAGE_VARIANTS.lg),
    ]);
    return {
      checksumSha256: createHash('sha256').update(buffer).digest('hex'),
      main,
      variants: { thumb, md, lg },
    };
  } catch {
    throw Errors.unsupportedMedia('Không đọc được ảnh (file hỏng hoặc quá lớn)');
  }
}
