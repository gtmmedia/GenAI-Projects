import express from 'express';
import mongoose from 'mongoose';
import Rubric from './models/Rubric.js';
import Submission from './models/Submission.js';
import Review from './models/Review.js';
import { createModel } from './config/model.js';
import { createAIService } from './services/aiService.js';
import { createReviewService } from './services/reviewService.js';
import { createRubricController } from './controllers/rubricController.js';
import { createSubmissionController } from './controllers/submissionController.js';
import { createReviewController } from './controllers/reviewController.js';
import { apiRoutes } from './routes/api.js';
import { errorHandler } from './utils/errors.js';
export function createApp({ models = { Rubric, Submission, Review }, invokeAI = createAIService(createModel), transaction = fn => mongoose.connection.transaction(fn) } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));
  app.use('/api', apiRoutes(createRubricController(models), createSubmissionController(models), createReviewController({ ...models, generateDraft: createReviewService(invokeAI), transaction })));
  app.use((req, res) => res.status(404).json({ error: 'Route not found' }));
  app.use(errorHandler);
  return app;
}
