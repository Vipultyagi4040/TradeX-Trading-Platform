import { z } from 'zod';
import { displayNameSchema } from './auth.validator.js';

export const updateProfileSchema = z
  .object({
    displayName: displayNameSchema.optional(),
    preferences: z
      .object({
        theme: z.enum(['dark', 'light']).optional(),
        defaultOrderType: z.enum(['MARKET', 'LIMIT']).optional(),
        afterHoursSimulation: z.boolean().optional(),
        notifications: z
          .object({
            orderFills: z.boolean().optional(),
            priceAlerts: z.boolean().optional(),
            sessionUpdates: z.boolean().optional(),
          })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine(
    (data) => data.displayName !== undefined || data.preferences !== undefined,
    'At least one updatable field must be provided',
  );

export const deactivateAccountSchema = z
  .object({
    password: z.string({ required_error: 'Password is required' }).min(1).max(128),
  })
  .strict();
