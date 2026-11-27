import { Request, Response, NextFunction } from "express";
import { verifyToken, TokenPayload } from "../utils/jwt";

// Extend Express's Request type so TypeScript knows req.user exists
// after this middleware runs
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- required to augment Express types
  namespace Express {
    interface Request {
      user?: TokenPayload;
    }
  }
}

/**
 * requireAuth middleware
 *
 * How it works:
 * 1. Reads the Authorization header: "Bearer <token>"
 * 2. Strips the "Bearer " prefix to get the raw token string
 * 3. Verifies the JWT signature using our secret key
 * 4. If valid, attaches { userId, email } to req.user and calls next()
 * 5. If missing or invalid, responds immediately with HTTP 401 Unauthorized
 *
 * Usage: apply to any route that needs a logged-in user
 *   router.get('/goals', requireAuth, getGoals);
 */
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({
      success: false,
      message: "You must be logged in to do that. Please include a Bearer token.",
    });
    return;
  }

  const token = authHeader.substring(7); // remove "Bearer "

  try {
    const payload = verifyToken(token);
    req.user = payload; // attach to request for downstream handlers
    next();
  } catch (err) {
    res.status(401).json({
      success: false,
      message: "Your session has expired or is invalid. Please log in again.",
    });
  }
}
