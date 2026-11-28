// Load .env before any other module reads process.env (ES imports are hoisted)
import "dotenv/config";
import express from "express";
import cors from "cors";
import http from "http";
import { healthRouter } from "./routes/health";
import { authRouter } from "./routes/auth";
import { goalsRouter } from "./routes/goals";
import { savingsRouter } from "./routes/savings";
import { circlesRouter } from "./routes/circles";
import { initRealtime } from "./realtime";
import { errorHandler } from "./middleware/errorHandler";

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 5000;
// Sites allowed to call the API, comma-separated, e.g.
// "https://little-wins.vercel.app,https://littlewins.co.ke"
const CORS_ORIGINS = (process.env.CORS_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

// ----------------------------------------------------
// Global Middleware
// ----------------------------------------------------
app.use(
  cors({
    origin: CORS_ORIGINS,
    credentials: true,
  }),
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging in development
if (process.env.NODE_ENV !== "production") {
  app.use((req, res, next) => {
    console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.url}`);
    next();
  });
}

// ----------------------------------------------------
// Routes
// ----------------------------------------------------
app.use("/api", healthRouter);
app.use("/api/auth", authRouter);
app.use("/api/goals", goalsRouter);
app.use("/api/savings", savingsRouter);
app.use("/api/circles", circlesRouter);

// 404 handler for unknown API routes
app.use("/api", (req, res) => {
  res.status(404).json({
    success: false,
    message: `API endpoint not found: ${req.method} ${req.originalUrl}`,
  });
});

// Centralized error handling
app.use(errorHandler);

// Live Circle chat (Socket.IO) shares the same HTTP server and port
initRealtime(server, CORS_ORIGINS);

// ----------------------------------------------------
// Start Server
// ----------------------------------------------------
if (process.env.NODE_ENV !== "test") {
  server.listen(PORT, () => {
    console.log(`🌱 Little Wins backend running at http://localhost:${PORT}`);
    console.log(`   Health check endpoint: http://localhost:${PORT}/api/health`);
  });
}

export { app, server };
