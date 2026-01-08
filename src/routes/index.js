const express = require("express");
const router = express.Router();

// Import all route files
const authRoutes = require("./auth");
const userRoutes = require("./user");
const customerRoutes = require("./customer");
const creditRoutes = require("./credit");
const shopkeeperRoutes = require("./shopkeeper");
const reportRoutes = require("./report");

// Define routes
router.use("/auth", authRoutes);
router.use("/users", userRoutes);
router.use("/customers", customerRoutes);
router.use("/credits", creditRoutes);
router.use("/shopkeeper", shopkeeperRoutes);
router.use("/reports", reportRoutes);

module.exports = router;
