import express, { Router } from 'express';
import * as xeroController from '../controllers/xero.controller';

const router: Router = express.Router();

// --- OAuth Authentication ---
router.get('/xero/authorize', xeroController.authorize);
router.get('/auth/xero/callback', xeroController.callback);

// --- Xero Integration Logic ---
router.get('/xero/status', xeroController.getStatus);
router.post('/xero/create-invoice', xeroController.createInvoice);

export default router;