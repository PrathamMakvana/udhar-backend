const User = require("../models/User");
const CreditItem = require("../models/CreditItem");

// Get shopkeeper dashboard summary
exports.getDashboard = async (req, res) => {
  try {
    const shopkeeperId = req.user._id;

    // Get total customers
    const totalCustomers = await User.countDocuments({
      shopkeeperId,
      role: "CUSTOMER",
      isActive: true,
    });

    // Get total outstanding amount
    const allCredits = await CreditItem.find({
      shopkeeperId,
      isPaid: false,
    });

    const totalOutstanding = allCredits.reduce(
      (sum, credit) => sum + credit.total,
      0
    );

    // Get recent transactions
    const recentTransactions = await CreditItem.find({
      shopkeeperId,
    })
      .sort({ createdAt: -1 })
      .limit(10)
      .populate("customerId", "name mobile");

    // Get top customers with highest outstanding
    const customerCredits = await CreditItem.aggregate([
      {
        $match: {
          shopkeeperId: shopkeeperId,
          isPaid: false,
        },
      },
      {
        $group: {
          _id: "$customerId",
          totalOutstanding: { $sum: "$total" },
          itemCount: { $sum: 1 },
        },
      },
      {
        $sort: { totalOutstanding: -1 },
      },
      {
        $limit: 5,
      },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "customer",
        },
      },
      {
        $unwind: "$customer",
      },
      {
        $project: {
          customerId: "$_id",
          customerName: "$customer.name",
          customerMobile: "$customer.mobile",
          totalOutstanding: 1,
          itemCount: 1,
          _id: 0,
        },
      },
    ]);

    res.json({
      success: true,
      dashboard: {
        totalCustomers,
        totalOutstanding,
        totalTransactions: allCredits.length,
        pendingTransactions: allCredits.filter((c) => !c.isPaid).length,
        recentTransactions,
        topCustomers: customerCredits,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Get shopkeeper statistics
exports.getStatistics = async (req, res) => {
  try {
    const shopkeeperId = req.user._id;

    // Get daily stats for last 30 days
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const dailyStats = await CreditItem.aggregate([
      {
        $match: {
          shopkeeperId: shopkeeperId,
          date: { $gte: thirtyDaysAgo },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: { format: "%Y-%m-%d", date: "$date" },
          },
          totalAmount: { $sum: "$total" },
          transactionCount: { $sum: 1 },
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
        },
      },
      {
        $sort: { _id: 1 },
      },
    ]);

    // Get monthly totals
    const monthlyStats = await CreditItem.aggregate([
      {
        $match: {
          shopkeeperId: shopkeeperId,
        },
      },
      {
        $group: {
          _id: {
            year: { $year: "$date" },
            month: { $month: "$date" },
          },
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
      {
        $sort: { "_id.year": 1, "_id.month": 1 },
      },
    ]);

    res.json({
      success: true,
      statistics: {
        dailyStats,
        monthlyStats,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
