import mongoose from 'mongoose';
const schema = new mongoose.Schema({
  _id: { type: String, required: true, match: /^[A-Za-z0-9_-]{1,100}$/ },
  title: { type: String, required: true, maxlength: 100 }
}, { timestamps: true, versionKey: false, bufferCommands: false });
schema.index({ updatedAt: -1, _id: 1 });
export const Conversation = mongoose.model('Conversation', schema);
