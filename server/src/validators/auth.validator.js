import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';

extendZodWithOpenApi(z);

export const emailSchema = z
  .string({ required_error: 'Email is required' })
  .trim()
  .toLowerCase()
  .max(254)
  .email('Invalid email address');

export const usernameSchema = z
  .string({ required_error: 'Username is required' })
  .trim()
  .min(3, 'Username must be 3-30 characters')
  .max(30, 'Username must be 3-30 characters')
  .regex(/^[a-zA-Z0-9_]+$/, 'Username may only contain letters, numbers, and underscores');

export const displayNameSchema = z
  .string({ required_error: 'Display name is required' })
  .trim()
  .min(1, 'Display name is required')
  .max(60, 'Display name must be at most 60 characters');

export const passwordInputSchema = z
  .string({ required_error: 'Password is required' })
  .min(12, 'Password must be at least 12 characters')
  .max(128, 'Password must be at most 128 characters');

export const registerSchema = z
  .object({
    email: emailSchema,
    username: usernameSchema,
    displayName: displayNameSchema,
    password: passwordInputSchema,
  })
  .strict();

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string({ required_error: 'Password is required' }).min(1).max(128),
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    email: emailSchema,
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: z.string({ required_error: 'Reset token is required' }).trim().min(16).max(256),
    password: passwordInputSchema,
  })
  .strict();

export const verifyEmailSchema = z
  .object({
    token: z.string({ required_error: 'Verification token is required' }).trim().min(16).max(256),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string({ required_error: 'Current password is required' }).min(1).max(128),
    newPassword: passwordInputSchema,
  })
  .strict();

export const sessionIdParamsSchema = z
  .object({
    id: z.string().trim().min(8).max(64),
  })
  .strict();
