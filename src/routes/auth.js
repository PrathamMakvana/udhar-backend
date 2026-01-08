const express = require("express");
const router = express.Router();
const { auth } = require("../middleware/auth");
const {
  registerShopkeeper,
  login,
  getProfile,
} = require("../controllers/authController");

// Public routes
router.post("/register", registerShopkeeper);
router.post("/login", login);

// Protected routes
router.get("/profile", auth, getProfile);

module.exports = router;
