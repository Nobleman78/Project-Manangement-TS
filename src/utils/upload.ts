import { v2 as cloudinary, UploadApiResponse, UploadApiErrorResponse } from "cloudinary";

/**
 * Uploads an image to Cloudinary
 * @param imagePath - Path to the file or a base64 string
 * @returns Promise containing the Cloudinary upload response
 */
export async function uploadImage(imagePath: string): Promise<UploadApiResponse> {
    try {
        const result = await cloudinary.uploader.upload(imagePath, {
            folder: "uploads",
            resource_type: "auto",
        });

        console.log("Upload successful:", result.secure_url);
        return result;
    } catch (error) {
        // In TS, we cast the error to the Cloudinary specific error type if possible
        const uploadError = error as UploadApiErrorResponse;
        console.error("Upload failed:", uploadError.message || uploadError);
        throw uploadError;
    }
}

/**
 * Generates a transformed URL string
 * @param publicId - The public ID of the uploaded resource
 */
export function getTransformedUrl(publicId: string): string {
    return cloudinary.url(publicId, {
        width: 300,
        height: 200,
        crop: "fill",
        quality: "auto",
        format: "auto",
    });
}