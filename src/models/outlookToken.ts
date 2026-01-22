import mongoose, { Schema, Document, Model } from 'mongoose';

// 1. Interface for the Document (Instance properties and methods)
export interface IOutlookToken extends Document {
  email: string;
  refreshToken: string;
  accessToken?: string;
  tokenExpiry?: Date;
  isActive: boolean;
  lastUsed: Date;
  createdAt: Date;
  updatedAt: Date;
  // Instance Method
  updateLastUsed(): Promise<IOutlookToken>;
}

// 2. Interface for the Model (Static methods)
interface IOutlookTokenModel extends Model<IOutlookToken> {
  saveToken(
    email: string,
    refreshToken: string,
    accessToken: string,
    expiresIn: number
  ): Promise<IOutlookToken>;
  getActiveToken(email: string): Promise<IOutlookToken | null>;
}

// 3. Schema Definition
const outlookTokenSchema = new Schema<IOutlookToken, IOutlookTokenModel>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    refreshToken: {
      type: String,
      required: true,
    },
    accessToken: {
      type: String,
    },
    tokenExpiry: {
      type: Date,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastUsed: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// 4. Static Methods
outlookTokenSchema.statics.saveToken = async function (
  email: string,
  refreshToken: string,
  accessToken: string,
  expiresIn: number
) {
  const tokenExpiry = new Date(Date.now() + expiresIn * 1000);

  return await this.findOneAndUpdate(
    { email },
    {
      refreshToken,
      accessToken,
      tokenExpiry,
      isActive: true,
      lastUsed: new Date(),
    },
    { upsert: true, new: true }
  );
};

outlookTokenSchema.statics.getActiveToken = async function (email: string) {
  return await this.findOne({ email, isActive: true });
};

// 5. Instance Methods
outlookTokenSchema.methods.updateLastUsed = async function () {
  this.lastUsed = new Date();
  return await this.save();
};

// 6. Model Export
const OutlookToken = mongoose.model<IOutlookToken, IOutlookTokenModel>(
  "OutlookToken",
  outlookTokenSchema
);

export default OutlookToken;