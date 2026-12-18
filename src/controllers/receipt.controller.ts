import { RequestHandler } from 'express';
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import db from '../db';
import { receiptsDir } from '../config';
import { extensionForMimeType, isSupportedImage } from '../multer';
import { ParsedReceipt, parseReceiptWithLLM } from '../services/llmService';
import { listReceiptsQuerySchema, saveReceiptSchema } from '../validation';

interface ReceiptRow {
  id: number;
  merchant: string;
  date: string;
  currency: string | null;
  total: number;
  items: string;
  image_path: string | null;
  created_at: string;
}

function serializeReceipt(row: ReceiptRow) {
  let items: unknown[] = [];

  try {
    const parsed: unknown = JSON.parse(row.items);
    if (Array.isArray(parsed)) {
      items = parsed;
    }
  } catch {
    items = [];
  }

  return { ...row, items };
}

const insertReceipt = db.prepare(`
  INSERT INTO receipts (merchant, date, currency, total, items, image_path)
  VALUES (?, ?, ?, ?, ?, ?)
`);
const selectReceiptById = db.prepare('SELECT * FROM receipts WHERE id = ?');
const deleteReceiptById = db.prepare('DELETE FROM receipts WHERE id = ?');
const countReceipts = db.prepare('SELECT COUNT(*) AS count FROM receipts');
const listReceipts = db.prepare(`
  SELECT * FROM receipts ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?
`);

function parseId(value: string | string[]): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) {
    return null;
  }

  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export const parseReceipt: RequestHandler = async (req, res) => {
  const file = req.file;

  if (!file) {
    return res.status(400).json({
      success: false,
      message: 'No file uploaded. Send the receipt image in a multipart field named "receipt".',
    });
  }

  if (!isSupportedImage(file.buffer)) {
    return res.status(400).json({
      success: false,
      message: 'File content is not a valid JPEG or PNG image.',
    });
  }

  let parsed: ParsedReceipt;

  try {
    parsed = await parseReceiptWithLLM(file.buffer, file.mimetype);
  } catch (error) {
    const notConfigured = error instanceof Error && error.message.includes('GEMINI_API_KEY');

    if (!notConfigured) {
      console.error('Receipt parsing failed:', error);
    }

    return res.status(notConfigured ? 503 : 502).json({
      success: false,
      message: notConfigured
        ? 'Receipt parsing is not configured. Set GEMINI_API_KEY and restart the server.'
        : 'Receipt parsing failed. Try again with a clearer photo.',
    });
  }

  // Persist the image only after parsing succeeds so failed parses leave no orphan files.
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${extensionForMimeType(
    file.mimetype
  )}`;

  await fs.mkdir(receiptsDir, { recursive: true });
  await fs.writeFile(path.join(receiptsDir, filename), file.buffer);

  return res.status(200).json({
    success: true,
    data: parsed,
    image_path: `/uploads/receipts/${filename}`,
  });
};

export const saveReceipt: RequestHandler = (req, res) => {
  const input = saveReceiptSchema.parse(req.body);

  const result = insertReceipt.run(
    input.merchant,
    input.date,
    input.currency ?? null,
    input.total,
    JSON.stringify(input.items),
    input.image_path ?? null
  );

  const row = selectReceiptById.get(result.lastInsertRowid) as ReceiptRow;

  return res.status(201).json({ success: true, data: serializeReceipt(row) });
};

export const getReceipts: RequestHandler = (req, res) => {
  const { page, limit } = listReceiptsQuerySchema.parse(req.query);
  const offset = (page - 1) * limit;

  const rows = listReceipts.all(limit, offset) as ReceiptRow[];
  const { count } = countReceipts.get() as { count: number };

  return res.json({
    success: true,
    data: rows.map(serializeReceipt),
    pagination: {
      page,
      limit,
      total: count,
      total_pages: Math.max(1, Math.ceil(count / limit)),
    },
  });
};

export const getReceipt: RequestHandler = (req, res) => {
  const id = parseId(req.params.id);

  if (id === null) {
    return res.status(400).json({ success: false, message: 'Receipt id must be a positive integer.' });
  }

  const row = selectReceiptById.get(id) as ReceiptRow | undefined;

  if (!row) {
    return res.status(404).json({ success: false, message: 'Receipt not found.' });
  }

  return res.json({ success: true, data: serializeReceipt(row) });
};

export const deleteReceipt: RequestHandler = async (req, res) => {
  const id = parseId(req.params.id);

  if (id === null) {
    return res.status(400).json({ success: false, message: 'Receipt id must be a positive integer.' });
  }

  const row = selectReceiptById.get(id) as ReceiptRow | undefined;

  if (!row) {
    return res.status(404).json({ success: false, message: 'Receipt not found.' });
  }

  deleteReceiptById.run(id);

  if (row.image_path) {
    const filename = path.basename(row.image_path);
    await fs.unlink(path.join(receiptsDir, filename)).catch(() => undefined);
  }

  return res.json({ success: true, message: 'Receipt deleted.' });
};
