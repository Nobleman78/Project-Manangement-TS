import { Request, Response } from "express";
import moment from "moment";
import Contract from "../models/Contract"; // Ensure your Contract model is also converted to TS

// 1. Define the Interface for the Contract (Adjust based on your actual Schema)
interface IContract {
  status: string;
  brokerRate: string | number;
  tonnes: string | number;
  brokeragePayableBy: string;
  contractDate?: Date;
  createdAt: Date;
  contractNumber: string;
  commodity: string;
  priceExGST: number;
  isDeleted: boolean;
}

// 2. Helper to handle calculation logic with types
const calculateCommission = (contracts: IContract[]): number => {
  return contracts.reduce((sum, contract) => {
    if (contract.status === "Complete" || contract.status === "Invoiced") {
      const rate = typeof contract.brokerRate === "string" ? parseFloat(contract.brokerRate) : contract.brokerRate;
      const tonnes = typeof contract.tonnes === "string" ? parseFloat(contract.tonnes) : contract.tonnes;
      let multiplier = 0;

      const payableBy = contract.brokeragePayableBy;
      if (payableBy === "Buyer & Seller" || payableBy === "Seller & Buyer") {
        multiplier = 2;
      } else if (payableBy === "Buyer" || payableBy === "Seller") {
        multiplier = 1;
      }
      
      return sum + (rate || 0) * (tonnes || 0) * multiplier;
    }
    return sum;
  }, 0);
};

// 3. Exported Controller Functions
export const getDashboardSummary = async (req: Request, res: Response) => {
  try {
    const today = moment().startOf("day");
    const weekStart = moment().startOf("isoWeek");

    // Cast result to IContract array
    const allContracts = await Contract.find({ isDeleted: false }) as unknown as IContract[];

    const todayContracts = allContracts.filter((c) =>
      moment(c.contractDate ? c.contractDate : c.createdAt).isSame(today, "day")
    );

    const weekContracts = allContracts.filter((c) =>
      moment(c.contractDate ? c.contractDate : c.createdAt).isSameOrAfter(weekStart)
    );

    const dailyCommission = calculateCommission(todayContracts);
    const weeklyCommission = calculateCommission(weekContracts);
    const completed = allContracts.filter((c) => c.status === "Complete" || c.status === "Invoiced");
    const incomplete = allContracts.filter((c) => c.status === "Incomplete");

    res.json({
      dailyCommission,
      weeklyCommission,
      totalContracts: allContracts.length,
      completedContracts: completed.length,
      uncompleteContracts: incomplete.length,
      todayContracts: todayContracts.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error fetching dashboard summary";
    res.status(500).json({ message, error });
  }
};

export const getHistoricalData = async (req: Request, res: Response) => {
  try {
    const today = moment().startOf("day");
    const contracts = await Contract.find({
      createdAt: { $gte: today.clone().subtract(7, "days").toDate() },
      isDeleted: false,
    }).sort({ createdAt: -1 }) as unknown as IContract[];

    const historicalData = contracts.map((c) => ({
      contractNumber: c.contractNumber,
      contractName: c.commodity,
      time: moment(c.createdAt).format("hh:mm A"),
      commission: calculateCommission([c]),
      price: c.priceExGST,
    }));

    res.json({
      historicalCommissions: historicalData,
      historicalContracts: historicalData,
      historicalPrices: historicalData,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error fetching historical data";
    res.status(500).json({ message, err });
  }
};

export const getProgressChartData = async (req: Request, res: Response) => {
  try {
    const contracts = await Contract.find({ isDeleted: false }) as unknown as IContract[];
    const done = contracts.filter((c) => c.status === "Complete").length;
    const notDone = contracts.length - done;

    res.json({
      data: { done, notDone },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error fetching progress data";
    res.status(500).json({ message, err });
  }
};