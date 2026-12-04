import sharp from 'sharp';
import { detectImageMime, processImage } from './image-processor.js';

const image = (format: 'png' | 'jpeg' | 'webp' | 'gif', w = 1600, h = 900) =>
  sharp({ create: { width: w, height: h, channels: 3, background: '#1565c0' } })
    .toFormat(format)
    .toBuffer();

describe('image-processor', () => {
  it.each(['png', 'jpeg', 'webp'] as const)('nhận %s theo magic bytes', async (format) => {
    await expect(detectImageMime(await image(format, 10, 10))).resolves.toMatch(/^image\//);
  });

  it('từ chối GIF, SVG, file text đổi đuôi', async () => {
    await expect(detectImageMime(await image('gif', 10, 10))).rejects.toMatchObject({
      code: 'UNSUPPORTED_MEDIA_TYPE',
    });
    await expect(
      detectImageMime(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')),
    ).rejects.toMatchObject({
      code: 'UNSUPPORTED_MEDIA_TYPE',
    });
    await expect(detectImageMime(Buffer.from('<?php echo 1;'))).rejects.toMatchObject({
      code: 'UNSUPPORTED_MEDIA_TYPE',
    });
  });

  it('PNG giả (đúng header, nội dung hỏng) → 415', async () => {
    const png = await image('png', 10, 10);
    await expect(
      processImage(Buffer.concat([png.subarray(0, 16), Buffer.alloc(64)])),
    ).rejects.toMatchObject({
      code: 'UNSUPPORTED_MEDIA_TYPE',
    });
  });

  it('sinh WebP + biến thể, không phóng to ảnh nhỏ', async () => {
    const out = await processImage(await image('jpeg'));
    expect(out.main.width).toBe(1600);
    expect(out.variants.thumb.width).toBe(200);
    expect(out.variants.md.width).toBe(600);
    expect(out.variants.lg.width).toBe(1200);
    expect((await sharp(out.variants.md.buffer).metadata()).format).toBe('webp');
    expect(out.checksumSha256).toMatch(/^[0-9a-f]{64}$/);

    const small = await processImage(await image('png', 150, 100));
    expect(small.variants.lg.width).toBe(150);
  });
});
