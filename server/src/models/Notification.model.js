import mongoose from 'mongoose';
import { configureSchemaSerialization, stripControlChars } from './helpers.js';

const NINETY_DAYS_SECONDS = 90 * 24 * 60 * 60;

const notificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, required: true, maxlength: 64 },
    title: { type: String, required: true, maxlength: 160, set: stripControlChars },
    body: { type: String, required: true, maxlength: 1000, set: stripControlChars },
    readAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false }, strict: true },
);

notificationSchema.index({ userId: 1, readAt: 1, createdAt: -1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: NINETY_DAYS_SECONDS });

configureSchemaSerialization(notificationSchema);

export const Notification = mongoose.model('Notification', notificationSchema);
