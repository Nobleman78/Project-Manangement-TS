import nodemailer from 'nodemailer';
import axios from 'axios';
import { promises as fs } from 'fs';
import path from 'path';
import { Request } from 'express';

// --- Interfaces & Types ---

interface TokenData {
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    expiresAt: number;
}

interface Contract {
    contractNumber?: string;
    tonnes?: number;
    grade?: string;
    deliveryOption?: string;
    deliveryDestination?: string;
    buyer?: { name: string };
    seller?: { legalName: string };
}

type RecipientType = 'buyer' | 'seller';

// --- Token Management ---

async function saveTokens(tokens: TokenData): Promise<void> {
    try {
        const tokenPath = path.join(__dirname, '.tokens.json');
        await fs.writeFile(tokenPath, JSON.stringify(tokens, null, 2));
    } catch (error: any) {
        console.error('Error saving tokens:', error.message);
    }
}

async function loadTokens(): Promise<TokenData | null> {
    try {
        const tokenPath = path.join(__dirname, '.tokens.json');
        const data = await fs.readFile(tokenPath, 'utf8');
        return JSON.parse(data) as TokenData;
    } catch {
        return null;
    }
}

async function refreshAccessToken(): Promise<TokenData> {
    try {
        const {
            TENANT_ID,
            OAUTH_CLIENT_ID,
            OAUTH_CLIENT_SECRET,
            OAUTH_REFRESH_TOKEN
        } = process.env;

        if (!OAUTH_REFRESH_TOKEN) throw new Error("OAUTH_REFRESH_TOKEN is missing.");

        const response = await axios.post(
            `https://login.microsoftonline.com/${TENANT_ID || "common"}/oauth2/v2.0/token`,
            new URLSearchParams({
                client_id: OAUTH_CLIENT_ID!,
                client_secret: OAUTH_CLIENT_SECRET!,
                refresh_token: OAUTH_REFRESH_TOKEN,
                grant_type: "refresh_token",
                scope: "https://graph.microsoft.com/Mail.Send offline_access",
            }),
            { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
        );

        const tokens: TokenData = {
            accessToken: response.data.access_token,
            refreshToken: response.data.refresh_token || OAUTH_REFRESH_TOKEN,
            expiresIn: response.data.expires_in,
            expiresAt: Date.now() + response.data.expires_in * 1000,
        };

        await saveTokens(tokens);
        return tokens;
    } catch (error: any) {
        console.error("Error refreshing token:", error.response?.data || error.message);
        throw new Error("Failed to refresh access token");
    }
}

async function getValidAccessToken(): Promise<string> {
    const tokens = await loadTokens();
    const isExpired = !tokens || Date.now() >= (tokens.expiresAt - 300000);

    if (isExpired) {
        console.log("Token expired or missing, refreshing...");
        const newTokens = await refreshAccessToken();
        return newTokens.accessToken;
    }

    return tokens.accessToken;
}

// --- Email Logic ---

export async function createOAuth2Transporter(): Promise<nodemailer.Transporter> {
    const accessToken = await getValidAccessToken();

    return nodemailer.createTransport({
        host: "smtp.office365.com",
        port: 587,
        secure: false,
        auth: {
            type: "OAuth2",
            user: process.env.OUTLOOK_EMAIL,
            clientId: process.env.OAUTH_CLIENT_ID,
            clientSecret: process.env.OAUTH_CLIENT_SECRET,
            accessToken: accessToken,
        },
    } as any);
}

// --- Content Generation ---

export function generateEmailSubject(recipientType: RecipientType, contracts: Contract[]): string {
    if (recipientType === "seller" && contracts.length === 1) {
        const c = contracts[0];
        return `Broker Note - ${c.contractNumber ?? ""} ${c.tonnes ?? 0}mt ${c.grade ?? ""} ${c.deliveryOption ?? "Delivered"
            } ${c.deliveryDestination ?? ""}`;
    }
    return `${contracts.length} Contract(s) - ${recipientType === "buyer" ? "Buyer" : "Seller"} Documents`;
}

export function generateEmailBody(recipientType: RecipientType, contracts: Contract[], additionalText?: string): string {
    let body = `Dear ${recipientType.charAt(0).toUpperCase() + recipientType.slice(1)},\n\n`;

    if (additionalText?.trim()) {
        body += `${additionalText}\n\n`;
    }

    const summary = contracts
        .map(c => `• ${c.contractNumber} - ${c.tonnes}mt ${c.grade} (${c.buyer?.name} ↔ ${c.seller?.legalName})`)
        .join("\n");

    body += `Please find the contract document(s) attached.\n\n${summary}\n\n`;
    body += `If you have any questions, please don't hesitate to contact us.\n\nBest regards,\nGrowth Grain Services`;

    return body;
}

// --- Validation ---

export function validateEmailRequest(req: Request): string[] {
    const errors: string[] = [];
    if (!req.file) errors.push("PDF file is required");
    if (!req.body.recipients) errors.push("Recipients are required");
    if (!req.body.contracts) errors.push("Contracts are required");
    if (!req.body.recipientType) errors.push("Recipient type is required");
    return errors;
}

// --- Health Check ---

export async function testConnection(): Promise<boolean> {
    try {
        const transporter = await createOAuth2Transporter();
        await transporter.verify();
        console.log("✅ OAuth2 connection successful!");
        return true;
    } catch (error: any) {
        console.error("❌ OAuth2 connection failed:", error.message);
        return false;
    }
}