// Every error the client can receive (see "error" in the API responses).
const STATUS = {
  auth: 401,
  bad_password: 401,
  too_many_attempts: 429,
  rate_limited: 429,
  bad_request: 400,
  too_large: 413,
  not_configured: 500,
  upstream: 502,
  timeout: 504,
};

export class ApiError extends Error {
  /** `detail` is only for the server log. */
  constructor(code, detail = "") {
    super(detail || code);
    this.code = code;
    this.status = STATUS[code];
  }
}
