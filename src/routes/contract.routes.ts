import express, { Router } from 'express';
// Use import instead of require for TypeScript type-safety
import * as contractController from "../controllers/contract.controller";

const router: Router = express.Router();

// --- Trash Management ---
router.get("/trash", contractController.getDeletedContracts);
router.patch("/:id/trash", contractController.softDeleteContract);
router.patch("/:id/restore", contractController.restoreContract);
router.delete("/:id/permanent", contractController.hardDeleteContract);

// --- Bulk Operations ---
router.put('/bulk-update-status', contractController.bulkUpdateContractStatus);

// --- Standard CRUD & Utilities ---
router.get("/next-number", contractController.getNextContractNumber);
router.post("/", contractController.createContract);
router.get("/", contractController.getAllContracts);
router.get("/:id", contractController.getContractById);
router.put("/:id", contractController.updateContract);
router.delete("/:id", contractController.deleteContract);

export default router;