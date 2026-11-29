import mongoose from 'mongoose';
import { configureSchemaSerialization } from './helpers.js';

const settingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true, maxlength: 64 },
    value: { type: mongoose.Schema.Types.Mixed, required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: { createdAt: false, updatedAt: true }, strict: true },
);

settingSchema.index({ key: 1 }, { unique: true });

configureSchemaSerialization(settingSchema);

export const Setting = mongoose.model('Setting', settingSchema);
