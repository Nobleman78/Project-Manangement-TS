import { Request, Response } from "express";
import nodemailer from "nodemailer";
import axios from "axios";
import multer from "multer";
import outlookToken from "../models/outlookToken";

const upload = multer({ storage: multer.memoryStorage() });

// Type definitions
interface AuthCallbackQuery {
    code?: string;
    error?: string;
    error_description?: string;
}

interface Contract {
    contractNumber?: string;
    tonnes?: number;
    grade?: string;
    deliveryOption?: string;
    deliveryDestination?: string;
    buyer?: {
        name?: string;
    };
    seller?: {
        legalName?: string;
    };
}

interface SendEmailBody {
    recipients: string; // JSON string of email array
    recipientType: "buyer" | "seller";
    contracts: string; // JSON string of Contract array
    additionalText?: string;
}

interface TokenResponse {
    access_token: string;
    refresh_token: string;
    expires_in: number;
}

export const outlookAuthRedirect = (req: Request, res: Response): void => {
    const authUrl =
        `https://login.microsoftonline.com/${process.env.OUTLOOK_TENANT_ID}/oauth2/v2.0/authorize` +
        `?client_id=${process.env.OUTLOOK_CLIENT_ID}` +
        `&response_type=code` +
        `&redirect_uri=${encodeURIComponent(process.env.OUTLOOK_REDIRECT_URI!)}` +
        `&response_mode=query` +
        `&scope=${encodeURIComponent(
            "offline_access https://outlook.office365.com/SMTP.Send"
        )}` +
        `&prompt=consent`;
    res.redirect(authUrl);
};

export const outlookAuthCallback = async (
    req: Request<{}, {}, {}, AuthCallbackQuery>,
    res: Response
): Promise<void> => {
    try {
        const { code, error, error_description } = req.query;

        if (error) {
            throw new Error(error_description || error);
        }

        if (!code) {
            throw new Error("No authorization code received from Microsoft");
        }

        // Exchange authorization code for tokens
        const tokenResponse = await axios.post<TokenResponse>(
            `https://login.microsoftonline.com/${process.env.OUTLOOK_TENANT_ID}/oauth2/v2.0/token`,
            new URLSearchParams({
                client_id: process.env.OUTLOOK_CLIENT_ID!,
                client_secret: process.env.OUTLOOK_CLIENT_SECRET!,
                grant_type: "authorization_code",
                code,
                redirect_uri: process.env.OUTLOOK_REDIRECT_URI!,
                scope: "offline_access https://outlook.office365.com/SMTP.Send",
            }),
            { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
        );

        const { access_token, refresh_token, expires_in } = tokenResponse.data;

        if (!access_token || !refresh_token) {
            throw new Error("Failed to get tokens from Microsoft");
        }

        // Calculate expiry time
        const expiresAt = new Date();
        expiresAt.setSeconds(expiresAt.getSeconds() + (expires_in || 3600));

        // Clear old tokens for this email
        await outlookToken.deleteMany({ email: process.env.OUTLOOK_EMAIL });

        // Save new token
        const savedToken = await outlookToken.create({
            email: process.env.OUTLOOK_EMAIL,
            refreshToken: refresh_token,
            accessToken: access_token,
            tokenExpiry: expiresAt,
            isActive: true,
            lastUsed: new Date(),
        });

        // Verify token was saved
        const verification = await outlookToken.findById(savedToken._id);

        if (!verification) {
            throw new Error("Failed to verify token storage");
        }

        res.send(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Outlook Authorization Successful</title>
          <style>
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
              display: flex;
              justify-content: center;
              align-items: center;
              height: 100vh;
              margin: 0;
              background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
              color: white;
            }
            .container {
              text-align: center;
              padding: 2rem;
              background: rgba(255, 255, 255, 0.1);
              border-radius: 10px;
              backdrop-filter: blur(10px);
            }
            .success-icon {
              font-size: 4rem;
              margin-bottom: 1rem;
              animation: scaleIn 0.5s ease-out;
            }
            @keyframes scaleIn {
              from { transform: scale(0); }
              to { transform: scale(1); }
            }
            h1 { margin: 0 0 0.5rem 0; }
            p { margin: 0; opacity: 0.9; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="success-icon">✓</div>
            <h1>Successfully Connected!</h1>
            <p>Outlook has been authorized. This window will close automatically...</p>
          </div>
          <script>
            // Notify parent window
            if (window.opener) {
              window.opener.postMessage('outlook_authorized', '*');
            }
            
            // Close window after a short delay
            setTimeout(() => {
              window.close();
            }, 1500);
          </script>
        </body>
      </html>
    `);
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        console.error("Outlook OAuth callback error:", errorMessage);

        res.send(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Outlook Authorization Failed</title>
          <style>
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
              display: flex;
              justify-content: center;
              align-items: center;
              height: 100vh;
              margin: 0;
              background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
              color: white;
            }
            .container {
              text-align: center;
              padding: 2rem;
              background: rgba(255, 255, 255, 0.1);
              border-radius: 10px;
              backdrop-filter: blur(10px);
              max-width: 400px;
            }
            .error-icon {
              font-size: 4rem;
              margin-bottom: 1rem;
              animation: shake 0.5s ease-out;
            }
            @keyframes shake {
              0%, 100% { transform: translateX(0); }
              25% { transform: translateX(-10px); }
              75% { transform: translateX(10px); }
            }
            h1 { margin: 0 0 0.5rem 0; }
            p { margin: 0.5rem 0; opacity: 0.9; font-size: 0.9rem; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="error-icon">✗</div>
            <h1>Authorization Failed</h1>
            <p>${errorMessage || "An error occurred during authorization"}</p>
            <p>This window will close automatically...</p>
          </div>
          <script>
            // Notify parent window of error
            if (window.opener) {
              window.opener.postMessage({
                type: 'outlook_auth_failed',
                message: '${errorMessage.replace(/'/g, "\\'")}'
              }, '*');
            }
            
            // Close window after delay
            setTimeout(() => {
              window.close();
            }, 3000);
          </script>
        </body>
      </html>
    `);
    }
};

export const outlookConnectionStatus = async (
    req: Request,
    res: Response
): Promise<Response> => {
    try {
        const tokenRecord = await outlookToken
            .findOne({
                email: process.env.OUTLOOK_EMAIL,
                isActive: true,
            })
            .sort({ lastUsed: -1 });

        return res.json({ data: { connected: !!tokenRecord } });
    } catch (error) {
        return res.json({ data: { connected: false } });
    }
};

export const sendOutlookEmail = async (
    req: Request<{}, {}, SendEmailBody>,
    res: Response
): Promise<Response> => {
    try {
        const { recipients, recipientType, contracts, additionalText } = req.body;
        const pdfFile = req.file;

        if (!recipients) {
            return res.status(400).json({
                success: false,
                message: "No recipients provided",
            });
        }

        const recipientList: string[] = JSON.parse(recipients);

        if (!Array.isArray(recipientList) || recipientList.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid or empty recipient list",
            });
        }

        // Get the latest refresh token from database
        const tokenRecord = await outlookToken
            .findOne({
                email: process.env.OUTLOOK_EMAIL,
                isActive: true,
            })
            .sort({ lastUsed: -1 });

        if (!tokenRecord || !tokenRecord.refreshToken) {
            return res.status(401).json({
                success: false,
                message: "Outlook not connected. Please authorize first.",
            });
        }

        // Get fresh access token using the refresh token from database
        const accessTokenResponse = await axios.post<TokenResponse>(
            `https://login.microsoftonline.com/${process.env.OUTLOOK_TENANT_ID}/oauth2/v2.0/token`,
            new URLSearchParams({
                client_id: process.env.OUTLOOK_CLIENT_ID!,
                client_secret: process.env.OUTLOOK_CLIENT_SECRET!,
                refresh_token: tokenRecord.refreshToken,
                grant_type: "refresh_token",
                scope: "https://outlook.office365.com/SMTP.Send",
            }),
            { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
        );

        const { access_token, refresh_token, expires_in } =
            accessTokenResponse.data;

        // Calculate token expiry
        const expiresAt = new Date(Date.now() + expires_in * 1000);

        // Update token record in database with new tokens
        tokenRecord.accessToken = access_token;
        tokenRecord.refreshToken = refresh_token;
        tokenRecord.tokenExpiry = expiresAt;
        tokenRecord.lastUsed = new Date();
        await tokenRecord.save();

        // Create Nodemailer transporter
        const transporter = nodemailer.createTransport({
            host: "smtp.office365.com",
            port: 587,
            secure: false,
            auth: {
                type: "OAuth2",
                user: process.env.OUTLOOK_EMAIL!,
                accessToken: access_token,
            },
            tls: {
                ciphers: "SSLv3",
            },
        });

        // Prepare email content
        let subject: string;
        const contractsList: Contract[] = JSON.parse(contracts);
        const contract = contractsList[0];

        if (recipientType === "seller" && contractsList.length === 1) {
            subject = `Broker Note - ${contract.contractNumber || ""} ${
                contract.tonnes || 0
            }mt ${contract.grade || ""} ${contract.deliveryOption || "Delivered"} ${
                contract.deliveryDestination || ""
            }`;
        } else {
            subject = `${contractsList.length} Contract(s) - ${
                recipientType === "buyer" ? "Buyer" : "Seller"
            } Documents`;
        }

        // Generate contract summary
        const contractSummary = contractsList
            .map(
                (contract) =>
                    `• ${contract.contractNumber} - ${contract.tonnes}mt ${contract.grade} (${contract.buyer?.name} ↔ ${contract.seller?.legalName})`
            )
            .join("\n");

        // Email text
        const text = `Dear ${
            recipientType.charAt(0).toUpperCase() + recipientType.slice(1)
        },

Please find attached the contract information.

${contractSummary}

${additionalText ? `\n${additionalText}\n` : ""}

Best regards,
${process.env.COMPANY_NAME || "Growth Grain Service"}`;

        // Prepare attachments
        const attachments: Array<{
            filename: string;
            content: Buffer;
            contentType: string;
        }> = [];

        if (pdfFile) {
            attachments.push({
                filename: `${contractsList.map((c) => c.contractNumber).join("_")}.pdf`,
                content: pdfFile.buffer,
                contentType: "application/pdf",
            });
        }

        // Send email
        await transporter.sendMail({
            from: process.env.OUTLOOK_EMAIL!,
            to: recipientList.join(", "),
            subject,
            text,
            attachments,
        });

        return res.json({
            data: {
                success: true,
                message: `Email sent successfully to ${recipientList.length} recipient(s)`,
            },
        });
    } catch (error) {
        console.error("Send email error:", error);

        // Handle specific token errors
        if (axios.isAxiosError(error)) {
            if (
                error.response?.data?.error === "invalid_grant" ||
                error.response?.data?.error === "invalid_request"
            ) {
                return res.status(401).json({
                    success: false,
                    message: "Authentication expired. Please reauthorize Outlook.",
                    error:
                        error.response?.data?.error_description ||
                        "Token is invalid or expired",
                });
            }

            return res.status(500).json({
                data: {
                    success: false,
                    message: "Failed to send email",
                    error: error.response?.data || error.message,
                },
            });
        }

        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        return res.status(500).json({
            data: {
                success: false,
                message: "Failed to send email",
                error: errorMessage,
            },
        });
    }
};

export const uploadMiddleware = upload.single("pdf");