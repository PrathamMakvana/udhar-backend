const CreditItem = require("../models/CreditItem");
const User = require("../models/User");

// Add credit item (Shopkeeper or Customer)
exports.addCreditItem = async (req, res) => {
  try {
    const { customerId, itemName, quantity, price, description } = req.body;
    const shopkeeperId =
      req.user.role === "SHOPKEEPER" ? req.user._id : req.user.shopkeeperId;

    // Verify customer exists and belongs to shopkeeper
    const customer = await User.findOne({
      _id: customerId,
      shopkeeperId: shopkeeperId,
      role: "CUSTOMER",
      isActive: true,
    });

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    const creditItem = await CreditItem.create({
      customerId,
      shopkeeperId,
      itemName,
      quantity,
      price,
      description,
      createdBy: req.user.role,
      date: new Date(),
    });

    res.status(201).json({
      success: true,
      creditItem,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Get credits for customer (Customer view)
exports.getMyCredits = async (req, res) => {
  try {
    const customerId = req.user._id;
    const { startDate, endDate, isPaid } = req.query;

    const filter = { customerId };

    // Date filter
    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = new Date(startDate);
      if (endDate) filter.date.$lte = new Date(endDate);
    }

    // Paid status filter
    if (isPaid !== undefined) {
      filter.isPaid = isPaid === "true";
    }

    const credits = await CreditItem.find(filter).sort({
      date: -1,
      createdAt: -1,
    });

    // Group by date
    const groupedCredits = credits.reduce((groups, credit) => {
      const date = credit.date.toISOString().split("T")[0];
      if (!groups[date]) {
        groups[date] = [];
      }
      groups[date].push(credit);
      return groups;
    }, {});

    // Calculate summary
    const totalOutstanding = credits
      .filter((c) => !c.isPaid)
      .reduce((sum, credit) => sum + credit.total, 0);

    const totalPaid = credits
      .filter((c) => c.isPaid)
      .reduce((sum, credit) => sum + credit.total, 0);

    res.json({
      success: true,
      credits: groupedCredits,
      summary: {
        totalOutstanding,
        totalPaid,
        totalItems: credits.length,
        pendingItems: credits.filter((c) => !c.isPaid).length,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Get customer credits (Shopkeeper view)
exports.getCustomerCredits = async (req, res) => {
  try {
    const { customerId } = req.params;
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

    const credits = await CreditItem.find({ customerId }).sort({
      date: -1,
      createdAt: -1,
    });

    res.json({
      success: true,
      credits,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Update credit item
exports.updateCreditItem = async (req, res) => {
  try {
    const { id } = req.params;
    const { itemName, quantity, price, description, isPaid } = req.body;
    const userId = req.user._id;
    const userRole = req.user.role;

    let filter;

    if (userRole === "SHOPKEEPER") {
      filter = { _id: id, shopkeeperId: userId };
    } else {
      filter = {
        _id: id,
        customerId: userId,
        createdBy: "CUSTOMER", // Customers can only edit their own entries
      };
    }

    const updateData = {};
    if (itemName !== undefined) updateData.itemName = itemName;
    if (quantity !== undefined) updateData.quantity = quantity;
    if (price !== undefined) updateData.price = price;
    if (description !== undefined) updateData.description = description;
    if (isPaid !== undefined) {
      updateData.isPaid = isPaid;
      if (isPaid) updateData.paidAt = new Date();
      else updateData.paidAt = null;
    }

    const creditItem = await CreditItem.findOneAndUpdate(filter, updateData, {
      new: true,
      runValidators: true,
    });

    if (!creditItem) {
      return res.status(404).json({
        success: false,
        message: "Credit item not found or not authorized",
      });
    }

    res.json({
      success: true,
      creditItem,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Delete credit item
exports.deleteCreditItem = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;
    const userRole = req.user.role;

    let filter;

    if (userRole === "SHOPKEEPER") {
      filter = { _id: id, shopkeeperId: userId };
    } else {
      filter = {
        _id: id,
        customerId: userId,
        createdBy: "CUSTOMER", // Customers can only delete their own entries
      };
    }

    const creditItem = await CreditItem.findOneAndDelete(filter);

    if (!creditItem) {
      return res.status(404).json({
        success: false,
        message: "Credit item not found or not authorized",
      });
    }

    res.json({
      success: true,
      message: "Credit item deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Delete all credit items for customer (Shopkeeper only)
exports.deleteAllCustomerCredits = async (req, res) => {
  try {
    const { customerId } = req.params;
    const shopkeeperId = req.user._id;

    // Verify customer belongs to shopkeeper
    const customer = await User.findOne({
      _id: customerId,
      shopkeeperId,
      role: "CUSTOMER",
    });

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    const result = await CreditItem.deleteMany({ customerId });

    res.json({
      success: true,
      message: `${result.deletedCount} credit items deleted successfully`,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Mark credit as paid/unpaid
exports.markAsPaid = async (req, res) => {
  try {
    const { id } = req.params;
    const { isPaid } = req.body;
    const shopkeeperId = req.user._id;

    const creditItem = await CreditItem.findOneAndUpdate(
      { _id: id, shopkeeperId },
      {
        isPaid,
        paidAt: isPaid ? new Date() : null,
      },
      { new: true }
    );

    if (!creditItem) {
      return res.status(404).json({
        success: false,
        message: "Credit item not found",
      });
    }

    res.json({
      success: true,
      creditItem,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
