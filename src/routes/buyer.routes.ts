import express, { Router } from 'express';
import * as c from '../controllers/buyer.controller';

const router: Router = express.Router();

// Trash & Recovery Routes
router.patch('/:id/trash', c.trashBuyer);
router.get('/trash', c.getTrashBuyers);
router.patch('/:id/restore', c.restoreBuyer);
router.delete('/:id/permanent', c.deleteBuyerPermanent);
router.delete('/trash/bulk', c.bulkDeleteBuyers);

// Standard CRUD Routes
router.post('/', c.createBuyer);
router.get('/', c.getBuyers);
router.get('/search', c.searchBuyers);
router.get('/:id', c.getBuyer);
router.put('/:id', c.updateBuyer);
router.delete('/:id', c.deleteBuyer);

export default router;