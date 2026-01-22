import mongoose, { Schema, Document, Model } from 'mongoose';

// 1. Define an interface representing the document in MongoDB
export interface IUser extends Document {
    email: string;
    userId: string;
    password?: string;      // Optional because it's commented out
    isFirstLogin?: boolean; // Optional because it's commented out
}

// 2. Create the Schema corresponding to the interface
const userSchema: Schema<IUser> = new Schema({
    email: {
        type: String,
        required: true,
        unique: true,
    },
    userId: {
        type: String,
        required: true, // Fixed typo: 'require' -> 'required'
        unique: true,
    }
});

// 3. Create and export the Model
const User: Model<IUser> = mongoose.model<IUser>('User', userSchema);

export default User;