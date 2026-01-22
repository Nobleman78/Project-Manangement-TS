import { Request, Response } from "express";
import { Parser } from "json2csv";
import moment from "moment";
import PortZoneBid from "../models/PortZoneBid";

// Define an interface for the filter to avoid 'any'
interface BidFilter {
  season?: string;
  date?: { $gte: Date; $lt: Date };
  updatedAt?: { $gte: Date; $lte: Date };
}

// Create or update port zone bid by label+season+date
export const createOrUpdatePortZoneBid = async (req: Request, res: Response) => {
  try {
    const { label, season, date } = req.body;

    if (!label || !season || !date) {
      return res
        .status(400)
        .json({ message: "label, season, and date are required." });
    }

    const parsedDate = moment.utc(date);
    const startOfDay = parsedDate.clone().startOf("day").toDate();
    const endOfDay = parsedDate.clone().endOf("day").toDate();

    const updatedBid = await PortZoneBid.findOneAndUpdate(
      { label, season, date: { $gte: startOfDay, $lt: endOfDay } },
      req.body,
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    res.status(200).json({ data: updatedBid });
  } catch (error: any) {
    if (error.code === 11000) {
      return res
        .status(400)
        .json({ message: "Duplicate entry for label, season and date" });
    }
    res.status(500).json({ message: error.message });
  }
};

// Get all port zone bids (with query support)
export const getPortZoneBids = async (req: Request, res: Response) => {
  try {
    const { season, date, startDate, endDate } = req.query;
    const filter: BidFilter = {};

    if (season) {
      filter.season = season as string;
    }

    if (date) {
      const parsedDate = moment.utc(date as string).startOf('day').toDate();
      const nextDay = moment.utc(parsedDate).add(1, 'day').toDate();
      filter.date = { $gte: parsedDate, $lt: nextDay };
    }

    if (startDate && endDate) {
      const start = moment.utc(startDate as string).startOf('day').toDate();
      const end = moment.utc(endDate as string).endOf('day').toDate();
      filter.updatedAt = { $gte: start, $lte: end };
    }

    const bids = await PortZoneBid.find(filter);
    res.status(200).json({ data: bids || [] });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

// Get specific port zone bid by ID
export const getPortZoneBid = async (req: Request, res: Response) => {
  try {
    const bid = await PortZoneBid.findById(req.params.id);
    if (!bid) {
      return res.status(404).json({ message: "Not found" });
    }
    res.json({ data: bid });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

// Delete a port zone bid
export const deletePortZoneBid = async (req: Request, res: Response) => {
  try {
    await PortZoneBid.findByIdAndDelete(req.params.id);
    res.json({ message: "Deleted successfully" });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

// Export port zone bids to CSV
export const exportPortZoneBidsCSV = async (req: Request, res: Response) => {
  try {
    const { season, startDate, endDate } = req.query;
    const filter: BidFilter = {};

    if (season) filter.season = season as string;
    if (startDate && endDate) {
      filter.updatedAt = {
        $gte: new Date(startDate as string),
        $lte: new Date(endDate as string),
      };
    }

    const bids = await PortZoneBid.find(filter).lean();

    if (!bids || bids.length === 0) {
      return res.status(404).json({ message: "No data found for export." });
    }

    const bidTypes = [
      "APW1", "H1", "H2", "AUH2", "ASW1", "AGP1", "SFW1", 
      "BAR1", "MA1", "CM1", "COMD", "CANS", "FIEV", "NIP/HAL"
    ];

    const data = bids.map((bid: any) => {
      const row: any = {
        PortZone: bid.label,
        Season: bid.season,
        UpdatedAt: bid.updatedAt,
      };
      bidTypes.forEach((type) => {
        row[type] = bid[type] || "";
      });
      return row;
    });

    const fields = ["PortZone", "Season", ...bidTypes, "UpdatedAt"];
    const parser = new Parser({ fields });
    const csv = parser.parse(data);

    res.header("Content-Type", "text/csv");
    res.attachment(`port_zone_bids_${season || "all"}_${Date.now()}.csv`);
    return res.send(csv);
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};