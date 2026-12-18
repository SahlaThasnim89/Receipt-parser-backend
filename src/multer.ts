import multer from 'multer';
import { Request } from 'express';
import fs from 'fs';
import { config, receiptsDir } from './config';

fs.mkdirSync(receiptsDir, { recursive: true });

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png']);

const EXTENSION_BY_MIME_TYPE: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
};

const fileFilter = (
  _req: Request,
  file: Express.Multer.File,
  callback: multer.FileFilterCallback
) => {
  if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
    callback(null, true);
    return;
  }

  callback(new Error('Invalid file type. Only JPEG and PNG images are allowed.'));
};

// Keep the image in memory so it is only written to disk after parsing succeeds.
export const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: { fileSize: config.maxUploadBytes },
});

export function extensionForMimeType(mimeType: string): string {
  return EXTENSION_BY_MIME_TYPE[mimeType] ?? '.jpg';
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * Multer only checks the client-provided MIME type, so verify the actual file
 * signature before handing the buffer to the model or serving it back.
 */
export function isSupportedImage(buffer: Buffer): boolean {
  const isJpeg = buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng = buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_SIGNATURE);
  return isJpeg || isPng;
}
