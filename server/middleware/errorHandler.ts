import { Request, Response, NextFunction } from "express";

export interface AppError extends Error {
  statusCode?: number;
  details?: unknown;
}

export function errorHandler(
  err: AppError,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction,
) {
  const statusCode = err.statusCode || 500;
  // Server errors (e.g. from the database) can mention file paths and queries, so
  // outside development the client gets a generic message; the log keeps the details.
  const message =
    statusCode >= 500 && process.env.NODE_ENV !== "development"
      ? "Something went wrong on our end. Please try again."
      : err.message || "Internal Server Error";

  console.error(`[Error] ${req.method} ${req.url} -> ${statusCode}:`, err);

  res.status(statusCode).json({
    success: false,
    message,
    ...(process.env.NODE_ENV === "development" && {
      stack: err.stack,
      details: err.details,
    }),
  });
}
