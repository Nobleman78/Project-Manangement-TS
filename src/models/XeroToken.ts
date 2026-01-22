import mongoose, { Schema, Document, Model } from 'mongoose';

// 1. Define an interface representing a document in MongoDB
export interface IXeroToken extends Document {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
  tenantId: string;
  tenantName?: string;
  idToken?: string;
  updatedAt: Date;
}

// 2. Create the Schema corresponding to the document interface
const XeroTokenSchema: Schema<IXeroToken> = new Schema({
  accessToken: {
    type: String,
    required: true,
  },
  refreshToken: {
    type: String,
    required: true,
  },
  expiresAt: {
    type: Date,
    required: true,
  },
  tenantId: {
    type: String,
    required: true,
  },
  tenantName: {
    type: String,
  },
  idToken: {
    type: String,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

// 3. Export the model
// Use a type guard to prevent re-defining the model during hot-reloads (common in Next.js/Nodemon)
const XeroToken: Model<IXeroToken> = mongoose.models.XeroToken || mongoose.model<IXeroToken>('XeroToken', XeroTokenSchema);

export default XeroToken;