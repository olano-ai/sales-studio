// The error every request handler throws to answer with a status and a
// message that is safe to show. It lives in a file with no imports so that
// code outside the request path (the standalone server's accounts) can throw
// it too.
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    /** Extra fields for the JSON body, next to `error`. */
    public extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}
