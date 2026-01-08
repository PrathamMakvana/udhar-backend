const express = require("express");
const router = express.Router();
const { auth, authorize } = require("../middleware/auth");
const {
  getProfile,
  updateProfile,
  changePassword,
  getUserStats,
  searchUsers,
  getUsersWithBalance,
  toggleUserStatus,
} = require("../controllers/userController");

// All routes require authentication
router.use(auth);

// Common routes for all users
router.get("/profile", getProfile);
router.put("/profile", updateProfile);
router.put("/change-password", changePassword);
router.get("/stats", getUserStats);

// Shopkeeper only routes
router.use(authorize("SHOPKEEPER"));
router.get("/search", searchUsers);
router.get("/with-balance", getUsersWithBalance);
router.patch("/:id/status", toggleUserStatus);

module.exports = router;
