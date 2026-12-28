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
  // About the learner's own provider
  llm_url: 400,
  llm_pdf: 400,
  llm_key: 502,
  llm_request: 502,
  llm_unreachable: 502,
  llm_quota: 429,
  // About the CLI of a subscription
  llm_files: 400,
  llm_cli_local: 400,
  llm_cli: 502,
  llm_cli_login: 502,
  llm_cli_missing: 502,
};

export class ApiError extends Error {
  /** `detail` is only for the server log. */
  constructor(code, detail = "") {
    super(detail || code);
    this.code = code;
    this.status = STATUS[code];
  }
}
