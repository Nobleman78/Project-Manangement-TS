import express, { Request, Response, Router } from "express";
import jwt from "jsonwebtoken";
import User, { IUser } from "../models/User";

const router: Router = express.Router();
const SECRET = process.env.JWT_SECRET || "supersecret";

// Interface for JWT Payload
interface JwtPayload {
    id?: string;
    email?: string;
    userId?: string;
}

// --- LOGIN ---
router.post("/login", async (req: Request, res: Response) => {
    const { email, userId } = req.body;

    const user = await User.findOne({ email, userId });

    if (!user) {
        return res.status(401).json({ message: "Invalid credentials" });
    }

    const jwtpayload: JwtPayload = { email, userId };
    const token = jwt.sign(jwtpayload, SECRET);

    res.cookie("token", token, {
        httpOnly: true,
        secure: true,
        sameSite: "none",
    });

    res.json({
        data: {
            userId: user.userId,
            email: user.email,
            isFirstLogin: user.isFirstLogin,
        },
    });
});

// --- REGISTER ---
router.post("/register", async (req: Request, res: Response) => {
    try {
        const { email, userId } = req.body;

        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return res.status(400).json({ message: "User already exists" });
        }

        const user = new User({ email, userId });
        await user.save();

        const token = jwt.sign({ id: user._id }, SECRET, { expiresIn: "1d" });

        res.status(201).json({
            message: "User created successfully",
            token,
            isFirstLogin: user.isFirstLogin,
        });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Server error";
        console.error("Registration error:", message);
        res.status(500).json({ message: "Server error during registration" });
    }
});

// --- UPDATE CREDENTIALS ---
router.post("/update-credentials", async (req: Request, res: Response) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader) return res.status(401).json({ message: "No token" });

        const token = authHeader.split(" ")[1];
        const decoded = jwt.verify(token, SECRET) as JwtPayload;

        const user = await User.findOne({ _id: decoded.id });

        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        user.email = req.body.email;
        // user.password = req.body.password; // Logic depends on your User Model
        user.isFirstLogin = false;
        await user.save();

        res.json({ message: "Credentials updated." });
    } catch (error) {
        res.status(401).json({ message: "Invalid or expired token" });
    }
});

// --- LOGOUT ---
router.post("/logout", (req: Request, res: Response) => {
    res.clearCookie("token", { path: "/", httpOnly: true, secure: true, sameSite: "none" });
    res.json({
        success: true,
        statusCode: 200,
        message: "logged out successfully",
    });
});

export default router;