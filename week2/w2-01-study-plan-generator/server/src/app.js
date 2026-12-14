// app.js - builds the Express app. It does NOT connect to the database or create the model:
// those are passed in / done by server.js, so tests can supply a fake model and a test database.
import express from "express";
import cors from "cors";
import { createPlannerService } from "./services/plannerService.js";
import { createPlanService } from "./services/planService.js";
import { createPlanController } from "./controllers/planController.js";
import { createPlanRouter } from "./routes/planRoutes.js";
import { createGoalRouter } from "./routes/goalRoutes.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";

/**
 * @param {{ invokeModel: Function, now?: () => Date, clientOrigin?: string }} deps
 */
export function createApp({ invokeModel, now = () => new Date(), clientOrigin }) {
  const app = express();

  if (clientOrigin) app.use(cors({ origin: clientOrigin }));
  // 300kb: room for a 50,000-character plan even when every character is multi-byte.
  app.use(express.json({ limit: "300kb" }));

  const planner = createPlannerService({ invokeModel });
  const planService = createPlanService({ planner, now });

  app.use("/api/plans", createPlanRouter(createPlanController(planService)));
  app.use("/api/goals", createGoalRouter());

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
