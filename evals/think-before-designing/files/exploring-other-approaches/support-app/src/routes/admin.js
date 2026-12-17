import { Router } from "express";
import { pool } from "../db.js";

const router = Router();

router.get("/", (req, res) => res.send("<h1>Admin</h1><a href=\"/admin/customers\">Customers</a>"));
router.get("/customers", async (req, res) => {
  const { rows } = await pool.query("SELECT id, name, phone FROM customers ORDER BY name");
  res.send(rows.map(r => `<p>${r.name} ${r.phone || ""}</p>`).join(""));
});

export default router;
