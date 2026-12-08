import { z } from "zod";

// For choosing a password: registration, reset and account settings
export const newPasswordSchema = z.string().min(8).max(128);
