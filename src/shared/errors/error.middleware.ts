import type { ErrorRequestHandler } from "express";
import multer from "multer";
import { ZodError } from "zod";

import { AppError } from "./app-error.js";
import { mapPrismaError } from "./prisma-errors.js";

export const errorMiddleware: ErrorRequestHandler = (
  error,
  _req,
  res,
  next,
) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof AppError) {
    res.status(error.statusCode).json({
      error: {
        code: error.code,
        message: error.message,
      },
    });
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Please check the submitted data.",
        details: error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      },
    });
    return;
  }

  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      res.status(400).json({
        error: {
          code: "FILE_TOO_LARGE",
          message: "The uploaded image must not exceed 1 MB.",
        },
      });
      return;
    }

    if (
      error.code === "LIMIT_FILE_COUNT" ||
      error.code === "LIMIT_UNEXPECTED_FILE"
    ) {
      res.status(400).json({
        error: {
          code: "INVALID_FILE_UPLOAD",
          message: "Only one file with the field name 'logo' is allowed.",
        },
      });
      return;
    }

    res.status(400).json({
      error: {
        code: "FILE_UPLOAD_ERROR",
        message: "The uploaded file could not be processed.",
      },
    });
    return;
  }

  const prismaError = mapPrismaError(error);

  if (prismaError) {
    res.status(prismaError.statusCode).json({
      error: {
        code: prismaError.code,
        message: prismaError.message,
      },
    });
    return;
  }

  console.error("Unhandled API error:", error);

  res.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred.",
    },
  });
};
