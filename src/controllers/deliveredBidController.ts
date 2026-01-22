import { Request, Response } from "express";
import { Parser } from "json2csv";
import moment from "moment";
import DeliveredBid from "../models/DeliveredBid";

// Type definitions
interface MonthlyValues {
    January?: number | null;
    February?: number | null;
    March?: number | null;
    April?: number | null;
    May?: number | null;
    June?: number | null;
    July?: number | null;
    August?: number | null;
    September?: number | null;
    October?: number | null;
    November?: number | null;
    December?: number | null;
}

interface CreateOrUpdateDeliveredBidBody {
    label: string;
    season: string;
    date: string;
    monthlyValues?: MonthlyValues;
}

interface GetDeliveredBidsQuery {
    season?: string;
    date?: string;
}

interface ExportDeliveredBidsQuery {
    season?: string;
    startDate?: string;
    endDate?: string;
}

const ALLOWED_MONTHS: (keyof MonthlyValues)[] = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
];

export const createOrUpdateDeliveredBid = async (
    req: Request<{}, {}, CreateOrUpdateDeliveredBidBody>,
    res: Response
): Promise<Response> => {
    try {
        const { label, season, date, monthlyValues } = req.body;

        if (!label || !season || !date) {
            return res
                .status(400)
                .json({ message: "label, season, and date are required." });
        }

        // Parse and validate date
        let parsedDate: Date;
        try {
            parsedDate = new Date(date);
            if (isNaN(parsedDate.getTime())) {
                throw new Error("Invalid date");
            }
        } catch (error) {
            return res.status(400).json({ message: "Invalid date format." });
        }

        // Prepare update payload
        const monthlyUpdates: Record<string, number | null> = {};

        // Validate and process monthlyValues
        if (
            monthlyValues &&
            typeof monthlyValues === "object" &&
            monthlyValues !== null
        ) {
            for (const key of Object.keys(monthlyValues)) {
                if (ALLOWED_MONTHS.includes(key as keyof MonthlyValues)) {
                    const value = monthlyValues[key as keyof MonthlyValues];

                    // Allow 0, null, or empty string to clear/set the value
                    if (value === null || (value as any) === "") {
                        monthlyUpdates[`monthlyValues.${key}`] = null;
                    } else if (value !== undefined) {
                        const numValue = Number(value);
                        // FIXED: Changed || to && to properly allow 0
                        if (!isNaN(numValue)) {
                            monthlyUpdates[`monthlyValues.${key}`] = numValue;
                        }
                    }
                } else {
                    // console.warn(`Ignoring invalid month key: ${key}`);
                }
            }
        } else if (monthlyValues !== undefined) {
            return res
                .status(400)
                .json({ message: "monthlyValues must be an object if provided." });
        }

        // console.log("Update payload:", monthlyUpdates);

        const updatedBid = await DeliveredBid.findOneAndUpdate(
            { label, season, date: parsedDate },
            {
                $set: {
                    ...monthlyUpdates,
                    updatedAt: new Date(),
                },
            },
            { upsert: true, new: true, setDefaultsOnInsert: true }
        );

        return res.status(200).json({
            success: true,
            data: updatedBid,
        });
    } catch (error) {
        console.error("Error in createOrUpdateDeliveredBid:", error);
        const message = error instanceof Error ? error.message : "Unknown error";
        return res.status(500).json({
            success: false,
            message,
        });
    }
};

export const getDeliveredBids = async (
    req: Request<{}, {}, {}, GetDeliveredBidsQuery>,
    res: Response
): Promise<Response> => {
    try {
        const { season, date } = req.query;

        const filter: Record<string, any> = {};

        // season filtering
        if (season) {
            filter.season = season;
        }
        if (date) {
            filter.date = new Date(date);
        }

        const bids = await DeliveredBid.find(filter);
        return res.status(200).json({ data: bids });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown error";
        return res.status(500).json({ message });
    }
};

export const getDeliveredBid = async (
    req: Request<{ id: string }>,
    res: Response
): Promise<Response> => {
    try {
        const bid = await DeliveredBid.findById(req.params.id);
        if (!bid) {
            return res.status(404).json({ message: "Not found" });
        }
        return res.json(bid);
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown error";
        return res.status(500).json({ message });
    }
};

export const deleteDeliveredBid = async (
    req: Request<{ id: string }>,
    res: Response
): Promise<Response> => {
    try {
        await DeliveredBid.findByIdAndDelete(req.params.id);
        return res.json({ message: "Deleted successfully" });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown error";
        return res.status(500).json({ message });
    }
};

// Export to CSV
export const exportDeliveredBidsCSV = async (
    req: Request<{}, {}, {}, ExportDeliveredBidsQuery>,
    res: Response
): Promise<Response | void> => {
    try {
        const { season, startDate, endDate } = req.query;

        const filter: Record<string, any> = {};
        if (season) {
            filter.season = season;
        }

        if (startDate && endDate) {
            filter.date = {
                $gte: moment.utc(startDate).startOf("day").toDate(),
                $lte: moment.utc(endDate).endOf("day").toDate(),
            };
        }

        const bids = await DeliveredBid.find(filter).lean();

        if (!bids.length) {
            return res.status(404).json({ message: "No data found for export." });
        }

        // Flatten data for CSV
        const data = bids.map((bid) => ({
            Label: bid.label,
            Season: bid.season,
            ...bid.monthlyValues,
            UpdatedAt: bid.updatedAt,
        }));

        const fields = [
            "Label",
            "Season",
            "January",
            "February",
            "March",
            "April",
            "May",
            "June",
            "July",
            "August",
            "September",
            "October",
            "November",
            "December",
            "UpdatedAt",
        ];

        const parser = new Parser({ fields });
        const csv = parser.parse(data);

        res.header("Content-Type", "text/csv");
        res.attachment(`delivered_bids_${season || "all"}_${Date.now()}.csv`);
        return res.send(csv);
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown error";
        return res.status(500).json({ message });
    }
};