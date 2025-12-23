// server/routes/employeeRoutes.js
const express = require("express");
const multer = require("multer");
const {
  getEmployees,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  bulkCreateEmployees,
} = require("../controllers/employeeController");

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

// Bulk CSV upload (must be before "/:id")
router.post(
  "/bulk-upload",
  upload.single("file"),
  bulkCreateEmployees
);

// Standard CRUD
router.get("/", getEmployees);
router.post("/", createEmployee);
router.put("/:id", updateEmployee);
router.delete("/:id", deleteEmployee);

module.exports = router;
