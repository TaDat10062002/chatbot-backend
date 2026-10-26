import type { RequestHandler } from 'express';
import { z } from 'zod';

interface RequestSchemas {
  body?: z.ZodType;
  params?: z.ZodType;
  query?: z.ZodType;
}

export function validate(schemas: RequestSchemas): RequestHandler {
  const schema = z.object(schemas);

  return async (req, _res, next) => {
    // Express 5 exposes req.query as a getter; preserve the original request.
    req.validated = await schema.parseAsync({
      body: req.body as unknown,
      params: req.params,
      query: req.query,
    });
    next();
  };
}
