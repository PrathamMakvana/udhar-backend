const CreditItem = require("../models/CreditItem");
const User = require("../models/User");

// Generate sales report
exports.generateSalesReport = async (req, res) => {
  try {
    const { startDate, endDate, customerId } = req.query;
    const shopkeeperId = req.user._id;

    // Build filter
    const filter = { shopkeeperId };

    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = new Date(startDate);
      if (endDate) filter.date.$lte = new Date(endDate);
    }

    if (customerId) {
      filter.customerId = customerId;
    }

    // Get all credits for the period
    const credits = await CreditItem.find(filter)
      .populate("customerId", "name mobile")
      .sort({ date: 1 });

    // Calculate totals
    const totals = await CreditItem.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          totalAmount: { $sum: "$total" },
          totalPaid: {
            $sum: {
              $cond: [{ $eq: ["$isPaid", true] }, "$total", 0],
            },
          },
          totalOutstanding: {
            $sum: {
              $cond: [{ $eq: ["$isPaid", false] }, "$total", 0],
            },
          },
          totalItems: { $sum: 1 },
        },
      },
    ]);

    // Group by date
    const dailyReport = await CreditItem.aggregate([
      { $match: filter },
      {
        $group: {
          _id: {
            $dateToString: { format: "%Y-%m-%d", date: "$date" },
          },
          date: { $first: "$date" },
          totalAmount: { $sum: "$total" },
          paidAmount: {
            $sum: {
              $cond: [{ $eq: ["$isPaid", true] }, "$total", 0],
            },
          },
          outstandingAmount: {
            $sum: {
              $cond: [{ $eq: ["$isPaid", false] }, "$total", 0],
            },
          },
          transactionCount: { $sum: 1 },
          items: { $push: "$$ROOT" },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    // Group by customer
    const customerReport = await CreditItem.aggregate([
      { $match: filter },
      {
        $group: {
          _id: "$customerId",
          totalAmount: { $sum: "$total" },
          paidAmount: {
            $sum: {
              $cond: [{ $eq: ["$isPaid", true] }, "$total", 0],
            },
          },
          outstandingAmount: {
            $sum: {
              $cond: [{ $eq: ["$isPaid", false] }, "$total", 0],
            },
          },
          transactionCount: { $sum: 1 },
        },
      },
      { $sort: { totalAmount: -1 } },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "customer",
        },
      },
      { $unwind: "$customer" },
      {
        $project: {
          customerId: "$_id",
          customerName: "$customer.name",
          customerMobile: "$customer.mobile",
          totalAmount: 1,
          paidAmount: 1,
          outstandingAmount: 1,
          transactionCount: 1,
        },
      },
    ]);

    res.json({
      success: true,
      report: {
        summary: totals[0] || {
          totalAmount: 0,
          totalPaid: 0,
          totalOutstanding: 0,
          totalItems: 0,
        },
        dailyReport,
        customerReport,
        detailedReport: credits,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Generate customer statement
exports.generateCustomerStatement = async (req, res) => {
  try {
    const { customerId } = req.params;
    const { startDate, endDate } = req.query;
    const shopkeeperId = req.user._id;

    // Verify customer belongs to shopkeeper
    const customer = await User.findOne({
      _id: customerId,
      shopkeeperId,
      role: "CUSTOMER",
      isActive: true,
    });

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    // Build filter
    const filter = { customerId };

    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = new Date(startDate);
      if (endDate) filter.date.$lte = new Date(endDate);
    }

    // Get credits
    const credits = await CreditItem.find(filter).sort({
      date: 1,
      createdAt: 1,
    });

    // Calculate opening balance (credits before start date)
    let openingBalance = 0;
    if (startDate) {
      const openingCredits = await CreditItem.find({
        customerId,
        date: { $lt: new Date(startDate) },
      });

      openingBalance = openingCredits.reduce((sum, credit) => {
        return credit.isPaid ? sum : sum + credit.total;
      }, 0);
    }

    // Calculate totals
    const totals = credits.reduce(
      (acc, credit) => {
        acc.totalAmount += credit.total;
        if (credit.isPaid) {
          acc.totalPaid += credit.total;
        } else {
          acc.totalOutstanding += credit.total;
        }
        acc.transactionCount++;
        return acc;
      },
      {
        totalAmount: 0,
        totalPaid: 0,
        totalOutstanding: 0,
        transactionCount: 0,
      }
    );

    // Calculate running balance
    let runningBalance = openingBalance;
    const statement = credits.map((credit) => {
      if (!credit.isPaid) {
        runningBalance += credit.total;
      }
      return {
        ...credit.toObject(),
        runningBalance,
      };
    });

    // Customer info
    const customerInfo = {
      id: customer._id,
      name: customer.name,
      mobile: customer.mobile,
      username: customer.username,
      joinDate: customer.createdAt,
    };

    res.json({
      success: true,
      statement: {
        customer: customerInfo,
        period: {
          start: startDate || "Beginning",
          end: endDate || "Till Date",
        },
        openingBalance,
        closingBalance: openingBalance + totals.totalOutstanding,
        totals,
        transactions: statement,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Export data
exports.exportData = async (req, res) => {
  try {
    const { format, type } = req.query;
    const shopkeeperId = req.user._id;

    let data;

    switch (type) {
      case "customers":
        data = await User.find({
          shopkeeperId,
          role: "CUSTOMER",
        }).select("-password");
        break;

      case "credits":
        data = await CreditItem.find({ shopkeeperId }).populate(
          "customerId",
          "name mobile"
        );
        break;

      case "all":
        const customers = await User.find({
          shopkeeperId,
          role: "CUSTOMER",
        }).select("-password");

        const credits = await CreditItem.find({ shopkeeperId }).populate(
          "customerId",
          "name mobile"
        );

        data = { customers, credits };
        break;

      default:
        return res.status(400).json({
          success: false,
          message: "Invalid export type",
        });
    }

    // Set headers based on format
    if (format === "csv") {
      res.setHeader("Content-Type", "text/csv");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename=udhar-${type}-${Date.now()}.csv`
      );

      // Convert to CSV (simplified)
      const csv = convertToCSV(data);
      return res.send(csv);
    } else if (format === "json") {
      res.setHeader("Content-Type", "application/json");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename=udhar-${type}-${Date.now()}.json`
      );
      return res.json(data);
    } else {
      return res.status(400).json({
        success: false,
        message: "Invalid format",
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Helper function to convert to CSV
function convertToCSV(data) {
  if (!data || data.length === 0) return "";

  // Simple CSV conversion
  const items = Array.isArray(data) ? data : [data];
  const headers = Object.keys(items[0]).join(",");
  const rows = items.map((item) =>
    Object.values(item)
      .map((val) => (typeof val === "object" ? JSON.stringify(val) : val))
      .join(",")
  );

  return [headers, ...rows].join("\n");
}

// Get overdue payments
exports.getOverduePayments = async (req, res) => {
  try {
    const shopkeeperId = req.user._id;
    const { days = 30 } = req.query;

    const overdueDate = new Date();
    overdueDate.setDate(overdueDate.getDate() - days);

    const overdueCredits = await CreditItem.find({
      shopkeeperId,
      isPaid: false,
      date: { $lt: overdueDate },
    })
      .populate("customerId", "name mobile")
      .sort({ date: 1 });

    // Group by customer
    const overdueByCustomer = overdueCredits.reduce((acc, credit) => {
      const customerId = credit.customerId._id.toString();
      if (!acc[customerId]) {
        acc[customerId] = {
          customer: credit.customerId,
          credits: [],
          totalAmount: 0,
          oldestDate: credit.date,
        };
      }

      acc[customerId].credits.push(credit);
      acc[customerId].totalAmount += credit.total;

      if (credit.date < acc[customerId].oldestDate) {
        acc[customerId].oldestDate = credit.date;
      }

      return acc;
    }, {});

    const result = Object.values(overdueByCustomer).map((item) => ({
      ...item,
      overdueDays: Math.floor(
        (new Date() - item.oldestDate) / (1000 * 60 * 60 * 24)
      ),
    }));

    res.json({
      success: true,
      overduePayments: result,
      totalOverdue: result.reduce((sum, item) => sum + item.totalAmount, 0),
      totalCustomers: result.length,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
