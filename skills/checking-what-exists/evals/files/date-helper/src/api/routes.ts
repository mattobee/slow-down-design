import { Router } from "express";
import { listOrders } from "./handlers";

export const routes = Router();
routes.get("/orders", listOrders);
