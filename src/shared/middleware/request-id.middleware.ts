import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";

export const requestIdMiddleware: RequestHandler = (req, res, next) => {
  const incomingId = req.get("x-request-id");
  req.requestId =
    incomingId && /^[A-Za-z0-9._-]{1,128}$/.test(incomingId)
      ? incomingId
      : randomUUID();
  res.setHeader("X-Request-Id", req.requestId);
  next();
};
