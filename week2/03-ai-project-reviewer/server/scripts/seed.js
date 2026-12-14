import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import Rubric from '../src/models/Rubric.js';
import Submission from '../src/models/Submission.js';
import { mockRubric, completeExample, summaryExample, adversarialExample } from './fixtures.js';
try {
  await connectDB();
  const rubric = await Rubric.findOne({title:mockRubric.title}) || await Rubric.create(mockRubric);
  for (const example of [completeExample, summaryExample, adversarialExample]) {
    await Submission.findOneAndUpdate({rubricId:rubric._id,projectName:example.projectName}, {$setOnInsert:{...example,rubricId:rubric._id,status:'pending'}}, {upsert:true,new:true,runValidators:true});
  }
  console.log('Mock rubric and 3 synthetic submissions ready; no reviews fabricated.');
} finally { await mongoose.disconnect(); }
