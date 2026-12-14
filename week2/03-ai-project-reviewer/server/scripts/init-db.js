import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import Rubric from '../src/models/Rubric.js';
import Submission from '../src/models/Submission.js';
import Review from '../src/models/Review.js';
try { await connectDB(); for (const model of [Rubric, Submission, Review]) await model.init(); console.log('Collections and indexes ready'); }
finally { await mongoose.disconnect(); }
