import { Router } from 'express';
import { asyncRoute } from '../utils/errors.js';
export function apiRoutes(rubric, submission, review) {
  const r = Router();
  r.post('/rubrics', asyncRoute(rubric.create));
  r.get('/rubrics', asyncRoute(rubric.list));
  r.post('/submissions', asyncRoute(submission.create));
  r.get('/submissions', asyncRoute(submission.list));
  r.post('/submissions/:id/reviews', asyncRoute(review.generate));
  r.get('/submissions/:id/reviews', asyncRoute(review.list));
  r.patch('/reviews/:id/approve', asyncRoute(review.approve));
  return r;
}
