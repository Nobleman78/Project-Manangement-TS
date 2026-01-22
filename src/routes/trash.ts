import express, { Router } from 'express';
// Use import * as to handle the controller exports correctly in TS
import * as TrashController from '../controllers/trashController';

const router: Router = express.Router();

// --- Trash Management Routes ---
router.get('/trash', TrashController.getTrashBin);

// Restoration
router.post('/trash/bulk/restore', TrashController.bulkRestoreTrash);

// Deletion
router.delete('/trash/bulk', TrashController.bulkDeleteTrash);
router.delete('/trash/permanent', TrashController.permanentDeleteTrash);
router.delete('/trash/empty', TrashController.permanentDeleteTrash);
router.delete('/trash/emptyall', TrashController.emptyAllTrash);

export default router;