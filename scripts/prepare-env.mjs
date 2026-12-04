#!/usr/bin/env node
/**
 * Chuẩn bị file môi trường cho máy dev (dùng chung bởi run.sh và run.bat):
 *  - tạo .env từ .env.example và apps/web/.env.local từ apps/web/.env.example nếu chưa có;
 *  - sinh JWT_ACCESS_SECRET và SEED_SUPER_ADMIN_PASSWORD ngẫu nhiên nếu đang để trống;
 *  - chuyển apps/web/.env.local cũ (gọi thẳng API :4000) sang rewrite cùng origin /api/v1.
 * Không ghi đè giá trị bạn đã đặt. Không gửi gì ra ngoài máy.
 */
import { randomBytes, randomInt } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const rootEnv = resolve(root, '.env');
const webEnv = resolve(root, 'apps/web/.env.local');

function ensureCopied(target, example) {
  if (existsSync(target)) return false;
  copyFileSync(example, target);
  console.log(`✔ Đã tạo ${target.slice(root.length + 1)} từ ${example.slice(root.length + 1)}`);
  return true;
}

function readVar(text, key) {
  const m = new RegExp(`^${key}=(.*)$`, 'm').exec(text);
  return m ? m[1].trim() : undefined;
}

function setVar(text, key, value) {
  const re = new RegExp(`^${key}=.*$`, 'm');
  return re.test(text)
    ? text.replace(re, `${key}=${value}`)
    : `${text.trimEnd()}\n${key}=${value}\n`;
}

/** Mật khẩu ngẫu nhiên đạt chính sách: ≥ 10 ký tự, đủ 4 nhóm ký tự. */
function strongPassword() {
  const pick = (chars) => chars[randomInt(chars.length)];
  const parts = [
    pick('ABCDEFGHJKLMNPQRSTUVWXYZ'),
    pick('abcdefghijkmnopqrstuvwxyz'),
    pick('23456789'),
    pick('!@%^*-_+.'),
    randomBytes(12).toString('base64url'),
  ];
  return parts.join('');
}

ensureCopied(rootEnv, resolve(root, '.env.example'));
ensureCopied(webEnv, resolve(root, 'apps/web/.env.example'));

let env = readFileSync(rootEnv, 'utf8');
let changed = false;

if (!readVar(env, 'JWT_ACCESS_SECRET')) {
  env = setVar(env, 'JWT_ACCESS_SECRET', randomBytes(48).toString('base64url'));
  changed = true;
  console.log('✔ Đã sinh JWT_ACCESS_SECRET ngẫu nhiên trong .env');
}

if (!readVar(env, 'SEED_SUPER_ADMIN_PASSWORD')) {
  const password = strongPassword();
  env = setVar(env, 'SEED_SUPER_ADMIN_PASSWORD', password);
  changed = true;
  console.log('');
  console.log('  Tài khoản SUPER_ADMIN (lưu trong .env, chỉ hiển thị lần này):');
  console.log(`    Email:    ${readVar(env, 'SEED_SUPER_ADMIN_EMAIL') ?? '(chưa đặt)'}`);
  console.log(`    Mật khẩu: ${password}`);
  console.log('');
}

if (changed) writeFileSync(rootEnv, env);

let web = readFileSync(webEnv, 'utf8');
const apiUrl = readVar(web, 'NEXT_PUBLIC_API_URL');
if (apiUrl && /^https?:\/\//.test(apiUrl)) {
  web = setVar(web, 'NEXT_PUBLIC_API_URL', '/api/v1');
  if (!readVar(web, 'API_INTERNAL_URL')) {
    web = setVar(web, 'API_INTERNAL_URL', apiUrl.replace(/\/api\/v1\/?$/, ''));
  }
  writeFileSync(webEnv, web);
  console.log(
    '✔ apps/web/.env.local: NEXT_PUBLIC_API_URL → /api/v1 (gọi API qua rewrite cùng origin)',
  );
}

const missing = ['SEED_SUPER_ADMIN_EMAIL', 'DATABASE_URL', 'REDIS_URL'].filter(
  (k) => !readVar(env, k),
);
if (missing.length) {
  console.error(`✘ .env thiếu giá trị: ${missing.join(', ')}`);
  process.exit(1);
}
