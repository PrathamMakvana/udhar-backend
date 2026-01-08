const User = require("../models/User");
const CreditItem = require("../models/CreditItem");

// Get user profile
exports.getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select("-password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    res.json({
      success: true,
      user,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Update user profile
exports.updateProfile = async (req, res) => {
  try {
    const { name, email, mobile } = req.body;
    const userId = req.user._id;

    const updateData = {};
    if (name) updateData.name = name;
    if (email) updateData.email = email;
    if (mobile) updateData.mobile = mobile;

    const user = await User.findByIdAndUpdate(userId, updateData, {
      new: true,
      runValidators: true,
    }).select("-password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    res.json({
      success: true,
      user,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Change password
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const userId = req.user._id;

    const user = await User.findById(userId).select("+password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Verify current password
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: "Current password is incorrect",
      });
    }

    // Update password
    user.password = newPassword;
    await user.save();

    res.json({
      success: true,
      message: "Password updated successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Get user statistics (for shopkeeper)
exports.getUserStats = async (req, res) => {
  try {
    const userId = req.user._id;
    const userRole = req.user.role;

    let stats = {};

    if (userRole === "SHOPKEEPER") {
      // Shopkeeper stats
      const totalCustomers = await User.countDocuments({
        shopkeeperId: userId,
        role: "CUSTOMER",
        isActive: true,
      });

      const totalCredits = await CreditItem.countDocuments({
        shopkeeperId: userId,
      });

      const pendingCredits = await CreditItem.countDocuments({
        shopkeeperId: userId,
        isPaid: false,
      });

      const totalOutstanding = await CreditItem.aggregate([
        {
          $match: {
            shopkeeperId: userId,
            isPaid: false,
          },
        },
        {
          $group: {
            _id: null,
            total: { $sum: "$total" },
          },
        },
      ]);

      stats = {
        totalCustomers,
        totalCredits,
        pendingCredits,
        totalOutstanding: totalOutstanding[0]?.total || 0,
      };
    } else {
      // Customer stats
      const customerId = userId;
      const shopkeeperId = req.user.shopkeeperId;

      const totalCredits = await CreditItem.countDocuments({
        customerId,
      });

      const pendingCredits = await CreditItem.countDocuments({
        customerId,
        isPaid: false,
      });

      const totalOutstanding = await CreditItem.aggregate([
        {
          $match: {
            customerId,
            isPaid: false,
          },
        },
        {
          $group: {
            _id: null,
            total: { $sum: "$total" },
          },
        },
      ]);

      stats = {
        totalCredits,
        pendingCredits,
        totalOutstanding: totalOutstanding[0]?.total || 0,
      };
    }

    res.json({
      success: true,
      stats,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Search users (shopkeeper only)
exports.searchUsers = async (req, res) => {
  try {
    const { q } = req.query;
    const shopkeeperId = req.user._id;

    if (!q) {
      return res.status(400).json({
        success: false,
        message: "Search query is required",
      });
    }

    const users = await User.find({
      shopkeeperId,
      role: "CUSTOMER",
      isActive: true,
      $or: [
        { name: { $regex: q, $options: "i" } },
        { mobile: { $regex: q, $options: "i" } },
        { username: { $regex: q, $options: "i" } },
      ],
    })
      .select("-password")
      .limit(10);

    res.json({
      success: true,
      users,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Get all users with outstanding balance (shopkeeper only)
exports.getUsersWithBalance = async (req, res) => {
  try {
    const shopkeeperId = req.user._id;

    const customers = await User.find({
      shopkeeperId,
      role: "CUSTOMER",
      isActive: true,
    }).select("name mobile username");

    const customersWithBalance = await Promise.all(
      customers.map(async (customer) => {
        const outstanding = await CreditItem.aggregate([
          {
            $match: {
              customerId: customer._id,
              isPaid: false,
            },
          },
          {
            $group: {
              _id: null,
              total: { $sum: "$total" },
            },
          },
        ]);

        return {
          ...customer.toObject(),
          outstanding: outstanding[0]?.total || 0,
        };
      })
    );

    // Filter only customers with outstanding balance
    const filteredCustomers = customersWithBalance.filter(
      (c) => c.outstanding > 0
    );

    res.json({
      success: true,
      customers: filteredCustomers,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Deactivate/Activate user (shopkeeper only)
exports.toggleUserStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;
    const shopkeeperId = req.user._id;

    const user = await User.findOneAndUpdate(
      {
        _id: id,
        shopkeeperId,
        role: "CUSTOMER",
      },
      { isActive },
      { new: true, runValidators: true }
    ).select("-password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    res.json({
      success: true,
      message: `Customer ${
        isActive ? "activated" : "deactivated"
      } successfully`,
      user,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
