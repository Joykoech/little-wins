import { Router, Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { signToken } from "../utils/jwt";
import { requireAuth } from "../middleware/auth";

export const authRouter = Router();

// Request body schemas. Emails are trimmed and lowercased so
// "Joy@Example.com" and "joy@example.com" are the same account.
const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Please enter a valid email address."));

const registerSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(8, "Password must be at least 8 characters long.")
    .max(72, "Password must be at most 72 characters long."), // bcrypt ignores bytes past 72
  displayName: z.string().trim().min(1, "Display name is required.").max(60),
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required."),
});

function validationMessage(error: z.ZodError) {
  return error.issues[0]?.message ?? "Invalid request.";
}

// ─────────────────────────────────────────────────────────────
// Helper: strip passwordHash before sending user data to client
// We NEVER send the password hash over the network
// ─────────────────────────────────────────────────────────────
function sanitizeUser<T extends { passwordHash: string }>(user: T): Omit<T, "passwordHash"> {
  const { passwordHash: _passwordHash, ...safe } = user;
  return safe;
}

// ─────────────────────────────────────────────────────────────
// POST /api/auth/register
//
// What it does:
//  1. Validates that email, password, and displayName are provided
//  2. Checks no existing user has that email (must be unique)
//  3. Hashes the password with bcrypt (salt rounds = 12)
//  4. Creates the user record in PostgreSQL via Prisma
//  5. Auto-joins a default Circle (future feature hook)
//  6. Signs a JWT and returns it with the new user's profile
// ─────────────────────────────────────────────────────────────
authRouter.post("/register", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: validationMessage(parsed.error) });
      return;
    }
    const { email, password, displayName } = parsed.data;

    // Check if email is already registered
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      res.status(409).json({
        success: false,
        message: "An account with this email already exists. Please log in instead.",
      });
      return;
    }

    // Hash the password
    // Salt rounds = 12 means bcrypt runs the hashing algorithm 2^12 = 4096 times
    // This makes brute-force cracking extremely slow
    const passwordHash = await bcrypt.hash(password, 12);

    // Generate avatar initials from display name: "Joy Koech" → "JK"
    const initials = displayName
      .split(/\s+/)
      .map((word) => word[0]?.toUpperCase() ?? "")
      .slice(0, 2)
      .join("");

    // Choose a tone based on name length (fun variety for the UI)
    const tones = ["sage", "blush", "lavender", "honey"];
    const tone = tones[displayName.length % 4];

    // Create the user in the database
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        displayName,
        initials,
        tone,
      },
    });

    // Sign a JWT for immediate login
    const token = signToken({ userId: user.id, email: user.email });

    res.status(201).json({
      success: true,
      message: "Welcome to Little Wins! Your account is ready.",
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    // Two simultaneous sign-ups with the same email: the unique index wins the race
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      res.status(409).json({
        success: false,
        message: "An account with this email already exists. Please log in instead.",
      });
      return;
    }
    next(err); // passes to our centralized errorHandler
  }
});

// ─────────────────────────────────────────────────────────────
// POST /api/auth/login
//
// What it does:
//  1. Looks up the user by email
//  2. Compares the submitted password against the stored hash
//     (bcrypt.compare does this safely — timing-safe comparison)
//  3. If valid, signs and returns a fresh JWT
// ─────────────────────────────────────────────────────────────
authRouter.post("/login", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Email and password are required." });
      return;
    }
    const { email, password } = parsed.data;

    // Find user by email
    const user = await prisma.user.findUnique({ where: { email } });

    // Use the same error message whether the email or password is wrong —
    // this prevents "user enumeration" (attackers guessing valid emails)
    if (!user) {
      res.status(401).json({
        success: false,
        message: "Email or password is incorrect. Please try again.",
      });
      return;
    }

    // Compare submitted password with stored hash
    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
      res.status(401).json({
        success: false,
        message: "Email or password is incorrect. Please try again.",
      });
      return;
    }

    // All good — issue a fresh token
    const token = signToken({ userId: user.id, email: user.email });

    res.json({
      success: true,
      message: "Welcome back! Ready to celebrate some little wins.",
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    next(err);
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/auth/me
//
// Protected route — requires a valid JWT in the Authorization header.
// Returns the currently logged-in user's profile.
// The frontend calls this on page load to restore the session.
// ─────────────────────────────────────────────────────────────
authRouter.get("/me", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
    });

    if (!user) {
      res.status(404).json({
        success: false,
        message: "User account not found. It may have been deleted.",
      });
      return;
    }

    res.json({
      success: true,
      user: sanitizeUser(user),
    });
  } catch (err) {
    next(err);
  }
});
