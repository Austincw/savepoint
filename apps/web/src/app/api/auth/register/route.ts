import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withRateLimit } from "@/lib/ratelimit";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { newPasswordSchema } from "@/lib/password-rules";

const registerSchema = z.object({
  email: z.string().email(),
  password: newPasswordSchema,
});

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  // Rate limit: 10 attempts per 15 minutes per IP (matches auth limiter)
  const limited = await withRateLimit(req, "auth");
  if (limited) return limited;

  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid email or password format." },
        { status: 400 }
      );
    }

    const { email, password } = parsed.data;

    // Check for existing user
    const existing = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    // Hash password with bcrypt (cost factor 12 — good balance of security/speed)
    const passwordHash = await bcrypt.hash(password, 12);

    await prisma.user.create({
      data: {
        email,
        passwordHash,
        // username will be set during onboarding
      },
    });

    return NextResponse.json({ success: true }, { status: 201 });
  } catch (error) {
    console.error("Registration error:", error);
    return NextResponse.json(
      { error: "Registration failed. Please try again." },
      { status: 500 }
    );
  }
}
