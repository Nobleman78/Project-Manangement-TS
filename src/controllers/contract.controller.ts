import { Request, Response } from "express";
import Contract from "../models/Contract";
import Seller from "../models/Seller";
import Buyer from "../models/Buyer";

interface ContractQuery {
  commodity?: string;
  grade?: string;
  contractNumber?: string;
  tonnes?: string;
  ngrNumber?: string;
  buyerName?: string;
  sellerName?: string;
  status?: string;
  page?: string;
  limit?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

// Helper: Generate Next Contract Number
export const generateNextContractNumberV2 = async (): Promise<string> => {
  try {
    const result = await Contract.aggregate([
      { $match: { contractNumber: { $regex: /^JZ\d{5}$/ } } },
      {
        $addFields: {
          numericPart: { $toInt: { $substr: ["$contractNumber", 2, 5] } },
        },
      },
      { $sort: { numericPart: -1 } },
      { $limit: 1 },
    ]);

    let nextSequence = 2633;
    if (result.length > 0 && result[0].numericPart) {
      nextSequence = result[0].numericPart + 1;
    }
    return `JZ${String(nextSequence).padStart(5, "0")}`;
  } catch (error) {
    const fallbackNumber = Math.max(2633, parseInt(Date.now().toString().slice(-5)));
    return `JZ${String(fallbackNumber).padStart(5, "0")}`;
  }
};

// @desc Create a new contract
export const createContract = async (req: Request, res: Response) => {
  try {
    const data = req.body;
    if (!data.contractDate) {
      return res.status(400).json({ message: "contractDate is required." });
    }

    const parsedDate = new Date(data.contractDate);
    if (isNaN(parsedDate.getTime())) {
      return res.status(400).json({ message: "Invalid contractDate format." });
    }
    data.contractDate = parsedDate;

    // Type-safe access to multer fields
    const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;
    if (files) {
      if (files.attachedSellerContract) data.attachedSellerContract = files.attachedSellerContract[0].filename;
      if (files.attachedBuyerContract) data.attachedBuyerContract = files.attachedBuyerContract[0].filename;
    }

    const contract = new Contract(data);
    await contract.save();
    res.status(201).json(contract);
  } catch (error: any) {
    res.status(500).json({ message: "Error creating contract", error: error.message });
  }
};

// @desc Get next contract number
export const getNextContractNumber = async (_req: Request, res: Response) => {
  try {
    const nextContractNumber = await generateNextContractNumberV2();
    res.status(200).json({ data: { nextContractNumber, success: true } });
  } catch (error: any) {
    res.status(500).json({ message: "Error getting next number", error: error.message, success: false });
  }
};

// @desc Get all contracts with filters
export const getAllContracts = async (req: Request<{}, {}, {}, ContractQuery>, res: Response) => {
  try {
    const {
      commodity, grade, contractNumber, tonnes, ngrNumber,
      buyerName, sellerName, status, page = "1", limit = "10",
      sortBy = "createdAt", sortOrder = "desc"
    } = req.query;

    const filter: any = { isDeleted: false };

    if (commodity) filter.commodity = new RegExp(commodity, "i");
    if (grade) filter.grade = new RegExp(grade, "i");
    if (contractNumber) filter.contractNumber = new RegExp(contractNumber, "i");
    if (status) filter.status = status;

    if (tonnes && !isNaN(Number(tonnes))) filter.tonnes = Number(tonnes);

    if (ngrNumber) {
      const ngrVal = Number(ngrNumber);
      filter.ngrNumber = !isNaN(ngrVal) ? ngrVal : new RegExp(ngrNumber, "i");
    }

    // Logic for Buyer/Seller Name filtering
    if (buyerName) {
      const buyers = await Buyer.find({
        $or: [{ name: new RegExp(buyerName, "i") }, { legalName: new RegExp(buyerName, "i") }]
      }).select("_id");
      filter.buyer = { $in: buyers.map(b => b._id) };
    }

    if (sellerName) {
      const sellers = await Seller.find({
        $or: [{ legalName: new RegExp(sellerName, "i") }, { contactName: { $elemMatch: { name: new RegExp(sellerName, "i") } } }]
      }).select("_id");
      filter.seller = { $in: sellers.map(s => s._id) };
    }

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;
    const sort = { [sortBy]: sortOrder === "asc" ? 1 : -1 };

    const [data, total] = await Promise.all([
      Contract.find(filter).populate("buyer seller").sort(sort as any).skip(skip).limit(limitNum),
      Contract.countDocuments(filter),
    ]);

    res.json({
      data: {
        page: pageNum,
        totalPages: Math.ceil(total / limitNum),
        total,
        data,
      },
    });
  } catch (error: any) {
    res.status(500).json({ message: "Error fetching contracts", error: error.message });
  }
};

// @desc Bulk Update
export const bulkUpdateContractStatus = async (req: Request, res: Response) => {
  const { contractIds, status } = req.body;
  const validStatuses = ["Complete", "Incomplete", "Manually-Invoiced", "Draft"];

  if (!contractIds || !Array.isArray(contractIds) || !validStatuses.includes(status)) {
    return res.status(400).json({ message: "Invalid input or status" });
  }

  try {
    const result = await Contract.updateMany(
      { _id: { $in: contractIds } },
      { $set: { status, updatedAt: new Date() } }
    );
    res.status(200).json({ message: "Updated successfully", modifiedCount: result.modifiedCount });
  } catch (error: any) {
    res.status(500).json({ message: "Bulk update failed", error: error.message });
  }
};

// @desc Trash Management
export const softDeleteContract = async (req: Request, res: Response) => {
  try {
    const contract = await Contract.findByIdAndUpdate(req.params.id, { isDeleted: true, deletedAt: new Date() }, { new: true });
    if (!contract) return res.status(404).json({ message: "Contract not found" });
    res.json({ message: "Moved to trash", contract });
  } catch (error: any) {
    res.status(500).json(error);
  }
};

// Permanent Delete
export const hardDeleteContract = async (req: Request, res: Response) => {
  try {
    const deleted = await Contract.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: "Not found" });
    res.json({ message: "Permanently removed" });
  } catch (error: any) {
    res.status(500).json(error);
  }
};

// Additional Standard Get/Update exports
export const getContractById = async (req: Request, res: Response) => {
  try {
    const contract = await Contract.findById(req.params.id).populate("buyer seller");
    if (!contract || contract.isDeleted) return res.status(404).json({ message: "Not found" });
    res.status(200).json(contract);
  } catch (error: any) {
    res.status(500).json({ message: "Error", error: error.message });
  }
};

export const updateContract = async (req: Request, res: Response) => {
    try {
        const updated = await Contract.findByIdAndUpdate(req.params.id, req.body, { new: true });
        if (!updated) return res.status(404).json({ message: "Not found" });
        res.status(200).json(updated);
    } catch (error: any) {
        res.status(500).json(error);
    }
};

export const deleteContract = async (req: Request, res: Response) => {
    try {
        await Contract.findByIdAndDelete(req.params.id);
        res.status(200).json({ message: "Deleted" });
    } catch (error: any) {
        res.status(500).json(error);
    }
};

export const getDeletedContracts = async (_req: Request, res: Response) => {
    try {
        const trash = await Contract.find({ isDeleted: true }).sort({ deletedAt: -1 });
        res.json(trash);
    } catch (error: any) {
        res.status(500).json(error);
    }
};

export const restoreContract = async (req: Request, res: Response) => {
    try {
        const contract = await Contract.findByIdAndUpdate(req.params.id, { isDeleted: false, deletedAt: null }, { new: true });
        if (!contract) return res.status(404).json({ message: "Not found" });
        res.json({ message: "Restored", contract });
    } catch (error: any) {
        res.status(500).json(error);
    }
};