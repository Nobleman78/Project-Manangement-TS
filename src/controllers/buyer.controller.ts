import { Request, Response } from "express";
import Buyer from "../models/Buyer";

// Helper to handle error messaging safely
const getErrorMessage = (error: unknown) => 
  error instanceof Error ? error.message : String(error);

export const createBuyer = async (req: Request, res: Response) => {
  try {
    const buyer = await Buyer.create(req.body);
    res.status(201).json(buyer);
  } catch (error) {
    res.status(400).json({ message: "Buyer creation failed", error: getErrorMessage(error) });
  }
};

export const getBuyers = async (req: Request, res: Response) => {
  try {
    const {
      page = 1,
      limit = 10,
      name,
      abn,
      dateFilter,
      sortBy = "createdAt",
      sortOrder = "desc",
    } = req.query;

    const pageNum = parseInt(page as string, 10);
    const limitNum = parseInt(limit as string, 10);
    const skip = (pageNum - 1) * limitNum;

    let query: any = { isDeleted: { $ne: true } };
    const searchConditions: any[] = [];

    if (name) searchConditions.push({ name: { $regex: name as string, $options: "i" } });
    if (abn) searchConditions.push({ abn: { $regex: abn as string, $options: "i" } });

    if (searchConditions.length > 0) query.$or = searchConditions;

    if (dateFilter && dateFilter !== "all") {
      const now = new Date();
      if (dateFilter === "today") {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        query.createdAt = { $gte: today };
      } else if (dateFilter === "lastWeek") {
        const lastWeek = new Date();
        lastWeek.setDate(lastWeek.getDate() - 7);
        query.createdAt = { $gte: lastWeek };
      }
    }

    const sortObj: any = {};
    if (sortBy) {
      sortObj[sortBy as string] = sortOrder === "desc" ? -1 : 1;
    }

    const [buyers, totalCount] = await Promise.all([
      Buyer.find(query).sort(sortObj).skip(skip).limit(limitNum).lean(),
      Buyer.countDocuments(query),
    ]);

    const totalPages = Math.ceil(totalCount / limitNum);

    res.json({
      data: {
        page: pageNum,
        totalPages,
        total: totalCount,
        data: buyers,
      },
    });
  } catch (error) {
    console.error("Error fetching buyers:", error);
    res.status(500).json({ message: "Error fetching buyers", error: getErrorMessage(error) });
  }
};

export const getBuyer = async (req: Request, res: Response) => {
  try {
    const buyer = await Buyer.findById(req.params.id);
    if (!buyer) return res.status(404).json({ message: "Not found" });
    res.json(buyer);
  } catch (err) {
    res.status(500).json({ error: getErrorMessage(err) });
  }
};

export const updateBuyer = async (req: Request, res: Response) => {
  try {
    const buyer = await Buyer.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!buyer) return res.status(404).json({ message: "Not found" });
    res.json(buyer);
  } catch (err) {
    res.status(400).json({ error: getErrorMessage(err) });
  }
};

export const deleteBuyer = async (req: Request, res: Response) => {
  try {
    await Buyer.findByIdAndDelete(req.params.id);
    res.json({ message: "Buyer deleted" });
  } catch (err) {
    res.status(500).json({ error: getErrorMessage(err) });
  }
};

export const searchBuyers = async (req: Request, res: Response) => {
  try {
    const q = (req.query.q as string) || "";
    const buyers = await Buyer.find({
      $or: [{ name: new RegExp(q, "i") }, { abn: new RegExp(q, "i") }],
    });
    res.json({ data: buyers });
  } catch (err) {
    res.status(500).json({ error: getErrorMessage(err) });
  }
};

export const trashBuyer = async (req: Request, res: Response) => {
  try {
    const b = await Buyer.findByIdAndUpdate(
      req.params.id,
      { isDeleted: true, deletedAt: new Date() },
      { new: true }
    );
    if (!b) return res.status(404).json({ message: "Not found" });
    res.json({ message: "Moved to rubbish bin", b });
  } catch (err) {
    res.status(500).json({ error: getErrorMessage(err) });
  }
};

export const getTrashBuyers = async (_req: Request, res: Response) => {
  try {
    const list = await Buyer.find({ isDeleted: true }).sort({ deletedAt: -1 });
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: getErrorMessage(err) });
  }
};

export const restoreBuyer = async (req: Request, res: Response) => {
  try {
    const b = await Buyer.findByIdAndUpdate(
      req.params.id,
      { isDeleted: false, deletedAt: null },
      { new: true }
    );
    if (!b) return res.status(404).json({ message: "Not found" });
    res.json({ message: "Restored", b });
  } catch (err) {
    res.status(500).json({ error: getErrorMessage(err) });
  }
};

export const deleteBuyerPermanent = async (req: Request, res: Response) => {
  try {
    await Buyer.findByIdAndDelete(req.params.id);
    res.json({ message: "Permanently deleted" });
  } catch (err) {
    res.status(500).json({ error: getErrorMessage(err) });
  }
};

export const bulkDeleteBuyers = async (req: Request, res: Response) => {
  try {
    const ids = ((req.query.ids as string) || "").split(",").filter(Boolean);
    await Buyer.deleteMany({ _id: { $in: ids } });
    res.json({ message: `Deleted ${ids.length} buyers` });
  } catch (err) {
    res.status(500).json({ error: getErrorMessage(err) });
  }
};