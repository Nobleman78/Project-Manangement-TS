import mongoose, { Schema, Document, Model } from 'mongoose';

// 1. Define interface for the sub-document (Contact)
interface IContact {
    name: string;
    email: string;
    phoneNumber: string;
    isPrimary?: boolean;
}

// 2. Define interface for the main Buyer document
export interface IBuyer extends Document {
    name: string;
    abn?: string;
    email?: string;
    accountNumber?: string;
    officeAddress?: string;
    phoneNumber?: string;
    contacts: IContact[];
    isDeleted: boolean;
    deletedAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}

// 3. Sub-schema (Contact)
const contactSchema = new Schema<IContact>({
    name: { type: String, required: true },
    email: { type: String, required: true },
    phoneNumber: { type: String, required: true },
    isPrimary: { type: Boolean }
}, { _id: false });

// 4. Main Schema
const buyerSchema = new Schema<IBuyer>({
    name: { type: String, required: true },
    abn: { type: String },
    email: { type: String },
    accountNumber: { type: String },
    officeAddress: { type: String },
    phoneNumber: { type: String },
    contacts: [contactSchema],
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date }
}, { timestamps: true });

// 5. Export Model
const Buyer: Model<IBuyer> = mongoose.model<IBuyer>('Buyer', buyerSchema);

export default Buyer;