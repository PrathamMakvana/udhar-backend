const express = require("express");
const router = express.Router();
const { auth, authorize } = require("../middleware/auth");
const {
  createCustomer,
  getCustomers,
  getCustomer,
  updateCustomer,
  deleteCustomer,
} = require("../controllers/customerController");

// All routes require authentication and shopkeeper role
router.use(auth, authorize("SHOPKEEPER"));

router.post("/", createCustomer);
router.get("/", getCustomers);
router.get("/:id", getCustomer);
router.put("/:id", updateCustomer);
router.delete("/:id", deleteCustomer);

module.exports = router;
