import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import http from 'http';
import { healthRouter } from './routes/health';
import { errorHandler } from './middleware/errorHandler';

// Load environment variables from .env
dotenv.config();

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 5000;
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';

// ----------------------------------------------------
// Global Middleware
// ----------------------------------------------------
app.use(
  cors({
    origin: CORS_ORIGIN,
    credentials: true,
  })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging in development
if (process.env.NODE_ENV !== 'production') {
  app.use((req, res, next) => {
    console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.url}`);
    next();
  });
}

// ----------------------------------------------------
// Routes
// ----------------------------------------------------
app.use('/api', healthRouter);

// 404 handler for unknown API routes
app.use('/api', (req, res) => {
  res.status(404).json({
    success: false,
    message: `API endpoint not found: ${req.method} ${req.originalUrl}`,
  });
});

// Centralized error handling
app.use(errorHandler);

// ----------------------------------------------------
// Start Server
// ----------------------------------------------------
if (process.env.NODE_ENV !== 'test') {
  server.listen(PORT, () => {
    console.log(`🌱 Little Wins backend running at http://localhost:${PORT}`);
    console.log(`   Health check endpoint: http://localhost:${PORT}/api/health`);
  });
}

export { app, server };
