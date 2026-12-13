import express from "express";
import admin from "./routes/admin.js";

const app = express();
app.use(express.urlencoded({ extended: false }));
app.use("/admin", admin);
app.use(express.static("src/views"));
app.listen(process.env.PORT || 3000);
