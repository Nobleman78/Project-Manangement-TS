import dotenv from "dotenv";
dotenv.config();

import express, { Request, Response } from "express";
import mongoose from "mongoose";
import cors from "cors";
import cookieParser from "cookie-parser";

// importing external files
import connectDB from "./config/db"
import contractRoutes from "./routes/contract.routes";
import buyerRoutes from "./routes/buyer.routes";
import sellerRoutes from "./routes/seller.routes";
import trashRoutes from "./routes/trash";
import portZoneBids from "./routes/portZoneBidRoutes";
import deliveredBidRoutes from "./routes/deliveredBidRoutes";
import authRoutes from "./routes/auth";
import authMiddleware from "./middlewares/authMiddleware";
import dashboardRoutes from "./routes/dashboardRoutes";
import xeroRoutes from "./routes/xero";
import emailRouter from "./routes/email.routes";

connectDB();

const app = express();

// middlewares
app.use(
  cors({
    origin: [
      "http://localhost:3000",
      "https://contract-management-livid.vercel.app",
      "https://contract-management-v2.vercel.app",
    ],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  })
);
app.use(express.json());
app.use(cookieParser());

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/contracts", authMiddleware, contractRoutes);
app.use("/api/buyers", authMiddleware, buyerRoutes);
app.use("/api/sellers", authMiddleware, sellerRoutes);
app.use("/api", authMiddleware, trashRoutes);
app.use("/api/portZone-bids", authMiddleware, portZoneBids);
app.use("/api/delivered-bids", authMiddleware, deliveredBidRoutes);
app.use("/api/dashboard", authMiddleware, dashboardRoutes);
app.use("/api", xeroRoutes);
app.use("/api", emailRouter);

// default route
app.use("/", (req: Request, res: Response) => {
  res.json({ message: "API is running" });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server is running at ${PORT}`);
});