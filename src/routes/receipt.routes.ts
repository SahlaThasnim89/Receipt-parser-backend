import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { upload } from '../multer';
import {
  deleteReceipt,
  getReceipt,
  getReceipts,
  parseReceipt,
  saveReceipt,
} from '../controllers/receipt.controller';

const router = Router();

const parseLimiter = rateLimit({
  windowMs: 60_000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many parse requests. Wait a minute and try again.',
    });
  },
});

router.post('/api/receipts/parse', parseLimiter, upload.single('receipt'), parseReceipt);
router.post('/api/receipts', saveReceipt);
router.get('/api/receipts', getReceipts);
router.get('/api/receipts/:id', getReceipt);
router.delete('/api/receipts/:id', deleteReceipt);

export default router;
