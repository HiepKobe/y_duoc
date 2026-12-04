import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/** Nạp .env ở root monorepo cho script CLI (không ghi đè biến đã có). */
export function loadRootEnv(): void {
  const file = resolve(import.meta.dirname, '../../../../../.env');
  if (existsSync(file)) process.loadEnvFile(file);
}

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`Thiếu biến môi trường ${name}`);
    process.exit(1);
  }
  return value;
}
