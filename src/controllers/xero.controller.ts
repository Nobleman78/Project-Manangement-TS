import { Request, Response } from "express";
import { Invoice, Contact, LineItem, LineAmountTypes } from "xero-node";
import XeroToken from "../models/XeroToken";
import Contract from "../models/Contract";
import {
  getXeroAuthUrl,
  xero,
  getXeroAccessToken,
  getXeroTenantId,
  getDefaultTaxType,
  getDefaultRevenueAccount,
  buildLineItems,
  findOrCreateContact,
  refreshXeroToken,
} from "../utils/xero";

// Helper function to convert token set for Xero SDK compatibility
const convertTokenSetForXero = (tokenSet: any) => {
  return {
    ...tokenSet,
    expires_at: tokenSet.expires_at instanceof Date 
      ? Math.floor(tokenSet.expires_at.getTime() / 1000)
      : tokenSet.expires_at
  };
};

// @desc Start Xero OAuth Flow
export const authorize = async (_req: Request, res: Response) => {
  try {
    const authUrl = await getXeroAuthUrl();
    res.redirect(authUrl);
  } catch (error) {
    console.error("Xero Auth Error:", error);
    res.status(500).json({ error: "Failed to generate authorization URL" });
  }
};

// @desc OAuth Callback Handler
export const callback = async (req: Request, res: Response) => {
  try {
    const url = `${req.protocol}://${req.get("host")}${req.originalUrl}`;
    const tokenSet = await xero.apiCallback(url);

    if (!tokenSet.access_token || !tokenSet.refresh_token) {
      throw new Error("Failed to get tokens from Xero");
    }

    await xero.updateTenants(false);
    const tenants = xero.tenants;

    if (!tenants || tenants.length === 0) {
      throw new Error("No Xero organizations found");
    }
    const tenant = tenants[0];

    const expiresAt = new Date();
    expiresAt.setSeconds(expiresAt.getSeconds() + (tokenSet.expires_in || 1800));

    await XeroToken.deleteMany({});
    await XeroToken.create({
      accessToken: tokenSet.access_token,
      refreshToken: tokenSet.refresh_token,
      expiresAt: expiresAt,
      tenantId: tenant.tenantId,
      tenantName: tenant.tenantName,
      idToken: tokenSet.id_token,
      updatedAt: new Date(),
    });

    res.json({ success: true, message: "Successfully connected to Xero" });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Check Connection Status
export const getStatus = async (_req: Request, res: Response) => {
  try {
    const tokenData = await XeroToken.findOne().sort({ updatedAt: -1 });
    if (!tokenData?.accessToken) return res.json({ data: { connected: false } });

    const now = new Date();
    const expiresAt = new Date(tokenData.expiresAt);
    const isExpired = now.getTime() >= expiresAt.getTime() - 5 * 60 * 1000;

    if (isExpired) {
      try {
        const newTokenSet = await refreshXeroToken();
        if (newTokenSet?.access_token) {
          // Convert and set token with proper type
          const tokenSetForXero = convertTokenSetForXero(newTokenSet);
          xero.setTokenSet(tokenSetForXero);
          
          const updated = await XeroToken.findOne().sort({ updatedAt: -1 });
          return res.json({
            data: { 
              connected: true, 
              tenantName: updated?.tenantName, 
              connectedAt: updated?.updatedAt 
            }
          });
        }
      } catch {
        return res.json({ data: { connected: false, requiresReconnection: true } });
      }
    }

    return res.json({
      data: { 
        connected: true, 
        tenantName: tokenData.tenantName, 
        connectedAt: tokenData.updatedAt 
      }
    });
  } catch (error) {
    res.status(500).json({ 
      error: "Failed to check status", 
      data: { connected: false } 
    });
  }
};

// @desc Create or Update Xero Invoice
export const createInvoice = async (req: Request, res: Response) => {
  try {
    const { contractIds, contractId, invoiceDate, dueDate, reference, notes } = req.body;
    const ids = Array.isArray(contractIds) ? contractIds : contractId ? [contractId] : [];

    if (!ids.length) {
      return res.status(400).json({ message: "Contract ID required" });
    }

    const contracts = await Contract.find({ _id: { $in: ids } }).populate("buyer seller");
    if (!contracts.length) {
      return res.status(404).json({ message: "Contracts not found" });
    }

    const firstContract = contracts[0];
    const brokeragePayableBy = (firstContract.brokeragePayableBy || "buyer").toLowerCase();
    const recipientType = brokeragePayableBy.includes("seller") ? "seller" : "buyer";
    const invoiceRecipient = firstContract[recipientType];

    // Auth & Tenant Setup
    let tokenSet = await getXeroAccessToken();
    const tenantId = await getXeroTenantId();
    if (!tokenSet || !tenantId) {
      return res.status(401).json({ requiresReconnection: true });
    }

    // Convert token set to proper format for Xero SDK
    const tokenSetForXero = convertTokenSetForXero(tokenSet);
    xero.setTokenSet(tokenSetForXero);

    const [taxType, accountCode] = await Promise.all([
      getDefaultTaxType(xero, tenantId),
      getDefaultRevenueAccount(xero, tenantId),
    ]);

    const contactId = await findOrCreateContact(xero, tenantId, invoiceRecipient, recipientType);
    if (!contactId) {
      throw new Error("Contact resolution failed");
    }

    // Build Invoice Object
    const invoice = new Invoice();
    invoice.type = Invoice.TypeEnum.ACCREC;
    invoice.contact = new Contact();
    invoice.contact.contactID = contactId;
    invoice.date = invoiceDate || new Date().toISOString().split("T")[0];
    invoice.lineAmountTypes = LineAmountTypes.Exclusive;
    invoice.status = Invoice.StatusEnum.DRAFT;
    invoice.reference = reference || `Invoice for ${contracts.length} contracts`;

    // Add due date if provided
    if (dueDate) {
      invoice.dueDate = dueDate;
    }

    const allLineItems: LineItem[] = [];
    contracts.forEach(c => {
      const items = buildLineItems(c, taxType, accountCode);
      items.forEach(item => {
        const li = new LineItem();
        li.description = item.description;
        li.quantity = item.quantity;
        li.unitAmount = item.unitAmount;
        li.accountCode = item.accountCode;
        li.taxType = item.taxType;
        allLineItems.push(li);
      });
    });
    invoice.lineItems = allLineItems;

    // Logic for Update vs Create
    const existingInvoiceId = contracts[0]?.xeroInvoiceId;
    const isUpdateable = existingInvoiceId && contracts.every(c => c.xeroInvoiceId === existingInvoiceId);

    if (isUpdateable) {
      invoice.invoiceID = existingInvoiceId;
    }

    const response = await xero.accountingApi.updateOrCreateInvoices(
      tenantId, 
      { invoices: [invoice] }
    );
    const createdInvoice = response.body.invoices?.[0];

    if (!createdInvoice) {
      throw new Error("Xero returned no invoice data");
    }

    await Contract.updateMany(
      { _id: { $in: ids } },
      { 
        xeroInvoiceId: createdInvoice.invoiceID, 
        xeroInvoiceNumber: createdInvoice.invoiceNumber, 
        status: "Invoiced" 
      }
    );

    res.json({ 
      success: true, 
      data: { 
        invoiceNumber: createdInvoice.invoiceNumber, 
        invoiceId: createdInvoice.invoiceID,
        xeroUrl: `https://go.xero.com/organisationlogin/default.aspx?shortcode=${tenantId}`
      } 
    });
  } catch (error: any) {
    console.error("Create Invoice Error:", error);
    const statusCode = error.response?.statusCode || 500;
    res.status(statusCode).json({ 
      success: false, 
      message: error.message || "Failed to create invoice"
    });
  }
};