import 'dotenv/config';
import { createApp } from './app.js';
import { createModel } from './config/model.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { createMongoMemory } from './services/mongoMemory.js';
import { createAIService } from './services/ai.js';
try {
  const port = Number(process.env.PORT || 4003);
  const invoke = createAIService(createModel());
  const memory = createMongoMemory(await connectDatabase());
  const server = createApp(memory, invoke).listen(port, '127.0.0.1', () => console.log(`Tutor listening at http://127.0.0.1:${port}`));
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {
    server.close(async () => { await disconnectDatabase(); });
  });
} catch {
  console.error('Startup failed. Check dependencies, MongoDB and .env.');
  await disconnectDatabase().catch(() => {});
  process.exitCode = 1;
}
