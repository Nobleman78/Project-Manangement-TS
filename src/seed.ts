import mongoose from 'mongoose';
import dotenv from 'dotenv';
// Assuming your User model is also converted to TS, otherwise use a type import
import User, { IUser } from './models/User';

dotenv.config();

const MONGO_URI = process.env.MONGO_URI;

if (!MONGO_URI) {
    throw new Error("Please define the MONGO_URI environment variable inside .env");
}

async function seedAdmin(): Promise<void> {
    try {
        const mongoUri = process.env.MONGO_URI;

        if (!mongoUri) {
            throw new Error("MONGO_URI is not defined in the environment variables");
        }

        await mongoose.connect(mongoUri);
        console.log('Connected to MongoDB...');

        // IUser is the interface defining your User schema properties
        const adminEmail = 'admin@example.com';
        const exists = await User.findOne({ email: adminEmail });

        if (!exists) {
            const user = new User({
                email: adminEmail,
                password: 'admin123'
            });

            await user.save();
            console.log('✅ Admin user seeded');
        } else {
            console.log('Admin user already exists');
        }
    } catch (error) {
        console.error('❌ Seeding error:', error);
    } finally {
        await mongoose.disconnect();
        console.log('Disconnected from MongoDB.');
    }
}

