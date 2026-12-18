import { z } from 'zod';

const amount = z.number().finite().nonnegative();

export const receiptItemSchema = z.object({
  name: z.string().trim().min(1, 'Item name is required').max(200),
  amount,
});

export const saveReceiptSchema = z.object({
  merchant: z.string().trim().min(1, 'Merchant is required').max(200),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must use the YYYY-MM-DD format'),
  currency: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/, 'currency must be a 3-letter ISO 4217 code')
    .transform((value) => value.toUpperCase())
    .optional(),
  total: amount,
  items: z.array(receiptItemSchema).max(200).default([]),
  image_path: z
    .string()
    .regex(
      /^\/uploads\/receipts\/[A-Za-z0-9._-]+$/,
      'image_path must point to a previously uploaded receipt image'
    )
    .optional(),
});

export const listReceiptsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
