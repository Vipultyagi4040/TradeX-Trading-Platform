/**
 * Sends a standardized Section 18 success envelope.
 * @param {import('express').Response} res
 * @param {number} statusCode
 * @param {unknown} data
 * @param {object} [meta]
 * @returns {import('express').Response}
 */
export function sendSuccess(res, statusCode, data, meta) {
  const payload = {
    success: true,
    data,
    requestId: res.locals.requestId,
  };
  if (meta !== undefined) {
    payload.meta = meta;
  }
  return res.status(statusCode).json(payload);
}

/**
 * Sends a standardized Section 18 error envelope.
 * @param {import('express').Response} res
 * @param {number} statusCode
 * @param {{ code: string, message: string, details?: Array<object> }} error
 * @param {string} [requestId]
 * @returns {import('express').Response}
 */
export function sendError(res, statusCode, error, requestId) {
  const errBody = {
    code: error.code,
    message: error.message,
  };
  if (error.details !== undefined) {
    errBody.details = error.details;
  }
  return res.status(statusCode).json({
    success: false,
    error: errBody,
    requestId: requestId ?? res.locals.requestId,
  });
}
