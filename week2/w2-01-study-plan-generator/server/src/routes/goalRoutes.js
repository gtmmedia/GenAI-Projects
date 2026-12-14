import { Router } from "express";
import { goalController } from "../controllers/goalController.js";

export function createGoalRouter() {
  const router = Router();
  router.get("/", goalController.list);
  router.post("/", goalController.create);
  router.get("/:id", goalController.get);
  router.patch("/:id", goalController.update);
  return router;
}
