import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';
import Rubric from './models/Rubric.js';
import Submission from './models/Submission.js';
import Review from './models/Review.js';
try {
  await connectDB();
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!hello.setName && hello.msg !== 'isdbgrid') throw new Error('Approval requires MongoDB replica set or sharded cluster. See README.');
  for (const model of [Rubric, Submission, Review]) await model.init();
  const port = Number(process.env.PORT || 4001);
  createApp().listen(port, '127.0.0.1', () => console.info(`API at http://127.0.0.1:${port}`));
} catch (error) { console.error('Startup failed:', error.message.startsWith('Approval requires') ? error.message : error.name); await mongoose.disconnect(); process.exitCode = 1; }
