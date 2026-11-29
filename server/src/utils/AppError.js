/**
 * Canonical application error carrying stable API error code, HTTP status, and safe field details.
 */
export class AppError extends Error {
  /**
   * @param {string} code - Stable error code from ERROR_CODES.
   * @param {number} httpStatus - HTTP status code.
   * @param {string} message - Safe user-facing message.
   * @param {Array<{ field?: string, message: string }>} [details] - Optional field-level validation details.
   */
  constructor(code, httpStatus, message, details) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.httpStatus = httpStatus;
    if (details !== undefined) {
      this.details = details;
    }
    this.isOperational = true;
  }
}
