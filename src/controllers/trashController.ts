import { Request, Response } from "express";
import Buyer from "../models/Buyer";
import Seller from "../models/Seller";
import Contract from "../models/Contract";

/**
 * Interface for the aggregate Trash Bin response
 */
interface ITrashResult {
  buyers: any[];
  sellers: any[];
  contracts: any[];
  pagination: {
    currentPage: number;
    itemsPerPage: number;
    totalPages: number;
    totalItems: number;
  };
  summary: {
    totalBuyers: number;
    totalSellers: number;
    totalContracts: number;
    totalDeleted: number;
  };
}

interface TrashQuery {
  type?: "buyers" | "sellers" | "contracts";
  page?: string;
  limit?: string;
}

// @desc Get all items in trash with optional type filtering and pagination
export const getTrashBin = async (req: Request<{}, {}, {}, TrashQuery>, res: Response) => {
  const { type, page = "1", limit = "10" } = req.query;

  try {
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    const result: ITrashResult = {
      buyers: [],
      sellers: [],
      contracts: [],
      pagination: {
        currentPage: pageNum,
        itemsPerPage: limitNum,
        totalPages: 0,
        totalItems: 0,
      },
      summary: {
        totalBuyers: 0,
        totalSellers: 0,
        totalContracts: 0,
        totalDeleted: 0,
      },
    };

    // Get summary counts
    const [totalBuyers, totalSellers, totalContracts] = await Promise.all([
      Buyer.countDocuments({ isDeleted: true }),
      Seller.countDocuments({ isDeleted: true }),
      Contract.countDocuments({ isDeleted: true }),
    ]);

    result.summary = {
      totalBuyers,
      totalSellers,
      totalContracts,
      totalDeleted: totalBuyers + totalSellers + totalContracts,
    };

    if (type === "buyers") {
      result.buyers = await Buyer.find({ isDeleted: true }).skip(skip).limit(limitNum).sort({ deletedAt: -1 });
      result.pagination.totalItems = totalBuyers;
      result.pagination.totalPages = Math.ceil(totalBuyers / limitNum);
    } 
    else if (type === "sellers") {
      result.sellers = await Seller.find({ isDeleted: true }).skip(skip).limit(limitNum).sort({ deletedAt: -1 });
      result.pagination.totalItems = totalSellers;
      result.pagination.totalPages = Math.ceil(totalSellers / limitNum);
    } 
    else if (type === "contracts") {
      result.contracts = await Contract.find({ isDeleted: true }).skip(skip).limit(limitNum).sort({ deletedAt: -1 });
      result.pagination.totalItems = totalContracts;
      result.pagination.totalPages = Math.ceil(totalContracts / limitNum);
    } 
    else {
      // Mixed mode pagination
      const totalItems = result.summary.totalDeleted;
      result.pagination.totalItems = totalItems;
      result.pagination.totalPages = Math.ceil(totalItems / limitNum);

      if (totalItems > 0) {
        const [buyersData, sellersData, contractsData] = await Promise.all([
          Buyer.find({ isDeleted: true }).sort({ deletedAt: -1 }).lean(),
          Seller.find({ isDeleted: true }).sort({ deletedAt: -1 }).lean(),
          Contract.find({ isDeleted: true }).sort({ deletedAt: -1 }).lean(),
        ]);

        const allItems = [
          ...buyersData.map((item) => ({ ...item, itemType: "Buyer" })),
          ...sellersData.map((item) => ({ ...item, itemType: "Seller" })),
          ...contractsData.map((item) => ({ ...item, itemType: "Contract" })),
        ];

        // Sort by deletedAt desc
        allItems.sort((a, b) => new Date(b.deletedAt!).getTime() - new Date(a.deletedAt!).getTime());

        const paginatedItems = allItems.slice(skip, skip + limitNum);

        result.buyers = paginatedItems.filter((i) => i.itemType === "Buyer");
        result.sellers = paginatedItems.filter((i) => i.itemType === "Seller");
        result.contracts = paginatedItems.filter((i) => i.itemType === "Contract");
      }
    }

    res.status(200).json({ data: { data: result, success: true } });
  } catch (error: any) {
    res.status(500).json({ message: "Server error", success: false, error: error.message });
  }
};

// @desc Bulk permanent delete
export const bulkDeleteTrash = async (req: Request, res: Response) => {
  const { buyers = [], sellers = [], contracts = [] } = req.body;
  try {
    const [buyerRes, sellerRes, contractRes] = await Promise.all([
      buyers.length ? Buyer.deleteMany({ _id: { $in: buyers } }) : Promise.resolve({ deletedCount: 0 }),
      sellers.length ? Seller.deleteMany({ _id: { $in: sellers } }) : Promise.resolve({ deletedCount: 0 }),
      contracts.length ? Contract.deleteMany({ _id: { $in: contracts } }) : Promise.resolve({ deletedCount: 0 }),
    ]);

    res.status(200).json({
      message: "Bulk delete successful",
      deleted: {
        buyers: buyerRes.deletedCount,
        sellers: sellerRes.deletedCount,
        contracts: contractRes.deletedCount,
      },
    });
  } catch (error: any) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// @desc Empty all collections of deleted items
export const emptyAllTrash = async (_req: Request, res: Response) => {
  try {
    const [b, s, c] = await Promise.all([
      Buyer.deleteMany({ isDeleted: true }),
      Seller.deleteMany({ isDeleted: true }),
      Contract.deleteMany({ isDeleted: true }),
    ]);

    res.status(200).json({
      success: true,
      deletedCounts: { buyers: b.deletedCount, sellers: s.deletedCount, contracts: c.deletedCount },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: "Failed", error: error.message });
  }
};

// @desc Bulk restore items
export const bulkRestoreTrash = async (req: Request, res: Response) => {
  const { itemIds = [] } = req.body;
  if (!itemIds.length) return res.status(400).json({ message: "No IDs provided" });

  try {
    const query = { _id: { $in: itemIds }, isDeleted: true };
    const update = { isDeleted: false, deletedAt: null };

    const [b, s, c] = await Promise.all([
      Buyer.updateMany(query, update),
      Seller.updateMany(query, update),
      Contract.updateMany(query, update),
    ]);

    const total = b.modifiedCount + s.modifiedCount + c.modifiedCount;
    res.status(200).json({ message: "Restored", total });
  } catch (error: any) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// @desc Permanent delete by specific IDs
export const permanentDeleteTrash = async (req: Request, res: Response) => {
  const { ids = [] } = req.body;
  if (!Array.isArray(ids) || !ids.length) return res.status(400).json({ message: "No IDs provided" });

  try {
    const [b, s, c] = await Promise.all([
      Buyer.deleteMany({ _id: { $in: ids } }),
      Seller.deleteMany({ _id: { $in: ids } }),
      Contract.deleteMany({ _id: { $in: ids } }),
    ]);

    const total = b.deletedCount + s.deletedCount + c.deletedCount;
    res.status(200).json({ totalDeleted: total });
  } catch (error: any) {
    res.status(500).json({ message: "Error", error: error.message });
  }
};