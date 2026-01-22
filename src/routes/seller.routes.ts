import express, { Router } from "express";
import * as sellerController from '../controllers/seller.controller';
import upload from '../middlewares/upload.middleware';

const router: Router = express.Router();

// --- Trash / Soft Delete Routes ---
router.patch('/:id/trash',      sellerController.trashSeller);
router.get('/trash',           sellerController.getTrashSellers);
router.patch('/:id/restore',    sellerController.restoreSeller);
router.delete('/:id/permanent', sellerController.deleteSeller);
router.delete('/trash/bulk',    sellerController.bulkDeleteSellers);

// --- Standard CRUD Routes ---
// Note: 'upload' is used here as middleware for multipart/form-data
router.post('/', upload,        sellerController.createSeller);
router.get('/',                 sellerController.getSellers);
router.get('/search',           sellerController.searchSellers);
router.get('/:id',              sellerController.getSeller);
router.put('/:id',              sellerController.updateSeller);
router.delete('/:id',           sellerController.deleteSeller);

export default router;