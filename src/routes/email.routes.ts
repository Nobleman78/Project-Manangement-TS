import express, { Router } from "express";
import * as emailController from "../controllers/email.controller";

const router: Router = express.Router();

// OAuth flow
router.get("/outlook/auth", emailController.outlookAuthRedirect);
router.get("/oauth2/outlook/callback", emailController.outlookAuthCallback);

// Status check
router.get("/outlook/status", emailController.outlookConnectionStatus);

// Send email with PDF attachment
// Note: Middleware like Multer works perfectly here
router.post(
  "/outlook/send",
  emailController.uploadMiddleware,
  emailController.sendOutlookEmail
);

export default router;