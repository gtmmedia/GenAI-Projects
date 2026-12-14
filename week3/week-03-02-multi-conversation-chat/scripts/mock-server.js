import 'dotenv/config';
import { createApp } from '../src/app.js';
import { createAIService } from '../src/services/ai.js';
import { mockModel } from './mock-model.js';
const port = Number(process.env.PORT || 4002);
createApp(createAIService(mockModel([], 1500))).listen(port,'127.0.0.1',()=>console.log(`SIMULATED provider only: http://127.0.0.1:${port}. Send simulate-provider-error for a synthetic 502.`));
