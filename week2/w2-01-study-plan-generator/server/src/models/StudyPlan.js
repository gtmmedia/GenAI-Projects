// StudyPlan - a saved plan for a goal.
// (Reconstructed baseline. The only addition for this assignment is the optional idempotencyKey.)
import mongoose from "mongoose";

const studyPlanSchema = new mongoose.Schema(
  {
    goalId: { type: mongoose.Schema.Types.ObjectId, ref: "StudyGoal", required: true, index: true },
    // maxlength 50,000 is the model-level limit the assignment mentions: a SECOND line of defence
    // behind the controller validation.
    generatedPlan: { type: String, required: true, maxlength: 50_000 },
    source: { type: String, enum: ["ai", "manual"], default: "ai" },
    // BONUS: hash of (goalId + goalVersion + approved text). The UNIQUE index means the database itself
    // refuses a second identical confirmation, even when two requests arrive at the same instant.
    // `sparse` lets older plans without a key coexist.
    idempotencyKey: { type: String, unique: true, sparse: true },
  },
  {
    timestamps: true,
    toJSON: {
      // Never send internal fields to the client.
      transform: (_doc, ret) => { delete ret.idempotencyKey; delete ret.__v; return ret; },
    },
  }
);

export const StudyPlan = mongoose.model("StudyPlan", studyPlanSchema);
