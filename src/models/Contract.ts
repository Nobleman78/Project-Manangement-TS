import mongoose, { Schema, Document, Model } from 'mongoose';

// Interface for Contact subdocument
interface IContractContact {
    name: string;
    email?: string | null;
    phoneNumber?: string | null;
    isPrimary?: boolean;
}

// Main Contract Interface
export interface IContract extends Document {
    contractDate?: Date;
    deliveryPeriod?: {
        start?: Date;
        end?: Date;
    };
    xeroInvoiceId?: string | null;
    xeroInvoiceNumber?: string | null;
    contractNumber?: string;
    buyerContractReference?: string;
    sellerContractReference?: string;
    grade?: string;
    buyer?: mongoose.Types.ObjectId;
    seller?: mongoose.Types.ObjectId;
    attachedSellerContract?: string;
    attachedBuyerContract?: string;
    contractType?: string;
    ngrNumber?: string;
    buyerContact?: IContractContact;
    sellerContact?: IContractContact;
    deliveryOption?: string;
    freight?: string;
    weights?: string;
    priceExGST?: string;
    conveyance?: string;
    commodity?: string;
    certificationScheme?: string;
    paymentTerms?: string;
    brokerRate?: string;
    deliveryDestination?: string;
    specialCondition?: string;
    termsAndConditions?: string;
    notes?: string;
    tonnes?: number;
    tolerance?: string;
    season?: string;
    brokeragePayableBy?: "Buyer" | "Seller" | "Buyer & Seller" | "Seller & Buyer" | "No Brokerage Payable";
    createdAt: Date;
    updatedAt: Date;
    isDeleted: boolean;
    deletedAt?: Date;
    status: "Draft" | "Incomplete" | "Complete" | "Invoiced" | "Manually-Invoiced";
}

// Contact subdocument schema
const contactSchema = new Schema<IContractContact>(
    {
        name: { type: String, required: true },
        email: { type: String, required: false, default: null },
        phoneNumber: { type: String, required: false, default: null },
        isPrimary: { type: Boolean },
    },
    { _id: false }
);

// Main Contract schema
const contractSchema = new Schema<IContract>({
    contractDate: {
        type: Date,
        required: function (this: IContract) {
            return this.status !== "Draft";
        },
    },
    deliveryPeriod: {
        start: { type: Date },
        end: { type: Date },
    },
    xeroInvoiceId: {
        type: String,
        default: null,
    },
    xeroInvoiceNumber: {
        type: String,
        default: null,
    },
    contractNumber: {
        type: String,
        unique: true,
        sparse: true, // Allows multiple documents with null/undefined values
        index: true,
    },
    buyerContractReference: { type: String },
    sellerContractReference: { type: String },
    grade: { type: String },
    buyer: {
        type: Schema.Types.ObjectId,
        ref: "Buyer",
        required: function (this: IContract) {
            return this.status !== "Draft";
        },
    },
    seller: {
        type: Schema.Types.ObjectId,
        ref: "Seller",
        required: function (this: IContract) {
            return this.status !== "Draft";
        },
    },
    attachedSellerContract: { type: String }, // File URL or name
    attachedBuyerContract: { type: String }, // File URL or name
    contractType: { type: String },
    ngrNumber: { type: String },
    buyerContact: { type: contactSchema },
    sellerContact: { type: contactSchema },
    deliveryOption: { type: String },
    freight: { type: String },
    weights: { type: String },
    priceExGST: { type: String },
    conveyance: { type: String },
    commodity: { type: String },
    certificationScheme: { type: String },
    paymentTerms: { type: String },
    brokerRate: { type: String },
    deliveryDestination: { type: String },
    specialCondition: { type: String },
    termsAndConditions: { type: String },
    notes: { type: String },
    tonnes: {
        type: Number,
        required: function (this: IContract) {
            return this.status !== "Draft";
        },
    },
    tolerance: {
        type: String, // or Number depending on UI
        required: false,
    },
    season: {
        type: String,
        required: function (this: IContract) {
            return this.status !== "Draft";
        },
    },
    brokeragePayableBy: {
        type: String,
        enum: [
            "Buyer",
            "Seller",
            "Buyer & Seller",
            "Seller & Buyer",
            "No Brokerage Payable",
        ],
        required: function (this: IContract) {
            return this.status !== "Draft";
        },
    },
    createdAt: {
        type: Date,
        default: Date.now,
    },
    updatedAt: {
        type: Date,
        default: Date.now,
    },
    isDeleted: {
        type: Boolean,
        default: false,
    },
    deletedAt: {
        type: Date,
    },
    status: {
        type: String,
        enum: ["Draft", "Incomplete", "Complete", "Invoiced", "Manually-Invoiced"],
        default: "Incomplete",
        index: true,
    },
});

// Pre-save middleware to update the updatedAt field
contractSchema.pre("save", async function () {
    this.updatedAt = new Date();
});

// Pre-save middleware for validation based on status
contractSchema.pre("save", async function () {
    // If status is changing from Draft to another status, validate required fields
    if (this.isModified("status") && this.status !== "Draft") {
        const requiredFields: (keyof IContract)[] = [
            "contractDate",
            "buyer",
            "seller",
            "tonnes",
            "season",
            "brokeragePayableBy",
        ];

        for (const field of requiredFields) {
            // Check for null or undefined to avoid issues with falsy values like 0
            if (this[field] === undefined || this[field] === null) {
                throw new Error(
                    `${String(field)} is required when status is ${this.status}`
                );
            }
        }
    }
});

const Contract: Model<IContract> = mongoose.model<IContract>("Contract", contractSchema);

export default Contract;