import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";

import { env, isProduction } from "./config/env.js";
import { prisma } from "./config/prisma.js";
import { errorMiddleware } from "./shared/errors/error.middleware.js";
import { notFoundHandler } from "./shared/http/not-found.js";
import {
  requestLogger,
  shouldLogRequests,
} from "./shared/http/request-logger.js";

import authRoutes from "./modules/auth/auth.routes.js";
import tenantRoutes from "./modules/tenants/tenant.routes.js";
import organizationRoutes from "./modules/organizations/organization.routes.js";
import attachmentRoutes from "./modules/attachments/attachment.routes.js";
import userRoutes from "./modules/users/users.routes.js";
import peopleRoutes from "./modules/people/people.routes.js";
import membershipTypeRoutes from "./modules/membership-types/membership-type.routes.js";
import customFieldRoutes from "./modules/custom-fields/custom-field.routes.js";
import membershipRoutes from "./modules/memberships/membership.routes.js";
import templateRoutes from "./modules/templates/template.routes.js";
import cardRoutes from "./modules/cards/card.routes.js";
import referenceRoutes from "./modules/reference/reference.routes.js";

const app = express();

if (isProduction) {
  // Required so rate limiting and secure cookies see the real client address.
  app.set("trust proxy", 1);
}

app.use(helmet());

app.use(
  cors({
    origin: env.FRONTEND_URL,
    credentials: true,
  }),
);

app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

// API responses are per-user data. Conditional requests can produce an empty
// 304 body that XHR clients receive as an empty string, so skip caching them.
app.set("etag", false);
app.use("/api", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

if (shouldLogRequests) {
  app.use(requestLogger);
}

app.get("/health", (_req, res) => {
  res.status(200).json({
    data: {
      status: "ok",
      service: "cardforge-backend",
    },
  });
});

app.get("/health/db", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.status(200).json({
      data: {
        status: "ok",
        database: "connected",
      },
    });
  } catch {
    res.status(503).json({
      error: {
        code: "DATABASE_UNAVAILABLE",
        message: "The database is not reachable.",
      },
    });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/tenant", tenantRoutes);
app.use("/api/organizations", organizationRoutes);
app.use("/api/attachments", attachmentRoutes);
app.use("/api/users", userRoutes);
app.use("/api/people", peopleRoutes);
app.use("/api/membership-types", membershipTypeRoutes);
app.use("/api/memberships", membershipRoutes);
app.use("/api/templates", templateRoutes);
app.use("/api/cards", cardRoutes);
app.use("/api/reference", referenceRoutes);
app.use("/api/organizations/:id/fields", customFieldRoutes);

// These two must stay last.
app.use(notFoundHandler);
app.use(errorMiddleware);

export default app;
