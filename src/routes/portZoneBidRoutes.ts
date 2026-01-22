import express, { Router } from "express";
// Use import instead of require for TypeScript consistency
import * as portZoneBidController from '../controllers/portZoneBidController';

const router: Router = express.Router();

router.post('/', portZoneBidController.createOrUpdatePortZoneBid);
router.get('/', portZoneBidController.getPortZoneBids);
router.get('/:id', portZoneBidController.getPortZoneBid);
router.delete('/:id', portZoneBidController.deletePortZoneBid);

// CSV Export route
router.get('/export', portZoneBidController.exportPortZoneBidsCSV);

export default router;