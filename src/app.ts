import express, { ErrorRequestHandler, RequestHandler } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import multer from 'multer';
import { ZodError } from 'zod';
import { config } from './config';
import router from './routes/receipt.routes';

export const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors(config.corsOrigins ? { origin: config.corsOrigins } : undefined));
app.use(express.json({ limit: '1mb' }));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

app.get('/', (_req, res) => {
  res.json({
    name: 'Receipt Parser API',
    endpoints: {
      parse: 'POST /api/receipts/parse (multipart field "receipt")',
      save: 'POST /api/receipts',
      list: 'GET /api/receipts?page=1&limit=20',
      get: 'GET /api/receipts/:id',
      delete: 'DELETE /api/receipts/:id',
    },
  });
});

app.use('/uploads', express.static(config.uploadRoot, { index: false, maxAge: '1h' }));

app.use(router);

const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ success: false, message: 'Route not found.' });
};

app.use(notFound);

const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  if (error instanceof multer.MulterError) {
    const message =
      error.code === 'LIMIT_FILE_SIZE'
        ? `File is too large. Maximum size is ${config.maxUploadBytes / (1024 * 1024)} MB.`
        : error.message;

    res.status(400).json({ success: false, message });
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: 'Validation failed.',
      issues: error.issues.map((issue) => ({
        path: issue.path.map(String).join('.'),
        message: issue.message,
      })),
    });
    return;
  }

  if (error instanceof Error && error.message.startsWith('Invalid file type')) {
    res.status(400).json({ success: false, message: error.message });
    return;
  }

  if (error instanceof SyntaxError && 'status' in error && error.status === 400) {
    res.status(400).json({ success: false, message: 'Malformed JSON body.' });
    return;
  }

  console.error(error);
  res.status(500).json({ success: false, message: 'An internal server error occurred.' });
};

app.use(errorHandler);

if (require.main === module) {
  app.listen(config.port, () => {
    console.log(`Receipt Parser API listening on http://localhost:${config.port}`);

    if (!config.geminiApiKey) {
      console.warn(
        'GEMINI_API_KEY is not set. POST /api/receipts/parse will return 503 until it is configured.'
      );
    }
  });
}
