import { Request } from 'express';
import multer, { StorageEngine, FileFilterCallback } from 'multer';
import path from 'path';

// 1. Configure storage with explicit types
const storage: StorageEngine = multer.diskStorage({
    destination: (
        req: Request, 
        file: Express.Multer.File, 
        cb: (error: Error | null, destination: string) => void
    ) => {
        cb(null, 'uploads/');
    },

    filename: (
        req: Request, 
        file: Express.Multer.File, 
        cb: (error: Error | null, filename: string) => void
    ) => {
        // Use path.extname if you want to be even safer with extensions
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, `${uniqueSuffix}-${file.originalname}`);
    }
});

// 2. Define the upload middleware with the expected fields
const upload = multer({ 
    storage,
    limits: {
        fileSize: 1024 * 1024 * 5 // Optional: 5MB limit for security
    }
}).fields([
    { name: 'attachedSellerContract', maxCount: 1 },
    { name: 'attachedBuyerContract',  maxCount: 1 },
    { name: 'authorityActFormPdf', maxCount: 1 }
]);

export default upload;