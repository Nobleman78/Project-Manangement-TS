import mongoose, { Schema, Document, Model } from 'mongoose';

// 1. Define an interface representing the document in MongoDB
export interface IPortZoneBid extends Document {
  label: 'Outer Harbor' | 'Port Lincoln' | 'Port Giles' | 'Wallaroo' | 'Lucky Bay' | 'Thevenard' | 'Wallaroo Tports';
  season: string;
  date: Date;
  APW1: number | null;
  H1: number | null;
  H2: number | null;
  AUH2: number | null;
  ASW1: number | null;
  AGP1: number | null;
  SFW1: number | null;
  BAR1: number | null;
  MA1: number | null;
  CM1: number | null;
  COMD: number | null;
  CANS: number | null;
  FIEV: number | null;
  'NIP/HAL': number | null;
  createdAt: Date;
  updatedAt: Date;
}

// 2. Define the Schema
const portZoneBidSchema: Schema<IPortZoneBid> = new Schema(
  {
    label: {
      type: String,
      enum: [
        'Outer Harbor',
        'Port Lincoln',
        'Port Giles',
        'Wallaroo',
        'Lucky Bay',
        'Thevenard',
        'Wallaroo Tports',
      ],
      required: true,
    },
    season: {
      type: String,
      required: true,
      match: /^\d{2}\/\d{2}$/, // e.g., 24/25
    },
    date: {
      type: Date,
      required: true,
    },
    // Bid types (editable fields)
    APW1: { type: Number, default: null },
    H1: { type: Number, default: null },
    H2: { type: Number, default: null },
    AUH2: { type: Number, default: null },
    ASW1: { type: Number, default: null },
    AGP1: { type: Number, default: null },
    SFW1: { type: Number, default: null },
    BAR1: { type: Number, default: null },
    MA1: { type: Number, default: null },
    CM1: { type: Number, default: null },
    COMD: { type: Number, default: null },
    CANS: { type: Number, default: null },
    FIEV: { type: Number, default: null },
    'NIP/HAL': { type: Number, default: null },
  },
  {
    timestamps: true,
  }
);

// 3. Add Index
portZoneBidSchema.index({ label: 1, season: 1, date: 1 }, { unique: true });

// 4. Create and export the Model
const PortZoneBid: Model<IPortZoneBid> = mongoose.model<IPortZoneBid>('PortZoneBid', portZoneBidSchema);

export default PortZoneBid;