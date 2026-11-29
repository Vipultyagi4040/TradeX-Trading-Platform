import mongoose from 'mongoose';
import { AUDIT_ACTION_VALUES } from '../constants/orderStatus.js';
import { ACTOR_ROLE_VALUES } from '../constants/roles.js';
import { attachImmutableHooks, configureSchemaSerialization } from './helpers.js';

const auditLogSchema = new mongoose.Schema(
  {
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    actorRole: { type: String, required: true, enum: ACTOR_ROLE_VALUES },
    action: { type: String, required: true, enum: AUDIT_ACTION_VALUES },
    targetType: { type: String, maxlength: 64 },
    targetId: { type: String, maxlength: 128 },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    requestId: { type: String, maxlength: 128 },
    ipHash: { type: String, maxlength: 128 },
    userAgent: { type: String, maxlength: 256 },
  },
  { timestamps: { createdAt: true, updatedAt: false }, strict: true },
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ actorId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });

attachImmutableHooks(auditLogSchema, 'AuditLog');
configureSchemaSerialization(auditLogSchema, ['ipHash']);

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
