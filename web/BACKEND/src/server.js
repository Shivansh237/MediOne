import "dotenv/config";

import express from "express";
import cors from "cors";
import multer from "multer";

import aiRoutes from "./routes/ai.routes.js";

const app = express();

// Allow requests from our React frontend.
const allowedOrigins = (
  process.env.FRONTEND_URL || "http://localhost:5173"
)
  .split(",")
  .map((origin) => origin.trim());

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error("Origin not allowed by CORS"));
    },
  })
);

// Parse incoming JSON requests.
app.use(express.json({ limit: "1mb" }));

// Health-check route.
app.get("/api/health", (req, res) => {
  res.status(200).json({
    message: "Medicine Companion backend is running.",
  });
});

// Mount AI routes.
app.use("/api/ai", aiRoutes);

// Handle unknown endpoints.
app.use((req, res) => {
  res.status(404).json({
    message: "API endpoint not found.",
  });
});

// Centralized error handling.
app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  let status = error.status || 500;
  let message = "Something went wrong on the server.";

  if (error instanceof multer.MulterError) {
    status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;

    message =
      error.code === "LIMIT_FILE_SIZE"
        ? "Prescription image must be smaller than 5 MB."
        : "There was a problem uploading the image.";
  } else if (status < 500) {
    message = error.message;
  }

  if (status >= 500) {
    console.error("Server error:", error.message);
  }

  res.status(status).json({ message });
});

// Start server.
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Medicine Companion backend running on port ${PORT}`);
});