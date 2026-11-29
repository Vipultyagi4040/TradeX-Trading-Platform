/**
 * User roles and account statuses (PRD Sections 7 & 17.1).
 */
export const ROLES = Object.freeze({
  USER: 'USER',
  ADMIN: 'ADMIN',
});

export const ROLE_VALUES = Object.freeze(Object.values(ROLES));

export const USER_STATUSES = Object.freeze({
  ACTIVE: 'ACTIVE',
  SUSPENDED: 'SUSPENDED',
  DEACTIVATED: 'DEACTIVATED',
});

export const USER_STATUS_VALUES = Object.freeze(Object.values(USER_STATUSES));

export const ACTOR_ROLES = Object.freeze({
  USER: 'USER',
  ADMIN: 'ADMIN',
  SYSTEM: 'SYSTEM',
});

export const ACTOR_ROLE_VALUES = Object.freeze(Object.values(ACTOR_ROLES));
