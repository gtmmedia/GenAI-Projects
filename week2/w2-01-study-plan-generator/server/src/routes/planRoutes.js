import { Router } from "express";

export function createPlanRouter(controller) {
  const router = Router();
  router.post("/preview", controller.preview);
  router.post("/confirm", controller.confirm);
  router.get("/", controller.list);
  return router;
}
