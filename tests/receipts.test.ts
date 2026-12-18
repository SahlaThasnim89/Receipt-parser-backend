import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';

// Point the app at an isolated in-memory database and temporary upload folder.
process.env.DATABASE_PATH = ':memory:';
process.env.GEMINI_API_KEY = '';
process.env.UPLOAD_ROOT = path.join(os.tmpdir(), `receipt-parser-tests-${process.pid}`);

let app: import('express').Express;
let receiptId: number;

before(async () => {
  ({ app } = await import('../src/app'));
});

after(() => {
  fs.rmSync(process.env.UPLOAD_ROOT as string, { recursive: true, force: true });
});

const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

test('GET /health reports ok', async () => {
  const response = await request(app).get('/health');

  assert.equal(response.status, 200);
  assert.equal(response.body.status, 'ok');
});

test('GET / describes the API', async () => {
  const response = await request(app).get('/');

  assert.equal(response.status, 200);
  assert.equal(response.body.name, 'Receipt Parser API');
});

test('POST /api/receipts rejects invalid payloads', async () => {
  const response = await request(app)
    .post('/api/receipts')
    .send({ merchant: '', date: '18-12-2025', total: -1, items: [{ name: 'x', amount: 'free' }] });

  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
  assert.equal(response.body.message, 'Validation failed.');
  assert.ok(Array.isArray(response.body.issues));
});

test('GET /api/receipts rejects out-of-range pagination', async () => {
  const response = await request(app).get('/api/receipts?limit=1000');

  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
});

test('POST /api/receipts creates a receipt and serializes its items', async () => {
  const response = await request(app)
    .post('/api/receipts')
    .send({
      merchant: 'Corner Shop',
      date: '2025-12-18',
      currency: 'usd',
      total: 12.5,
      items: [
        { name: 'Milk', amount: 3.5 },
        { name: 'Bread', amount: 9 },
      ],
      image_path: '/uploads/receipts/example.png',
    });

  assert.equal(response.status, 201);
  assert.equal(response.body.success, true);
  assert.equal(response.body.data.merchant, 'Corner Shop');
  assert.equal(response.body.data.currency, 'USD');
  assert.deepEqual(
    response.body.data.items.map((item: { name: string }) => item.name),
    ['Milk', 'Bread']
  );

  receiptId = response.body.data.id;
});

test('GET /api/receipts lists receipts with pagination metadata', async () => {
  const response = await request(app).get('/api/receipts');

  assert.equal(response.status, 200);
  assert.equal(response.body.data.length, 1);
  assert.deepEqual(response.body.pagination, {
    page: 1,
    limit: 20,
    total: 1,
    total_pages: 1,
  });
});

test('GET /api/receipts/:id returns a single receipt', async () => {
  const response = await request(app).get(`/api/receipts/${receiptId}`);

  assert.equal(response.status, 200);
  assert.equal(response.body.data.id, receiptId);
});

test('GET /api/receipts/:id rejects malformed ids', async () => {
  const response = await request(app).get('/api/receipts/not-a-number');

  assert.equal(response.status, 400);
});

test('POST /api/receipts/parse rejects non-image uploads', async () => {
  const response = await request(app)
    .post('/api/receipts/parse')
    .attach('receipt', Buffer.from('hello'), { filename: 'note.txt', contentType: 'text/plain' });

  assert.equal(response.status, 400);
  assert.match(response.body.message, /Invalid file type/);
});

test('POST /api/receipts/parse rejects spoofed image uploads', async () => {
  const response = await request(app)
    .post('/api/receipts/parse')
    .attach('receipt', Buffer.from('definitely not a png'), {
      filename: 'fake.png',
      contentType: 'image/png',
    });

  assert.equal(response.status, 400);
  assert.match(response.body.message, /not a valid JPEG or PNG/i);
});

test('POST /api/receipts/parse returns 503 when Gemini is not configured', async () => {
  const response = await request(app)
    .post('/api/receipts/parse')
    .attach('receipt', ONE_PIXEL_PNG, { filename: 'receipt.png', contentType: 'image/png' });

  assert.equal(response.status, 503);
  assert.match(response.body.message, /GEMINI_API_KEY/);
});

test('DELETE /api/receipts/:id removes the receipt', async () => {
  const deleted = await request(app).delete(`/api/receipts/${receiptId}`);

  assert.equal(deleted.status, 200);
  assert.equal(deleted.body.success, true);

  const missing = await request(app).get(`/api/receipts/${receiptId}`);

  assert.equal(missing.status, 404);
});
