import { v2 as cloudinary, ConfigOptions } from "cloudinary";

// Define the configuration object with the ConfigOptions interface
const cloudinaryConfig: ConfigOptions = {
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true, // Recommended to always be true
};

// Apply the configuration
cloudinary.config(cloudinaryConfig);

/**
 * Note: If you have strictNullChecks enabled in tsconfig.json, 
 * you might need to handle the case where env variables are undefined:
 * cloud_name: process.env.CLOUDINARY_CLOUD_NAME || "",
 */

export default cloudinary;