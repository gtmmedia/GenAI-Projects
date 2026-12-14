import 'dotenv/config';
import { createApp } from './app.js';
import { createModel } from './config/model.js';
import { createAIService } from './services/ai.js';

try {
  const port = Number(process.env.PORT || 4002);
  const app = createApp(createAIService(createModel()));
  app.listen(port, '127.0.0.1', () => console.log(`Tutor listening at http://127.0.0.1:${port}`));
} catch {
  console.error('Startup failed. Check .env and installed dependencies.');
  process.exitCode = 1;
}
