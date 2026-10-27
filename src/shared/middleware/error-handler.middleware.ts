import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { errorMetadata, logger } from "../../infrastructure/logger/logger.js";
import { AppError } from "../errors/app-error.js";
import { ERROR_CODES } from "../errors/error-codes.js";

export const errorHandlerMiddleware: ErrorRequestHandler = (
  error: unknown,
  req,
  res,
  next,
) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  let normalized = new AppError("Internal server error", {
    statusCode: 500,
    code: ERROR_CODES.INTERNAL_SERVER_ERROR,
    isOperational: false,
  });

  if (error instanceof ZodError) {
    normalized = new AppError("Invalid request data", {
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
      details: error.issues.map((issue) => ({
        path: issue.path,
        code: issue.code,
        // Do not echo custom Zod messages that might embed the submitted value.
        message: "Invalid value",
      })),
    });
  } else if (
    error instanceof AppError &&
    error.isOperational &&
    Number.isInteger(error.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode <= 599
  ) {
    normalized = error;
  } else if (error instanceof Error && "type" in error) {
    // express.json errors bypass routes but still use the same error contract.
    switch (error.type) {
      case "entity.parse.failed":
        normalized = new AppError("Invalid JSON body", {
          statusCode: 400,
          code: ERROR_CODES.BAD_REQUEST,
        });
        break;
      case "entity.too.large":
        normalized = new AppError("Request body exceeds the 1 MB limit", {
          statusCode: 413,
          code: ERROR_CODES.PAYLOAD_TOO_LARGE,
        });
        break;
      case "charset.unsupported":
      case "encoding.unsupported":
        normalized = new AppError("Unsupported request encoding", {
          statusCode: 415,
          code: ERROR_CODES.UNSUPPORTED_MEDIA_TYPE,
        });
        break;
      case "request.aborted":
      case "request.size.invalid":
        normalized = new AppError("Invalid request body", {
          statusCode: 400,
          code: ERROR_CODES.BAD_REQUEST,
        });
        break;
    }
  }

  if (normalized.statusCode >= 500) {
    logger.error("HTTP request failed", {
      requestId: req.requestId,
      method: req.method,
      path: req.path,
      statusCode: normalized.statusCode,
      errorCode: normalized.code,
      ...errorMetadata(error),
    });
  }

  const serverError = normalized.statusCode >= 500;
  res.status(normalized.statusCode).json({
    success: false,
    error: {
      code: normalized.code,
      message: serverError
        ? normalized.statusCode === 503
          ? "Service unavailable"
          : "Internal server error"
        : normalized.message,
      ...(!serverError && normalized.details !== undefined
        ? { details: normalized.details }
        : {}),
    },
    requestId: req.requestId,
  });
};
