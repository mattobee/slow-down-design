import express from "express";
import { rooms } from "./store.js";

const app = express();
app.use(express.json());

app.get("/rooms", (req, res) => res.json(rooms));

app.listen(process.env.PORT || 3000);
