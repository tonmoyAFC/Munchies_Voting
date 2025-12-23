// server/controllers/employeeController.js
const { parse } = require("csv-parse/sync");
const Employee = require("../models/Employee");
const Location = require("../models/Location");

/**
 * Helper to safely read a field from possible header names
 */
const getField = (row, fieldNames) => {
  for (const name of fieldNames) {
    if (row[name] !== undefined && row[name] !== null) {
      const value = String(row[name]).trim();
      if (value) return value;
    }
  }
  return "";
};

// GET /api/employees
const getEmployees = async (req, res) => {
  try {
    const employees = await Employee.find()
      .populate("locations", "name code")
      .sort({ createdAt: -1 });

    return res.json({ employees });
  } catch (error) {
    console.error("Get employees error:", error);
    return res.status(500).json({
      message: "Server error while fetching employees",
    });
  }
};

// POST /api/employees
const createEmployee = async (req, res) => {
  try {
    const { firstName, lastName, email, employeeId, locationIds } = req.body;

    if (!firstName || !lastName || !employeeId || !email) {
      return res.status(400).json({
        message: "firstName, lastName, employeeId and email are required",
      });
    }

    const normalizedEmployeeId = String(employeeId).trim();
    const normalizedEmail = String(email).trim().toLowerCase();

    const existing = await Employee.findOne({
      $or: [{ employeeId: normalizedEmployeeId }, { email: normalizedEmail }],
    });

    if (existing) {
      return res.status(400).json({
        message: "An employee with this employeeId or email already exists",
      });
    }

    let locations = [];
    if (Array.isArray(locationIds) && locationIds.length) {
      locations = await Location.find({
        _id: { $in: locationIds },
      }).select("_id");
    }

    if (!locations.length) {
      return res.status(400).json({
        message: "At least one valid locationId is required",
      });
    }

    const employee = await Employee.create({
      firstName: String(firstName).trim(),
      lastName: String(lastName).trim(),
      email: normalizedEmail,
      employeeId: normalizedEmployeeId,
      locations: locations.map((l) => l._id),
    });

    const populated = await Employee.findById(employee._id).populate(
      "locations",
      "name code"
    );

    return res.status(201).json({
      message: "Employee created successfully",
      employee: populated,
    });
  } catch (error) {
    console.error("Create employee error:", error);
    let message = "Server error while creating employee";

    if (error.code === 11000) {
      if (error.keyPattern?.email) {
        message = "Email is already in use";
      } else if (error.keyPattern?.employeeId) {
        message = "Employee ID is already in use";
      }
    }

    return res.status(500).json({ message });
  }
};

// PUT /api/employees/:id
const updateEmployee = async (req, res) => {
  try {
    const { id } = req.params;
    const { firstName, lastName, email, employeeId, locationIds } = req.body;

    const employee = await Employee.findById(id);
    if (!employee) {
      return res.status(404).json({ message: "Employee not found" });
    }

    // Check for duplicate employeeId / email on other employees
    if (employeeId || email) {
      const query = {
        _id: { $ne: id },
        $or: [],
      };
      if (employeeId) {
        query.$or.push({ employeeId: String(employeeId).trim() });
      }
      if (email) {
        query.$or.push({ email: String(email).trim().toLowerCase() });
      }

      if (query.$or.length) {
        const existing = await Employee.findOne(query);
        if (existing) {
          return res.status(400).json({
            message:
              "Another employee with this employeeId or email already exists",
          });
        }
      }
    }

    let locations = [];
    if (Array.isArray(locationIds) && locationIds.length) {
      locations = await Location.find({
        _id: { $in: locationIds },
      }).select("_id");

      if (!locations.length) {
        return res.status(400).json({
          message: "At least one valid locationId is required",
        });
      }

      employee.locations = locations.map((l) => l._id);
    }

    if (firstName !== undefined) {
      employee.firstName = String(firstName).trim();
    }
    if (lastName !== undefined) {
      employee.lastName = String(lastName).trim();
    }
    if (email !== undefined) {
      employee.email = String(email).trim().toLowerCase();
    }
    if (employeeId !== undefined) {
      employee.employeeId = String(employeeId).trim();
    }

    await employee.save();

    const populated = await Employee.findById(employee._id).populate(
      "locations",
      "name code"
    );

    return res.json({
      message: "Employee updated successfully",
      employee: populated,
    });
  } catch (error) {
    console.error("Update employee error:", error);
    return res.status(500).json({
      message: "Server error while updating employee",
    });
  }
};

// DELETE /api/employees/:id
const deleteEmployee = async (req, res) => {
  try {
    const { id } = req.params;

    const employee = await Employee.findById(id);
    if (!employee) {
      return res.status(404).json({ message: "Employee not found" });
    }

    await Employee.deleteOne({ _id: id });

    return res.json({
      message: "Employee deleted successfully",
    });
  } catch (error) {
    console.error("Delete employee error:", error);
    return res.status(500).json({
      message: "Server error while deleting employee",
    });
  }
};

// POST /api/employees/bulk-upload
// CSV REQUIRED: employeeId, firstName, lastName, email, and at least one valid location code
const bulkCreateEmployees = async (req, res) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({
        message: "CSV file is required",
      });
    }

    const csvString = req.file.buffer.toString("utf-8");

    const rows = parse(csvString, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });

    if (!rows.length) {
      return res.status(400).json({
        message: "CSV file is empty",
      });
    }

    // Collect all location codes from CSV (flexible header names)
    const allCodesSet = new Set();
    rows.forEach((row) => {
      const codesStr = getField(row, [
        "locationCodes",
        "locationCode",
        "LocationCodes",
        "LocationCode",
        "Location Codes",
        "Location Code",
        "StoreCodes",
        "StoreCode",
        "Store Codes",
        "Store Code",
        "store",
        "Store",
      ]);
      if (!codesStr) return;

      codesStr
        .split(/[;,]/)
        .map((c) => String(c).trim())
        .filter(Boolean)
        .forEach((c) => allCodesSet.add(c.toLowerCase()));
    });

    const allCodes = Array.from(allCodesSet);

    // Fetch matching locations ONCE and build a lookup map
    const locations = await Location.find({
      code: { $in: allCodes },
    }).select("_id code");

    const codeToId = new Map();
    locations.forEach((loc) => {
      if (loc.code === undefined || loc.code === null) return;
      const key = String(loc.code).trim().toLowerCase();
      if (!key) return;
      codeToId.set(key, loc._id);
    });

    console.log("Bulk CSV - codes in file:", allCodes);
    console.log(
      "Bulk CSV - location codes in DB:",
      locations.map((l) => String(l.code))
    );

    let created = 0;
    const errors = [];
    let rowNumber = 1; // data-row counter (not counting header)

    for (const row of rows) {
      const currentRow = rowNumber++;

      // Flexible header matching
      const employeeId = getField(row, [
        "employeeId",
        "EmployeeId",
        "Employee ID",
        "EMPID",
        "EmpID",
        "empId",
      ]);
      const firstName = getField(row, [
        "firstName",
        "FirstName",
        "First Name",
        "firstname",
        "FIRSTNAME",
      ]);
      const lastName = getField(row, [
        "lastName",
        "LastName",
        "Last Name",
        "lastname",
        "LASTNAME",
      ]);
      const email = getField(row, [
        "email",
        "Email",
        "E-mail",
        "E mail",
        "Email Address",
        "emailAddress",
      ]);

      const codesStr = getField(row, [
        "locationCodes",
        "locationCode",
        "LocationCodes",
        "LocationCode",
        "Location Codes",
        "Location Code",
        "StoreCodes",
        "StoreCode",
        "Store Codes",
        "Store Code",
        "store",
        "Store",
      ]);

      // Require ALL fields (including email and at least one code)
      if (!employeeId || !firstName || !lastName || !email || !codesStr) {
        const reason =
          "Missing required fields (employeeId, firstName, lastName, email, locationCodes)";
        console.warn(`Bulk CSV row ${currentRow}: ${reason}`, row);
        errors.push({
          rowNumber: currentRow,
          employeeId,
          reason,
        });
        continue;
      }

      // Map codes -> location IDs
      const codes = codesStr
        .split(/[;,]/)
        .map((c) => String(c).trim())
        .filter(Boolean);

      let locationIds = [];
      codes.forEach((code) => {
        const key = String(code).trim().toLowerCase();
        const id = codeToId.get(key);
        if (id) locationIds.push(id);
      });

      if (!locationIds.length) {
        const reason = `No valid locations found for codes "${codesStr}". Codes must match Location.code in the system.`;
        console.warn(
          `Bulk CSV row ${currentRow} (employeeId=${employeeId}): ${reason}`
        );
        errors.push({
          rowNumber: currentRow,
          employeeId,
          reason,
        });
          continue;
      }

      const normalizedEmployeeId = String(employeeId).trim();
      const normalizedEmail = String(email).trim().toLowerCase();

      const existing = await Employee.findOne({
        $or: [{ employeeId: normalizedEmployeeId }, { email: normalizedEmail }],
      });
      if (existing) {
        const reason = "Employee with this employeeId or email already exists";
        console.warn(
          `Bulk CSV row ${currentRow} (employeeId=${employeeId}): ${reason}`
        );
        errors.push({
          rowNumber: currentRow,
          employeeId,
          reason,
        });
        continue;
      }

      try {
        await Employee.create({
          firstName: String(firstName).trim(),
          lastName: String(lastName).trim(),
          email: normalizedEmail,
          employeeId: normalizedEmployeeId,
          locations: locationIds,
        });
        created++;
      } catch (err) {
        console.error(
          `Bulk CSV row ${currentRow} (employeeId=${employeeId}) failed:`,
          err
        );
        let reason = err.message;
        if (err.code === 11000) {
          if (err.keyPattern?.email) {
            reason = "Email is already in use";
          } else if (err.keyPattern?.employeeId) {
            reason = "Employee ID is already in use";
          }
        }
        errors.push({
          rowNumber: currentRow,
          employeeId,
          reason,
        });
      }
    }

    console.log("Bulk CSV upload summary:", {
      totalRows: rows.length,
      created,
      failed: errors.length,
      errors,
    });

    return res.json({
      message: "Bulk upload finished",
      totalRows: rows.length,
      created,
      failed: errors.length,
      errors,
    });
  } catch (error) {
    console.error("Bulk create employees error:", error);
    return res.status(500).json({
      message: "Server error while importing employees",
    });
  }
};

module.exports = {
  getEmployees,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  bulkCreateEmployees,
};
