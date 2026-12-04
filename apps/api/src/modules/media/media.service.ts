import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, count, eq, isNull, or } from 'drizzle-orm';
import { v4 as uuidv4 } from 'uuid';
import { AuditService } from '../../audit/audit.service.js';
import { requestContext } from '../../common/context/request-context.js';
import { Errors } from '../../common/errors/app-exception.js';
import type { AppEnv } from '../../config/env.js';
import { InjectDb, type Db } from '../../database/database.module.js';
import {
  articles,
  categories,
  mediaFiles,
  productImages,
  type MediaVariant,
} from '../../database/schema/index.js';
import { StorageService } from '../../storage/storage.service.js';
import { processImage } from './image-processor.js';

export const MAX_FILES_PER_UPLOAD = 10;
const RESOURCE = 'media';

export interface UploadedImage {
  buffer: Buffer;
  originalname: string;
  size: number;
}

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);

  constructor(
    @InjectDb() private readonly db: Db,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly config: ConfigService<AppEnv, true>,
  ) {}

  get maxFileBytes(): number {
    return this.config.get('MEDIA_MAX_FILE_MB', { infer: true }) * 1024 * 1024;
  }

  view(row: typeof mediaFiles.$inferSelect) {
    return {
      id: row.id,
      url: this.storage.getPublicUrl(row.storageKey),
      width: row.width,
      height: row.height,
      mimeType: row.mimeType,
      sizeBytes: row.sizeBytes,
      originalName: row.originalName,
      variants: Object.fromEntries(
        Object.entries(row.variants).map(([name, v]) => [name, this.storage.getPublicUrl(v.key)]),
      ),
      createdAt: row.createdAt,
    };
  }

  async upload(files: UploadedImage[]) {
    if (!files.length)
      throw Errors.validation([{ field: 'files', code: 'required', message: 'Chưa chọn file' }]);
    if (files.length > MAX_FILES_PER_UPLOAD) {
      throw Errors.validation([
        {
          field: 'files',
          code: 'too_many',
          message: `Tối đa ${MAX_FILES_PER_UPLOAD} file mỗi lần`,
        },
      ]);
    }
    for (const f of files) {
      if (f.size > this.maxFileBytes)
        throw Errors.payloadTooLarge(`File "${f.originalname}" vượt quá giới hạn dung lượng`);
    }
    // Xử lý tuần tự để giới hạn bộ nhớ (sharp đã dùng nhiều luồng bên trong).
    const results = [];
    for (const file of files) results.push(await this.uploadOne(file));
    return results;
  }

  private async uploadOne(file: UploadedImage) {
    const image = await processImage(file.buffer);
    // Cùng nội dung đã có → dùng lại (tránh trùng file).
    const [existing] = await this.db
      .select()
      .from(mediaFiles)
      .where(and(eq(mediaFiles.checksumSha256, image.checksumSha256), isNull(mediaFiles.deletedAt)))
      .limit(1);
    if (existing) return this.view(existing);

    const now = new Date();
    const dir = `images/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    const name = uuidv4();
    const mainKey = `${dir}/${name}.webp`;
    const variants: Record<string, MediaVariant> = {};
    const written: string[] = [];
    try {
      await this.storage.put(mainKey, image.main.buffer, { contentType: 'image/webp' });
      written.push(mainKey);
      for (const [variant, data] of Object.entries(image.variants)) {
        const key = `${dir}/${name}-${variant}.webp`;
        await this.storage.put(key, data.buffer, { contentType: 'image/webp' });
        written.push(key);
        variants[variant] = { key, width: data.width, height: data.height };
      }
      return await this.db.transaction(async (tx) => {
        const [row] = await tx
          .insert(mediaFiles)
          .values({
            storageKey: mainKey,
            variants,
            mimeType: 'image/webp',
            sizeBytes: image.main.buffer.length,
            width: image.main.width,
            height: image.main.height,
            checksumSha256: image.checksumSha256,
            // Tên gốc chỉ để hiển thị trong admin; không dùng làm đường dẫn.
            originalName: file.originalname.slice(0, 255),
            uploadedBy: requestContext.actorId(),
          })
          .returning();
        const created = row as typeof mediaFiles.$inferSelect;
        await this.audit.record(tx, {
          action: 'MEDIA_UPLOAD',
          resourceType: RESOURCE,
          resourceId: created.id,
          after: { storageKey: created.storageKey, sizeBytes: created.sizeBytes },
        });
        return this.view(created);
      });
    } catch (err) {
      await Promise.all(written.map((k) => this.storage.delete(k).catch(() => undefined)));
      throw err;
    }
  }

  /** Số nơi đang dùng ảnh. */
  async usage(id: string): Promise<number> {
    const [[images], [cats], [arts]] = await Promise.all([
      this.db.select({ n: count() }).from(productImages).where(eq(productImages.mediaId, id)),
      this.db
        .select({ n: count() })
        .from(categories)
        .where(and(eq(categories.imageMediaId, id), isNull(categories.deletedAt))),
      this.db
        .select({ n: count() })
        .from(articles)
        .where(
          and(
            or(eq(articles.coverMediaId, id), eq(articles.ogImageMediaId, id)),
            isNull(articles.deletedAt),
          ),
        ),
    ]);
    return (images?.n ?? 0) + (cats?.n ?? 0) + (arts?.n ?? 0);
  }

  /** Xóa mềm (file vật lý được giữ để có thể khôi phục; dọn dẹp định kỳ ở GĐ sau). */
  async remove(id: string): Promise<void> {
    const [row] = await this.db
      .select()
      .from(mediaFiles)
      .where(and(eq(mediaFiles.id, id), isNull(mediaFiles.deletedAt)))
      .limit(1);
    if (!row) throw Errors.notFound('Ảnh');
    const used = await this.usage(id);
    if (used > 0) throw Errors.referenceConflict(`Ảnh đang được dùng ở ${used} nơi`);
    await this.db.transaction(async (tx) => {
      await tx.update(mediaFiles).set({ deletedAt: new Date() }).where(eq(mediaFiles.id, id));
      await this.audit.record(tx, {
        action: 'MEDIA_DELETE',
        resourceType: RESOURCE,
        resourceId: id,
        before: { storageKey: row.storageKey },
      });
    });
    this.logger.log(`Media ${id} soft-deleted`);
  }
}
