import mongoose from 'mongoose';
const schema = new mongoose.Schema({
  profileId: { type: mongoose.Schema.Types.ObjectId, ref: 'InterviewProfile', required: true, index: true },
  questionsText: { type: String, required: true, trim: true },
  createdAt: { type: Date, default: Date.now, required: true }
});
export default mongoose.model('PracticeSet', schema);
