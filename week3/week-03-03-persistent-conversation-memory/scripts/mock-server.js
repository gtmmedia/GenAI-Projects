import 'dotenv/config';
import { connectDatabase } from '../src/config/database.js';
import { createMongoMemory } from '../src/services/mongoMemory.js';
import { createApp } from '../src/app.js';
import { createAIService } from '../src/services/ai.js';
import { mockModel } from './mock-model.js';
const memory = createMongoMemory(await connectDatabase());
createApp(memory, createAIService(mockModel([], 1000))).listen(Number(process.env.PORT || 4003), '127.0.0.1', () => console.log('Simulated model; real MongoDB.'));
