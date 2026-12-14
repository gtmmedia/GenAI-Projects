// db.js - connect to MongoDB and make sure the indexes exist.
import mongoose from "mongoose";
import { StudyGoal } from "../models/StudyGoal.js";
import { StudyPlan } from "../models/StudyPlan.js";

export async function connectDb(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  // The unique index on StudyPlan.idempotencyKey is what makes duplicate confirmations safe.
  // Build indexes now so the first request cannot race the index creation.
  await Promise.all([StudyGoal.init(), StudyPlan.init()]);
}

export const disconnectDb = () => mongoose.disconnect();
