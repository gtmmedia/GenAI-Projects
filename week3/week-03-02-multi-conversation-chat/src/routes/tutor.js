import { Router } from 'express';
import { createTutorController } from '../controllers/tutor.js';
import { createTutorService } from '../services/tutor.js';
import { createArrayMemory, createMapMemory, createStatelessMemory } from '../services/memory.js';

const wrap = fn => (req, res, next) => Promise.resolve().then(() => fn(req, res)).catch(next);

export function createTutorRouter(invoke) {
  const router = Router();
  const map = createTutorController(createTutorService(createMapMemory(), invoke));
  const array = createTutorController(createTutorService(createArrayMemory(), invoke, { shared: true }));
  const stateless = createTutorController(createTutorService(createStatelessMemory(), invoke));
  router.post('/chat', wrap(map.chat));
  router.delete('/conversations/:id', wrap(map.clear));
  // Synthetic classroom demonstrations only; do not use shared Array with real users.
  router.post('/demo/stateless', wrap(stateless.chat));
  router.post('/demo/array', wrap(array.chat));
  return router;
}
