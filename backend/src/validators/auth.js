import { z } from 'zod';
const email = z.string().trim().toLowerCase().email();
// bcrypt ignores everything after 72 bytes
const password = z.string().min(8).refine(p => Buffer.byteLength(p) <= 72, 'Password is too long');
export const signupSchema = z.object({ email, password, name: z.string().trim().min(1).max(50) });
export const loginSchema = z.object({ email, password: z.string().min(1).max(200) });
