// server/controllers/employeeController.js
const { parse } = require("csv-parse/sync");
const Employee = require("../models/Employee");
const Location = require("../models/Location");

/**
 * Helper to safely read a field from possible header names (for flexible CSVs)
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

/**
 * Helper to escape values for CSV export
 */
const escapeCsvValue = (val) => {
  if (val === null || val === undefined) return "";
  const str = String(val);
  if (/[",\r\n]/.test(str)) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
};

// GET /api/employees
// Supports:
//   - Optional search by employee name or location name/code (?search=...)
//   - Optional pagination with page & pageSize (?page=1&pageSize=10)
// If page & pageSize are NOT provided => return all employees (backwards compatible)
const getEmployees = async (req, res) => {
  try {
    let { page, pageSize, search } = req.query;

    // -------- Build optional search filter --------
    let filter = {};
    const trimmedSearch =
      typeof search === "string" ? search.trim() : "";

    if (trimmedSearch) {
      const regex = new RegExp(trimmedSearch, "i");

      // Find matching locations by name or code
      const matchingLocations = await Location.find({
        $or: [{ name: regex }, { code: regex }],
      }).select("_id");

      const locationIds = matchingLocations.map((loc) => loc._id);

      const orConditions = [
        { firstName: regex },
        { lastName: regex },
      ];

      // Also match employees assigned to those locations
      if (locationIds.length > 0) {
        orConditions.push({ locations: { $in: locationIds } });
      }

      filter = { $or: orConditions };
    }

    // -------- Pagination (optional) --------
    if (page && pageSize) {
      let currentPage = parseInt(page, 10);
      let perPage = parseInt(pageSize, 10);

      if (!Number.isFinite(currentPage) || currentPage < 1) currentPage = 1;
      if (!Number.isFinite(perPage) || perPage < 1) perPage = 10;

      const skip = (currentPage - 1) * perPage;

      const [employees, total] = await Promise.all([
        Employee.find(filter)
          .populate("locations", "name code")
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(perPage),
        Employee.countDocuments(filter),
      ]);

      return res.json({
        employees,
        page: currentPage,
        pageSize: perPage,
        total,
      });
    }

    // Non-paginated (old behaviour, but still honours search if provided)
    const employees = await Employee.find(filter)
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
// This is your existing "create from CSV" logic – kept as-is.
const bulkCreateEmployees = async (req, res) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({
        message: "CSV file is required",
      });
    }

    const csvString = req.file.buffer.toString("utf-8");

    // Parse CSV
    let rows = parse(csvString, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });

    if (!rows.length) {
      return res.status(400).json({
        message: "CSV file is empty",
      });
    }

    // 🔹 Normalize header keys (remove BOM, trim spaces)
    const normalizeHeaderKey = (key) =>
      String(key)
        .replace(/^\uFEFF/, "") // remove BOM if present
        .trim();

    rows = rows.map((row) => {
      const normalizedRow = {};
      Object.keys(row).forEach((key) => {
        const normKey = normalizeHeaderKey(key);
        normalizedRow[normKey] = row[key];
      });
      return normalizedRow;
    });

    console.log(
      "Bulk CSV - normalized headers:",
      Object.keys(rows[0] || {})
    );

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

/**
 * NEW: Export all employees as CSV
 * GET /api/employees/export-csv
 */
const exportEmployeesCsv = async (req, res) => {
  try {
    const employees = await Employee.find()
      .populate("locations", "code name")
      .sort({ createdAt: 1 });

    const header = "employeeId,firstName,lastName,email,locationCodes";

    const lines = [header];

    employees.forEach((emp) => {
      const locationCodes = Array.isArray(emp.locations)
        ? emp.locations
            .map((loc) =>
              loc && loc.code !== undefined ? String(loc.code) : ""
            )
            .filter(Boolean)
            .join(";")
        : "";

      const row = [
        escapeCsvValue(emp.employeeId || ""),
        escapeCsvValue(emp.firstName || ""),
        escapeCsvValue(emp.lastName || ""),
        escapeCsvValue(emp.email || ""),
        escapeCsvValue(locationCodes),
      ].join(",");

      lines.push(row);
    });

    const csvString = lines.join("\r\n");

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="employees-export.csv"'
    );

    return res.send(csvString);
  } catch (error) {
    console.error("Export employees CSV error:", error);
    return res.status(500).json({
      message: "Server error while exporting employees",
    });
  }
};

/**
 * NEW: Batch update (or create) employees from CSV
 * POST /api/employees/batch-update
 * Expected headers (exact): employeeId,firstName,lastName,email,locationCodes
 */
const batchUpdateEmployees = async (req, res) => {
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

    // Collect all location codes from this CSV for lookup
    const allCodesSet = new Set();
    rows.forEach((row) => {
      const codesStr = row.locationCodes
        ? String(row.locationCodes).trim()
        : "";
      if (!codesStr) return;

      codesStr
        .split(/[;,]/)
        .map((c) => String(c).trim())
        .filter(Boolean)
        .forEach((c) => allCodesSet.add(c.toLowerCase()));
    });

    const allCodes = Array.from(allCodesSet);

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

    let created = 0;
    let updated = 0;
    const errors = [];
    let rowNumber = 1;

    for (const row of rows) {
      const currentRow = rowNumber++;

      const rawEmployeeId = row.employeeId;
      const employeeId = rawEmployeeId ? String(rawEmployeeId).trim() : "";

      if (!employeeId) {
        const reason = "employeeId is required for batch update";
        console.warn(`Batch CSV row ${currentRow}: ${reason}`, row);
        errors.push({
          rowNumber: currentRow,
          employeeId,
          reason,
        });
        continue;
      }

      const firstName =
        row.firstName !== undefined
          ? String(row.firstName).trim()
          : undefined;
      const lastName =
        row.lastName !== undefined ? String(row.lastName).trim() : undefined;
      const email =
        row.email !== undefined
          ? String(row.email).trim().toLowerCase()
          : undefined;
      const codesStr =
        row.locationCodes !== undefined
          ? String(row.locationCodes).trim()
          : undefined;

      // Try to find existing employee by employeeId
      let employee = await Employee.findOne({
        employeeId: employeeId,
      });

      // If not found -> create new (upsert behaviour)
      if (!employee) {
        // For creation we require all fields + at least one location code
        if (!firstName || !lastName || !email || !codesStr) {
          const reason =
            "Cannot create new employee – missing one of firstName, lastName, email or locationCodes";
          console.warn(
            `Batch CSV row ${currentRow} (employeeId=${employeeId}): ${reason}`,
            row
          );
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
            `Batch CSV row ${currentRow} (employeeId=${employeeId}): ${reason}`
          );
          errors.push({
            rowNumber: currentRow,
            employeeId,
            reason,
          });
          continue;
        }

        const existingEmailOwner = await Employee.findOne({
          email: email,
        });
        if (existingEmailOwner) {
          const reason =
            "Cannot create new employee – email already in use by another employee";
          console.warn(
            `Batch CSV row ${currentRow} (employeeId=${employeeId}): ${reason}`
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
            firstName,
            lastName,
            email,
            employeeId,
            locations: locationIds,
          });
          created++;
        } catch (err) {
          console.error(
            `Batch CSV row ${currentRow} (employeeId=${employeeId}) create failed:`,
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

        continue;
      }

      // UPDATE existing employee
      let changed = false;

      if (firstName && firstName !== employee.firstName) {
        employee.firstName = firstName;
        changed = true;
      }

      if (lastName && lastName !== employee.lastName) {
        employee.lastName = lastName;
        changed = true;
      }

      if (email && email !== employee.email) {
        const emailOwner = await Employee.findOne({
          _id: { $ne: employee._id },
          email: email,
        });
        if (emailOwner) {
          const reason =
            "Cannot update email – already in use by another employee";
          console.warn(
            `Batch CSV row ${currentRow} (employeeId=${employeeId}): ${reason}`
          );
          errors.push({
            rowNumber: currentRow,
            employeeId,
            reason,
          });
          continue;
        }
        employee.email = email;
        changed = true;
      }

      if (codesStr) {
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
            `Batch CSV row ${currentRow} (employeeId=${employeeId}): ${reason}`
          );
          errors.push({
            rowNumber: currentRow,
            employeeId,
            reason,
          });
        } else {
          employee.locations = locationIds;
          changed = true;
        }
      }

      if (!changed) {
        // Nothing to update; not an error, but we can log it
        continue;
      }

      try {
        await employee.save();
        updated++;
      } catch (err) {
        console.error(
          `Batch CSV row ${currentRow} (employeeId=${employeeId}) update failed:`,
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

    const resultSummary = {
      totalRows: rows.length,
      created,
      updated,
      failed: errors.length,
      errors,
    };

    console.log("Batch update CSV summary:", resultSummary);

    return res.json({
      message: "Batch update finished",
      ...resultSummary,
    });
  } catch (error) {
    console.error("Batch update employees error:", error);
    return res.status(500).json({
      message: "Server error while batch updating employees",
    });
  }
};

module.exports = {
  getEmployees,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  bulkCreateEmployees,
  exportEmployeesCsv,
  batchUpdateEmployees,
};
