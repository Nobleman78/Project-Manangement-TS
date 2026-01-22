import mongoose, { Schema, Document, Model } from "mongoose";

// --- Sub-interfaces ---

export interface IContact {
  name: string;
  email: string;
  phoneNumber: string;
  isPrimary?: boolean;
}

export interface IBulkHandlerCredential {
  handlerName: "Viterra" | "Graincorp" | "GrainFlow" | "Tports" | "CBH" | "Louis Dreyfus";
  identifier?: string;
  password?: string;
}

// --- Main Interface ---

export interface ISeller extends Document {
  legalName: string;
  abn?: string;
  additionalNgrs: string[];
  accountNumber?: string;
  email?: string;
  authorityToAct?: string;
  address?: string;
  mainNgr?: string;
  contactName: IContact[];
  phoneNumber?: string;
  locationZone: string[];
  authorityActFormPdf?: string;
  bulkHandlerCredentials: IBulkHandlerCredential[];
  isDeleted: boolean;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

// --- Schemas ---

const contactSchema = new Schema<IContact>(
  {
    name: { type: String, required: true },
    email: { type: String, required: true },
    phoneNumber: { type: String, required: true },
    isPrimary: { type: Boolean },
  },
  { _id: false }
);

const sellerSchema = new Schema<ISeller>(
  {
    legalName: { type: String, required: true },
    abn: { type: String },
    additionalNgrs: { type: [String] },
    accountNumber: { type: String },
    email: { type: String },
    authorityToAct: { type: String },
    address: { type: String },
    mainNgr: { type: String },
    contactName: [contactSchema],
    phoneNumber: { type: String },
    locationZone: {
      type: [String],
      default: [],
    },
    authorityActFormPdf: {
      type: String,
    },
    bulkHandlerCredentials: [
      {
        handlerName: {
          type: String,
          enum: ["Viterra", "Graincorp", "GrainFlow", "Tports", "CBH", "Louis Dreyfus"],
          required: true,
        },
        identifier: String,
        password: String,
      },
    ],
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date },
  },
  { timestamps: true }
);

const Seller: Model<ISeller> = mongoose.model<ISeller>("Seller", sellerSchema);

export default Seller;