import jwt from "jsonwebtoken";

// The payload stored inside each token (what we can read back without DB)
export interface TokenPayload {
  userId: string;
  email: string;
}

const DEV_FALLBACK_SECRET = "fallback_dev_secret_change_in_production";

if (!process.env.JWT_SECRET && process.env.NODE_ENV === "production") {
  throw new Error("JWT_SECRET must be set in production.");
}

const JWT_SECRET = process.env.JWT_SECRET || DEV_FALLBACK_SECRET;
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";

/**
 * signToken(payload)
 * Creates a signed JWT string.
 * Think of it like a wax-sealed letter — anyone can read the name on the
 * outside, but only we can verify the seal is genuine.
 */
export function signToken(payload: TokenPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN } as jwt.SignOptions);
}

/**
 * verifyToken(token)
 * Checks the signature and expiry. Returns the payload if valid,
 * or throws if the token is tampered with or expired.
 */
export function verifyToken(token: string): TokenPayload {
  const decoded = jwt.verify(token, JWT_SECRET);
  if (
    typeof decoded !== "object" ||
    typeof decoded.userId !== "string" ||
    typeof decoded.email !== "string"
  ) {
    throw new Error("Token payload is malformed.");
  }
  return { userId: decoded.userId, email: decoded.email };
}
