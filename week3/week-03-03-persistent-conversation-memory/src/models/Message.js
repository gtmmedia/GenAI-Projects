import mongoose from 'mongoose';
const schema = new mongoose.Schema({
  conversationId: { type: String, ref: 'Conversation', required: true },
  role: { type: String, enum: ['user', 'assistant'], required: true },
  content: { type: String, required: true }
}, { timestamps: true, versionKey: false, bufferCommands: false });
schema.index({ conversationId: 1, createdAt: 1, _id: 1 });
export const Message = mongoose.model('Message', schema);
