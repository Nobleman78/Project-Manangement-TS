import { XeroClient, TokenSet, AccountType } from "xero-node";
import XeroToken from "../models/XeroToken";

// Define an interface for our internal Token structure
interface IXeroTokenSet {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    token_type?: string;
    expires_at?: number; // Changed from Date to number (Unix timestamp)
}

// Store client credentials
const XERO_CLIENT_ID = process.env.XERO_CLIENT_ID || '462C23EFDD58459EAA6DBDE24FA7E21D';
const XERO_CLIENT_SECRET = process.env.XERO_CLIENT_SECRET || '6k-yBz6c-q7y2KiQ0HM5PCQBQUVGtmwEpfMNGkFvGIs4rOzy';

// Xero Client Initialization
export const xero = new XeroClient({
    clientId: XERO_CLIENT_ID,
    clientSecret: XERO_CLIENT_SECRET,
    redirectUris: [
        `https://contract-management-server-v2-1kq1.vercel.app/api/auth/xero/callback`,
    ],
    scopes: [
        "openid", "profile", "email",
        "accounting.transactions", "accounting.contacts",
        "accounting.settings", "offline_access",
    ],
});

export const getXeroAuthUrl = async (): Promise<string> => {
    return await xero.buildConsentUrl();
};

export const refreshXeroToken = async (): Promise<IXeroTokenSet> => {
    try {
        const tokenData = await XeroToken.findOne().sort({ updatedAt: -1 });

        if (!tokenData || !tokenData.refreshToken) {
            throw new Error("No refresh token available. Please reconnect to Xero.");
        }

        const newTokenSet: TokenSet = await xero.refreshWithRefreshToken(
            XERO_CLIENT_ID,
            XERO_CLIENT_SECRET,
            tokenData.refreshToken
        );

        const expiresAt = new Date();
        expiresAt.setSeconds(expiresAt.getSeconds() + (newTokenSet.expires_in || 1800));

        await XeroToken.findByIdAndUpdate(tokenData._id, {
            accessToken: newTokenSet.access_token,
            refreshToken: newTokenSet.refresh_token,
            expiresAt: expiresAt,
            updatedAt: new Date(),
        });

        // Return with expires_at as Unix timestamp (number)
        return {
            access_token: newTokenSet.access_token,
            refresh_token: newTokenSet.refresh_token,
            expires_in: newTokenSet.expires_in || 1800,
            token_type: "Bearer",
            expires_at: Math.floor(expiresAt.getTime() / 1000), // Convert to Unix timestamp
        };
    } catch (error: any) {
        throw new Error(`Failed to refresh Xero token: ${error.message}`);
    }
};

export const getXeroAccessToken = async (): Promise<IXeroTokenSet> => {
    const tokenData = await XeroToken.findOne().sort({ updatedAt: -1 });
    if (!tokenData) throw new Error("Xero not connected.");

    // Convert Date to Unix timestamp
    const expiresAt = tokenData.expiresAt instanceof Date
        ? Math.floor(tokenData.expiresAt.getTime() / 1000)
        : typeof tokenData.expiresAt === 'number'
            ? tokenData.expiresAt
            : Math.floor(new Date().getTime() / 1000) + 1800;

    return {
        access_token: tokenData.accessToken,
        refresh_token: tokenData.refreshToken,
        expires_in: 1800,
        token_type: "Bearer",
        expires_at: expiresAt,
    };
};

export const getXeroTenantId = async (): Promise<string> => {
    const tokenData = await XeroToken.findOne().sort({ updatedAt: -1 });
    if (!tokenData?.tenantId) throw new Error("Tenant ID not found.");
    return tokenData.tenantId;
};

export const getDefaultTaxType = async (xeroClient: XeroClient, tenantId: string): Promise<string> => {
    try {
        const { body } = await xeroClient.accountingApi.getTaxRates(tenantId);
        const taxRates = body.taxRates || [];
        const defaultTax =
            taxRates.find((rate) => rate.name === "GST on Income") ||
            taxRates.find((rate) => rate.taxType === "OUTPUT") ||
            taxRates[0];

        return defaultTax?.taxType || "NONE";
    } catch (err: any) {
        return "NONE";
    }
};

export const getDefaultRevenueAccount = async (xeroClient: XeroClient, tenantId: string): Promise<string> => {
    try {
        const { body } = await xeroClient.accountingApi.getAccounts(tenantId);
        const accounts = body.accounts || [];

        // Use the AccountType enum for proper type comparison
        const revenueAccount =
            accounts.find((acc) => acc.type === AccountType.REVENUE && acc.code) ||
            accounts.find((acc) => acc.name?.toLowerCase().includes("sales")) ||
            accounts[0];

        return revenueAccount?.code || "200";
    } catch (err: any) {
        return "200";
    }
};

export const buildLineItems = (contract: any, taxType: string, accountCode: string) => {
    const rate = parseFloat(contract.brokerRate) || 0;
    const tonnes = parseFloat(contract.tonnes) || 0;

    // Logic to handle multiplier based on string matches
    const payableBy = (contract.brokeragePayableBy || "").toLowerCase();
    const isBoth = payableBy.includes("buyer") && payableBy.includes("seller");
    const multiplier = isBoth ? 2 : 1;

    const totalPrice = rate * tonnes * multiplier;
    const unitAmount = tonnes > 0 ? totalPrice / tonnes : 0;

    const description = [
        `Contract: ${contract.contractNumber || "N/A"}`,
        contract.grade,
        `Seller: ${contract.seller?.legalName || "Unknown"}`,
        `Buyer: ${contract.buyer?.name || "Unknown"}`,
        contract.deliveryDestination ? `Destination: ${contract.deliveryDestination}` : null
    ].filter(Boolean).join(" | ");

    return [{
        description,
        quantity: tonnes,
        unitAmount,
        accountCode,
        taxType,
    }];
};

export const findOrCreateContact = async (
    xeroClient: XeroClient,
    tenantId: string,
    recipient: any,
    recipientType: "buyer" | "seller" = "buyer"
): Promise<string> => {
    const name = (recipientType === "seller" ? recipient.legalName : recipient.name)?.trim();
    const email = recipient.email?.trim().toLowerCase();

    if (!name || !email) throw new Error(`Missing ${recipientType} name or email`);

    // Search
    const search = await xeroClient.accountingApi.getContacts(tenantId, undefined, `EmailAddress=="${email}"`);
    if (search.body.contacts && search.body.contacts.length > 0) {
        return search.body.contacts[0].contactID!;
    }

    // Create
    const createRes = await xeroClient.accountingApi.createContacts(tenantId, {
        contacts: [{
            name,
            emailAddress: email,
        }]
    });

    const newId = createRes.body.contacts?.[0]?.contactID;
    if (!newId) throw new Error("Failed to create Xero contact");
    return newId;
};