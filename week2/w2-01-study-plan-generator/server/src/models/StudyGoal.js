// StudyGoal - what the student wants to learn, by when, and how much time they have.
// (Reconstructed baseline: your real StudyPilot model may have more fields.)
import mongoose from "mongoose";

const studyGoalSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    topics: {
      type: [{ type: String, trim: true, maxlength: 80 }],
      validate: { validator: (t) => Array.isArray(t) && t.length > 0 && t.length <= 30, message: "A goal needs between 1 and 30 topics." },
    },
    deadline: { type: Date, required: true },
    hoursPerDay: { type: Number, required: true, min: 0.25, max: 24 },
    proficiency: { type: String, required: true, enum: ["Beginner", "Intermediate", "Advanced"] },
  },
  // timestamps adds createdAt and updatedAt. updatedAt is our "goal version": it changes on every real edit.
  { timestamps: true }
);

export const StudyGoal = mongoose.model("StudyGoal", studyGoalSchema);
