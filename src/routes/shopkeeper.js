const express = require("express");
const router = express.Router();
const { auth, authorize } = require("../middleware/auth");
const {
  getDashboard,
  getStatistics,
} = require("../controllers/shopkeeperController");

router.use(auth, authorize("SHOPKEEPER"));

router.get("/dashboard", getDashboard);
router.get("/statistics", getStatistics);

module.exports = router;
