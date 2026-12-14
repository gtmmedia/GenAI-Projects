import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import Profile from '../src/models/InterviewProfile.js';
try {
  await connectDB();
  for (const experienceLevel of ['Beginner', 'Advanced']) {
    const filter = { role: 'Frontend Developer', experienceLevel, topics: ['JavaScript', 'React', 'browser APIs'] };
    const profile = await Profile.findOneAndUpdate(filter, { $setOnInsert: filter }, { upsert: true, new: true, runValidators: true });
    console.log(profile._id.toString(), profile.experienceLevel);
  }
} catch (error) { console.error('Seed failed:', error.name); process.exitCode = 1; }
finally { await mongoose.disconnect(); }
