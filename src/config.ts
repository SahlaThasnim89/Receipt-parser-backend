import path from 'path';
import 'dotenv/config';

const cwd = process.cwd();

function resolveFromCwd(value: string | undefined, fallback: string): string {
  return value ? path.resolve(cwd, value) : fallback;
}

const port = Number(process.env.PORT ?? 8080);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`PORT must be an integer between 1 and 65535, received "${process.env.PORT}".`);
}

export const config = {
  port,
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() ?? '',
  geminiModel: process.env.GEMINI_MODEL?.trim() || 'googleai/gemini-2.0-flash-lite',
  databasePath:
    process.env.DATABASE_PATH === ':memory:'
      ? ':memory:'
      : resolveFromCwd(process.env.DATABASE_PATH, path.join(cwd, 'data', 'receipts.db')),
  uploadRoot: resolveFromCwd(process.env.UPLOAD_ROOT, path.join(cwd, 'uploads')),
  corsOrigins: process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',')
        .map((origin) => origin.trim())
        .filter(Boolean)
    : undefined,
  maxUploadBytes: 5 * 1024 * 1024,
};

export const receiptsDir = path.join(config.uploadRoot, 'receipts');
