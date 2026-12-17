import express from "express";

const app = express();
app.use(express.json());

app.get("/health", (req, res) => res.json({ ok: true }));
// TODO: POST /checkout

app.listen(process.env.PORT || 3000);
