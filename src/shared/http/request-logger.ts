import type { RequestHandler } from "express";

import { env } from "../../config/env.js";

export const requestLogger: RequestHandler = (req, res, next) => {
  const startedAt = Date.now();

  res.on("finish", () => {
    const duration = Date.now() - startedAt;
    console.log(
      `${req.method} ${req.originalUrl} ${res.statusCode} ${duration}ms`,
    );
  });

  next();
};

export const shouldLogRequests = env.NODE_ENV !== "test";
