import express, { Router } from 'express';
// Use import * as to pull in all controller functions
import * as dashboardController from '../controllers/dashboardController';

const router: Router = express.Router();

router.get('/summary', dashboardController.getDashboardSummary);
router.get('/historical', dashboardController.getHistoricalData);
router.get('/progress', dashboardController.getProgressChartData);

export default router;