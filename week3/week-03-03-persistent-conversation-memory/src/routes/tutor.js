import { Router } from 'express';
import { createTutorController } from '../controllers/tutor.js';
import { createTutorService } from '../services/tutor.js';
const wrap = fn => (req, res, next) => Promise.resolve().then(() => fn(req, res)).catch(next);
export function createTutorRouter(memory, invoke) {
  const router = Router();
  const controller = createTutorController(createTutorService(memory, invoke), memory);
  router.post('/tutor/chat', wrap(controller.chat));
  router.get('/conversations', wrap(controller.list));
  router.get('/conversations/:id/messages', wrap(controller.messages));
  return router;
}
