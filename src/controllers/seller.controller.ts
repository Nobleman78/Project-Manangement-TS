import { Request, Response } from "express";
import Seller from "../models/Seller";

/**
 * Interface for Pagination and Search Query
 */
interface SellerQuery {
  page?: string;
  limit?: string;
  legalName?: string;
  abn?: string;
  mainNgr?: string;
  dateFilter?: "all" | "today" | "lastWeek";
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  q?: string; // For the searchSellers route
  ids?: string; // For bulk delete
}

// Create Seller
export const createSeller = async (req: Request, res: Response) => {
  try {
    const {
      legalName,
      abn,
      additionalNgrs,
      accountNumber,
      email,
      authorityActFormPdf,
      address,
      mainNgr,
      contactName,
      phoneNumber,
      locationZone,
      bulkHandlerCredentials,
    } = req.body;

    const parsedBulkHandlerCredentials =
      typeof bulkHandlerCredentials === "string"
        ? JSON.parse(bulkHandlerCredentials)
        : bulkHandlerCredentials;

    const seller = await Seller.create({
      legalName,
      abn,
      additionalNgrs: Array.isArray(additionalNgrs) ? additionalNgrs : [additionalNgrs],
      accountNumber,
      email,
      address,
      mainNgr,
      contactName,
      phoneNumber,
      locationZone: Array.isArray(locationZone) ? locationZone : [locationZone],
      authorityActFormPdf,
      bulkHandlerCredentials: parsedBulkHandlerCredentials,
    });

    res.status(201).json({
      message: "Seller created successfully",
      seller,
    });
  } catch (err: any) {
    console.error("Error creating seller:", err);
    res.status(400).json({ message: "Seller creation failed", error: err.message });
  }
};

// Get Sellers with Pagination and Filters
export const getSellers = async (req: Request<{}, {}, {}, SellerQuery>, res: Response) => {
  try {
    const {
      page = "1",
      limit = "10",
      legalName,
      abn,
      mainNgr,
      dateFilter,
      sortBy = "createdAt",
      sortOrder = "desc",
    } = req.query;

    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);
    const skip = (pageNum - 1) * limitNum;

    let query: any = { isDeleted: { $ne: true } };
    const searchConditions: any[] = [];

    if (legalName) searchConditions.push({ legalName: { $regex: legalName, $options: "i" } });
    if (abn) searchConditions.push({ abn: { $regex: abn, $options: "i" } });
    if (mainNgr) searchConditions.push({ mainNgr: { $regex: mainNgr, $options: "i" } });

    if (searchConditions.length > 0) {
      query.$or = searchConditions;
    }

    if (dateFilter && dateFilter !== "all") {
      const date = new Date();
      if (dateFilter === "today") {
        date.setHours(0, 0, 0, 0);
        query.createdAt = { $gte: date };
      } else if (dateFilter === "lastWeek") {
        date.setDate(date.getDate() - 7);
        query.createdAt = { $gte: date };
      }
    }

    const sortObj: any = {};
    if (sortBy) {
      sortObj[sortBy] = sortOrder === "desc" ? -1 : 1;
    }

    const [sellers, totalCount] = await Promise.all([
      Seller.find(query).sort(sortObj).skip(skip).limit(limitNum).lean(),
      Seller.countDocuments(query),
    ]);

    res.json({
      data: {
        page: pageNum,
        totalPages: Math.ceil(totalCount / limitNum),
        total: totalCount,
        data: sellers,
      },
    });
  } catch (error: any) {
    res.status(500).json({ message: "Error fetching sellers", error: error.message });
  }
};

// Get Single Seller
export const getSeller = async (req: Request, res: Response) => {
  try {
    const seller = await Seller.findById(req.params.id);
    if (!seller) return res.status(404).json({ message: "Not found" });
    res.json(seller);
  } catch (err: any) {
    res.status(500).json(err);
  }
};

// Update Seller
export const updateSeller = async (req: Request, res: Response) => {
  try {
    const seller = await Seller.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!seller) return res.status(404).json({ message: "Not found" });
    res.json(seller);
  } catch (err: any) {
    res.status(400).json(err);
  }
};

// Search Sellers (Simplified Search)
export const searchSellers = async (req: Request<{}, {}, {}, SellerQuery>, res: Response) => {
  try {
    const q = req.query.q || "";
    const sellers = await Seller.find({
      $or: [
        { legalName: new RegExp(q, "i") },
        { abn: new RegExp(q, "i") },
        { mainNgr: new RegExp(q, "i") },
      ],
    }).limit(10);
    res.json({ data: sellers });
  } catch (err: any) {
    res.status(500).json(err);
  }
};

// --- Trash & Restore Logic ---

export const trashSeller = async (req: Request, res: Response) => {
  try {
    const b = await Seller.findByIdAndUpdate(
      req.params.id,
      { isDeleted: true, deletedAt: new Date() },
      { new: true }
    );
    if (!b) return res.status(404).json({ message: "Not found" });
    res.json({ message: "Moved to rubbish bin", b });
  } catch (err: any) {
    res.status(500).json(err);
  }
};

export const getTrashSellers = async (_req: Request, res: Response) => {
  try {
    const list = await Seller.find({ isDeleted: true }).sort({ deletedAt: -1 });
    res.json(list);
  } catch (err: any) {
    res.status(500).json(err);
  }
};

export const restoreSeller = async (req: Request, res: Response) => {
  try {
    const b = await Seller.findByIdAndUpdate(
      req.params.id,
      { isDeleted: false, deletedAt: null },
      { new: true }
    );
    if (!b) return res.status(404).json({ message: "Not found" });
    res.json({ message: "Restored", b });
  } catch (err: any) {
    res.status(500).json(err);
  }
};

export const deleteSeller = async (req: Request, res: Response) => {
  try {
    await Seller.findByIdAndDelete(req.params.id);
    res.json({ message: "Permanently deleted" });
  } catch (err: any) {
    res.status(500).json(err);
  }
};

export const bulkDeleteSellers = async (req: Request<{}, {}, {}, SellerQuery>, res: Response) => {
  try {
    const ids = (req.query.ids || "").split(",").filter(Boolean);
    await Seller.deleteMany({ _id: { $in: ids } });
    res.json({ message: `Deleted ${ids.length} sellers` });
  } catch (err: any) {
    res.status(500).json(err);
  }
};