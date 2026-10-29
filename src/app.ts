import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import type { Env } from "@/config/env.js";
import { configureLogger, logger } from "@/infrastructure/logger/logger.js";
import { routes } from "@/routes/index.js";
import { requestIdMiddleware } from "@/shared/middleware/request-id.middleware.js";
import { errorMiddleware } from "@/shared/middleware/error-middleware.js";
import { notFoundMiddleware } from "@/shared/middleware/not-found.middleware.js";
import { chatRoutes } from "@/modules/chat/chat.route.js";

export async function createApp(env: Env): Promise<express.Express> {
  const app = express();

  // Run before CORS/body parsing so preflight and malformed JSON also have an ID.
  app.use(requestIdMiddleware);
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN, exposedHeaders: ["X-Request-Id"] }));
  app.use(express.json({ limit: "1mb" }));

  if (env.NODE_ENV === "development") {
    const { swaggerRoutes } =
      await import("@/infrastructure/swagger/swagger.js");
    app.use("/docs", swaggerRoutes);
  }

  app.use("/api", chatRoutes);
  app.use("/api/v1", routes);
  app.use(notFoundMiddleware);
  app.use(errorMiddleware);
  return app;
}

// Importing createApp for tests must not open the application port.
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const { env } = await import("@/config/env.js");
  configureLogger(env);
  await import("@/infrastructure/database/supabase.js");
  const app = await createApp(env);
  app.listen(env.PORT, () => {
    logger.info("Server started", { port: env.PORT });
  });
}
