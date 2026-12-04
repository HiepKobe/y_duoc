import { createReadStream } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, normalize, resolve, sep } from 'node:path';
import type { Readable } from 'node:stream';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { API_PREFIX } from '@yduoc/shared';
import type { AppEnv } from '../config/env.js';

/** Lưu file qua interface để đổi sang S3 mà không sửa nghiệp vụ (SYSTEM_ARCHITECTURE §6). */
export abstract class StorageService {
  abstract put(key: string, body: Buffer, opts: { contentType: string }): Promise<void>;
  abstract delete(key: string): Promise<void>;
  abstract getPublicUrl(key: string): string;
  abstract read(key: string): Readable;
}

/** Thư mục upload tuyệt đối (tương đối thì tính từ apps/api). */
export function resolveUploadDir(uploadDir: string): string {
  return isAbsolute(uploadDir) ? uploadDir : resolve(import.meta.dirname, '../..', uploadDir);
}

@Injectable()
export class LocalStorageService extends StorageService {
  readonly root: string;

  constructor(config: ConfigService<AppEnv, true>) {
    super();
    this.root = resolveUploadDir(config.get('UPLOAD_DIR', { infer: true }));
  }

  private pathOf(key: string): string {
    const full = resolve(this.root, normalize(key));
    // Chặn path traversal: key phải nằm trong thư mục gốc.
    if (!full.startsWith(this.root + sep)) throw new Error(`Storage key không hợp lệ: ${key}`);
    return full;
  }

  async put(key: string, body: Buffer): Promise<void> {
    const path = this.pathOf(key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body, { flag: 'wx' });
  }

  async delete(key: string): Promise<void> {
    await rm(this.pathOf(key), { force: true });
  }

  read(key: string): Readable {
    return createReadStream(this.pathOf(key));
  }

  getPublicUrl(key: string): string {
    return `/${API_PREFIX}/media/${key}`;
  }
}
