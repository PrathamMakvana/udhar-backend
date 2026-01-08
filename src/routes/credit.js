const express = require("express");
const router = express.Router();
const { auth, authorize } = require("../middleware/auth");
const {
  addCreditItem,
  getMyCredits,
  getCustomerCredits,
  updateCreditItem,
  deleteCreditItem,
  deleteAllCustomerCredits,
  markAsPaid,
} = require("../controllers/creditController");

// Customer routes
router.get("/my", auth, authorize("CUSTOMER"), getMyCredits);
router.post("/my", auth, authorize("CUSTOMER"), addCreditItem);

// Shopkeeper routes
router.use("/customer/:customerId", auth, authorize("SHOPKEEPER"));
router.get("/customer/:customerId", getCustomerCredits);
router.delete("/customer/:customerId/all", deleteAllCustomerCredits);

// Common routes (different permissions based on role)
router.post("/", auth, addCreditItem);
router.put("/:id", auth, updateCreditItem);
router.delete("/:id", auth, deleteCreditItem);
router.patch("/:id/paid", auth, authorize("SHOPKEEPER"), markAsPaid);

module.exports = router;
