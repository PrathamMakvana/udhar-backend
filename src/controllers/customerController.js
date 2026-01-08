const User = require("../models/User");
const CreditItem = require("../models/CreditItem");

// Create customer (Shopkeeper only)
exports.createCustomer = async (req, res) => {
  try {
    const { name, username, password, mobile } = req.body;
    const shopkeeperId = req.user._id;

    // Check if username exists
    const existingUser = await User.findOne({ username });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: "Username already exists",
      });
    }

    // Create customer
    const customer = await User.create({
      name,
      username,
      password,
      mobile,
      role: "CUSTOMER",
      shopkeeperId,
    });

    // Remove password from response
    const customerResponse = customer.toObject();
    delete customerResponse.password;

    res.status(201).json({
      success: true,
      customer: customerResponse,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Get all customers for shopkeeper
exports.getCustomers = async (req, res) => {
  try {
    const shopkeeperId = req.user._id;

    // Get customers with their outstanding amounts
    const customers = await User.find({
      shopkeeperId,
      role: "CUSTOMER",
      isActive: true,
    }).select("-password");

    // Calculate outstanding amounts for each customer
    const customersWithBalance = await Promise.all(
      customers.map(async (customer) => {
        const credits = await CreditItem.find({
          customerId: customer._id,
          isPaid: false,
        });

        const totalOutstanding = credits.reduce(
          (sum, credit) => sum + credit.total,
          0
        );

        return {
          ...customer.toObject(),
          totalOutstanding,
          creditCount: credits.length,
        };
      })
    );

    res.json({
      success: true,
      customers: customersWithBalance,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Get customer details
exports.getCustomer = async (req, res) => {
  try {
    const { id } = req.params;
    const shopkeeperId = req.user._id;

    const customer = await User.findOne({
      _id: id,
      shopkeeperId,
      role: "CUSTOMER",
      isActive: true,
    }).select("-password");

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    // Get customer's credit summary
    const credits = await CreditItem.find({
      customerId: customer._id,
    });

    const totalOutstanding = credits
      .filter((c) => !c.isPaid)
      .reduce((sum, credit) => sum + credit.total, 0);

    const totalPaid = credits
      .filter((c) => c.isPaid)
      .reduce((sum, credit) => sum + credit.total, 0);

    res.json({
      success: true,
      customer: {
        ...customer.toObject(),
        totalOutstanding,
        totalPaid,
        totalTransactions: credits.length,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Update customer
exports.updateCustomer = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, mobile, isActive } = req.body;
    const shopkeeperId = req.user._id;

    const customer = await User.findOneAndUpdate(
      {
        _id: id,
        shopkeeperId,
        role: "CUSTOMER",
      },
      { name, mobile, isActive },
      { new: true, runValidators: true }
    ).select("-password");

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    res.json({
      success: true,
      customer,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Delete customer
exports.deleteCustomer = async (req, res) => {
  try {
    const { id } = req.params;
    const shopkeeperId = req.user._id;

    const customer = await User.findOneAndUpdate(
      {
        _id: id,
        shopkeeperId,
        role: "CUSTOMER",
      },
      { isActive: false },
      { new: true }
    );

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    res.json({
      success: true,
      message: "Customer deactivated successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
