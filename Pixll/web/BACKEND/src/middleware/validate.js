import { badRequest } from '../lib/errors.js';

// Validates req[source] with a zod schema and stores the parsed result in
// req.valid[source]. (Express 5 makes req.query read-only, so we never
// overwrite the original.)
export function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source] ?? {});
    if (!result.success) {
      const first = result.error.issues[0];
      const where = first?.path?.length ? `${first.path.join('.')}: ` : '';
      return next(badRequest(`${where}${first?.message || 'Invalid input.'}`, result.error.issues));
    }
    req.valid = { ...(req.valid || {}), [source]: result.data };
    next();
  };
}
