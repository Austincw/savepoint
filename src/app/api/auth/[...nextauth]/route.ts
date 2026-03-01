import { handlers } from "@/lib/auth";

// Auth.js v5 route handler — handles all /api/auth/* routes
// GET: /api/auth/session, /api/auth/providers, /api/auth/csrf
// POST: /api/auth/signin/*, /api/auth/signout, /api/auth/callback/*
export const { GET, POST } = handlers;

// Ensure this runs in the Node.js runtime (not Edge)
// PrismaClient requires Node.js
export const runtime = "nodejs";
