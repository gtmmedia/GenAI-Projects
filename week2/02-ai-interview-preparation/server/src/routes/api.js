import { Router } from 'express';
import { asyncRoute } from '../utils/errors.js';
export function apiRoutes(profiles, practice) {
  const router = Router();
  router.post('/profiles', asyncRoute(profiles.create));
  router.get('/profiles', asyncRoute(profiles.list));
  router.get('/profiles/:id/reviews', asyncRoute(profiles.reviews));
  router.get('/profiles/:id/practice', asyncRoute(profiles.practiceSets));
  router.post('/practice/generate', asyncRoute(practice.generate));
  router.post('/practice/review', asyncRoute(practice.review));
  return router;
}
