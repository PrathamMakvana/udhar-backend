const express = require("express");
const router = express.Router();
const { auth, authorize } = require("../middleware/auth");
const {
  generateSalesReport,
  generateCustomerStatement,
  exportData,
  getOverduePayments,
} = require("../controllers/reportController");

// All routes require authentication and shopkeeper role
router.use(auth, authorize("SHOPKEEPER"));

// Reports
router.get("/sales", generateSalesReport);
router.get("/customer/:customerId/statement", generateCustomerStatement);
router.get("/overdue-payments", getOverduePayments);

// Export
router.get("/export", exportData);

module.exports = router;
