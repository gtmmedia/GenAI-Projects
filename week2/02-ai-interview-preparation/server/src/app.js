import express from 'express';
import Profile from './models/InterviewProfile.js';
import Practice from './models/PracticeSet.js';
import Review from './models/AnswerReview.js';
import { createModel } from './config/model.js';
import { createAIService } from './services/aiService.js';
import { createPracticeService } from './services/practiceService.js';
import { createProfileController } from './controllers/profileController.js';
import { createPracticeController } from './controllers/practiceController.js';
import { apiRoutes } from './routes/api.js';
import { errorHandler } from './utils/errors.js';
export function createApp({ models = { Profile, Practice, Review }, invokeAI = createAIService(createModel) } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.use('/api', apiRoutes(createProfileController(models), createPracticeController({ ...models, service: createPracticeService(invokeAI) })));
  app.use((req, res) => res.status(404).json({ error: 'Route not found' }));
  app.use(errorHandler);
  return app;
}
