import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import User from "../models/User";

const SECRET = process.env.JWT_SECRET || "supersecret";

// Define an interface for your JWT payload to avoid 'any'
interface JwtPayload {
  userId: string;
  email: string;
}

const authMiddleware = async (req: Request, res: Response, next: NextFunction) => {
  const token = req.cookies?.token; // Added optional chaining in case cookies aren't parsed

  if (!token) {
    return res.status(401).json({ message: "No token provided" });
  }

  try {
    // Cast the decoded token to our interface
    const decoded = jwt.verify(token, SECRET) as JwtPayload;
    const { userId, email } = decoded;

    // Check if user exists in database
    const user = await User.findOne({
      $and: [{ userId: userId }, { email: email }],
    });

    if (!user) {
      return res
        .status(401)
        .json({ message: "User Not Found. Unauthorized access" });
    }

    // Success: proceed to the next middleware
    next();
  } catch (err: any) {
    console.error("Token verification error:", err.message);
    res.status(401).json({ message: "Invalid token" });
  }
};

export default authMiddleware;