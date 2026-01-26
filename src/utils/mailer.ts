import nodemailer from "nodemailer";
import axios from "axios";
import { promises as fs } from "fs";
import path from "path";
import { Request, Response } from "express";

// --- Interfaces ---

interface Tokens {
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

type RecipientType = "buyer" | "seller";

// --- Token Management ---

async function refreshAccessToken(): Promise<Partial<Tokens>> {
  try {
    if (!process.env.OAUTH_REFRESH_TOKEN) {
      throw new Error("OAUTH_REFRESH_TOKEN is missing in .env file.");
    }

    const tenantId = process.env.TENANT_ID || "common";
    const response = await axios.post(
      `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`,
      new URLSearchParams({
        client_id: process.env.OAUTH_CLIENT_ID!,
        client_secret: process.env.OAUTH_CLIENT_SECRET!,
        refresh_token: process.env.OAUTH_REFRESH_TOKEN!,
        grant_type: "refresh_token",
        scope: "https://graph.microsoft.com/Mail.Send offline_access",
      }),
      { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
    );

    const tokens: Tokens = {
      accessToken: response.data.access_token,
      refreshToken: response.data.refresh_token || process.env.OAUTH_REFRESH_TOKEN,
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

async function saveTokens(tokens: Tokens): Promise<void> {
  try {
    const tokenPath = path.join(__dirname, ".tokens.json");
    await fs.writeFile(tokenPath, JSON.stringify(tokens, null, 2));
  } catch (error: any) {
    console.error("Error saving tokens:", error.message);
  }
}

async function loadTokens(): Promise<Tokens | null> {
  try {
    const tokenPath = path.join(__dirname, ".tokens.json");
    const data = await fs.readFile(tokenPath, "utf8");
    return JSON.parse(data) as Tokens;
  } catch {
    return null;
  }
}

async function isTokenExpired(): Promise<boolean> {
  const tokens = await loadTokens();
  if (!tokens || !tokens.expiresAt) return true;
  return Date.now() >= tokens.expiresAt - 300000; // 5 min buffer
}

async function getValidAccessToken(): Promise<string> {
  const tokens = await loadTokens();
  if (!tokens || (await isTokenExpired())) {
    console.log("Token expired or missing, refreshing...");
    const newTokens = await refreshAccessToken();
    return newTokens.accessToken!;
  }
  return tokens.accessToken;
}

// --- Email Logic ---

async function createOAuth2Transporter(): Promise<nodemailer.Transporter> {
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
      refreshToken: process.env.OAUTH_REFRESH_TOKEN,
      accessToken: accessToken,
    },
  } as any); // Type cast needed because some nodemailer types are strict with OAuth2 definitions
}

function generateEmailSubject(recipientType: RecipientType, contracts: Contract[]): string {
  if (recipientType === "seller" && contracts.length === 1) {
    const c = contracts[0];
    return `Broker Note - ${c.contractNumber || ""} ${c.tonnes || 0}mt ${c.grade || ""} ${
      c.deliveryOption || "Delivered"
    } ${c.deliveryDestination || ""}`;
  }
  return `${contracts.length} Contract(s) - ${recipientType === "buyer" ? "Buyer" : "Seller"} Documents`;
}

function generateEmailBody(recipientType: RecipientType, contracts: Contract[], additionalText: string): string {
  let emailBody = `Dear ${recipientType.charAt(0).toUpperCase() + recipientType.slice(1)},\n\n`;

  if (additionalText?.trim()) {
    emailBody += `${additionalText}\n\n`;
  }

  const contractSummary = contracts
    .map((c) => `• ${c.contractNumber} - ${c.tonnes}mt ${c.grade} (${c.buyer?.name} ↔ ${c.seller?.legalName})`)
    .join("\n");

  emailBody += `Please find the contract document(s) attached.\n\n${contractSummary}\n\n`;
  emailBody += `If you have any questions, please don't hesitate to contact us.\n\n`;
  emailBody += `Best regards,\nGrowth Grain Services`;

  return emailBody;
}

// --- Request Handling ---

export function validateEmailRequest(req: Request): string[] {
  const errors: string[] = [];

  if (!req.file) errors.push("PDF file is required");
  if (!req.body.recipients) errors.push("Recipients are required");
  if (!req.body.contracts) errors.push("Contracts are required");
  if (!req.body.recipientType) errors.push("Recipient type is required");

  return errors;
}

export async function sendContractEmail(req: Request, res: Response): Promise<Response> {
  try {
    const validationErrors = validateEmailRequest(req);
    if (validationErrors.length > 0) {
      return res.status(400).json({ success: false, error: validationErrors.join(", ") });
    }

    // Explicit Parsing
    const recipients: string[] = JSON.parse(req.body.recipients);
    const recipientType: RecipientType = req.body.recipientType;
    const contracts: Contract[] = JSON.parse(req.body.contracts);
    const additionalText: string = req.body.additionalText || "";
    const pdfFile = req.file!;

    const transporter = await createOAuth2Transporter();
    const subject = generateEmailSubject(recipientType, contracts);
    const emailBody = generateEmailBody(recipientType, contracts, additionalText);

    const mailOptions = {
      from: process.env.OUTLOOK_EMAIL,
      to: recipients.join(", "),
      subject: subject,
      text: emailBody,
      attachments: [
        {
          filename: `contracts_${recipientType}_${Date.now()}.pdf`,
          content: pdfFile.buffer,
          contentType: "application/pdf",
        },
      ],
    };

    const info = await transporter.sendMail(mailOptions);
    return res.status(200).json({
      success: true,
      message: "Successfully sent email",
      data: { messageId: info.messageId, recipients, subject },
    });
  } catch (error: any) {
    console.error("Error sending email:", error);
    let errorMessage = "Failed to send email";
    if (error.message.includes("refresh")) errorMessage = "Token refresh failed.";
    
    return res.status(500).json({
      success: false,
      message: errorMessage,
      error: error.message,
      code: error.code,
    });
  }
}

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