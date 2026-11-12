import type { Request, Response } from "express";
import { totalFor } from "../orders";

export function listOrders(_req: Request, res: Response) {
  res.json({ total: totalFor([]) });
}
