import mongoose from 'mongoose';
import { ROLES, ROLE_VALUES, USER_STATUSES, USER_STATUS_VALUES } from '../constants/roles.js';
import { configureSchemaSerialization, stripControlChars } from './helpers.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-zA-Z0-9_]{3,30}$/;

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: [EMAIL_RE, 'Invalid email address format'],
    },
    username: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 30,
      match: [USERNAME_RE, 'Username must be 3-30 alphanumeric or underscore characters'],
    },
    displayName: {
      type: String,
      required: true,
      minlength: 1,
      maxlength: 60,
      set: stripControlChars,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      required: true,
      enum: ROLE_VALUES,
      default: ROLES.USER,
    },
    status: {
      type: String,
      required: true,
      enum: USER_STATUS_VALUES,
      default: USER_STATUSES.ACTIVE,
    },
    suspendedReason: { type: String, maxlength: 500, set: stripControlChars },
    suspendedAt: { type: Date },
    suspendedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    emailVerifiedAt: { type: Date },
    failedLoginCount: { type: Number, default: 0, min: 0, select: false },
    lockUntil: { type: Date, select: false },
    lastFailedLoginAt: { type: Date, select: false },
    passwordChangedAt: { type: Date, default: Date.now },
    tokenVersion: { type: Number, required: true, default: 0, min: 0 },
    lastLoginAt: { type: Date },
    preferences: {
      theme: { type: String, enum: ['dark', 'light'], default: 'dark' },
      defaultOrderType: { type: String, enum: ['MARKET', 'LIMIT'], default: 'MARKET' },
      afterHoursSimulation: { type: Boolean, default: true },
      notifications: {
        orderFills: { type: Boolean, default: true },
        priceAlerts: { type: Boolean, default: true },
        sessionUpdates: { type: Boolean, default: false },
      },
    },
  },
  { timestamps: true, strict: true },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ username: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });
userSchema.index({ status: 1, createdAt: -1 });
userSchema.index({ role: 1 });

configureSchemaSerialization(userSchema, [
  'passwordHash',
  'failedLoginCount',
  'lockUntil',
  'lastFailedLoginAt',
]);

export const User = mongoose.model('User', userSchema);
