import mongoose, { Schema, Document, Model } from 'mongoose';

// 1. Interface for the nested monthly data
interface IMonthlyValues {
    January: number | null;
    February: number | null;
    March: number | null;
    April: number | null;
    May: number | null;
    June: number | null;
    July: number | null;
    August: number | null;
    September: number | null;
    October: number | null;
    November: number | null;
    December: number | null;
}

// 2. Interface for the main document
export interface IDeliveredBid extends Document {
    label: string;
    season: string;
    date: Date;
    monthlyValues: IMonthlyValues;
    createdAt: Date;
    updatedAt: Date;
}

// 3. Schema Definition
const deliveredBidSchema = new Schema<IDeliveredBid>({
    label: {
        type: String,
        required: true,
    },
    season: {
        type: String,
        required: true
    },
    date: {
        type: Date,
        required: true
    },
    monthlyValues: {
        January: { type: Number, default: null },
        February: { type: Number, default: null },
        March: { type: Number, default: null },
        April: { type: Number, default: null },
        May: { type: Number, default: null },
        June: { type: Number, default: null },
        July: { type: Number, default: null },
        August: { type: Number, default: null },
        September: { type: Number, default: null },
        October: { type: Number, default: null },
        November: { type: Number, default: null },
        December: { type: Number, default: null },
    }
}, { 
    timestamps: true // Automatically manages createdAt and updatedAt
});

// 4. Indexing
deliveredBidSchema.index({ label: 1, season: 1, date: 1 }, { unique: true });

// 5. Model Export
const DeliveredBid: Model<IDeliveredBid> = mongoose.model<IDeliveredBid>('DeliveredBid', deliveredBidSchema);

export default DeliveredBid;