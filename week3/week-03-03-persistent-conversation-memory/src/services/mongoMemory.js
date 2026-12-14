import { HttpError } from '../utils/errors.js';
// Dependencies are injected so the query shape and write order can be tested offline.
export function createMongoMemory({ Conversation, Message }) {
  async function get(id) {
    const rows = await Message.find({ conversationId: id })
      .sort({ createdAt: 1, _id: 1 })
      .select({ role: 1, content: 1, _id: 0 }).lean();
    return rows.map(({ role, content }) => ({ role, content }));
  }
  return {
    get,
    async appendTurn(id, prompt, response) {
      // $setOnInsert preserves the original title; timestamps update automatically.
      await Conversation.updateOne({ _id: id }, {
        $setOnInsert: { title: prompt.slice(0, 100) }
      }, { upsert: true, runValidators: true });
      // Ordered insert, NOT a transaction. A database failure may leave metadata
      // or the first message written. Both writes must resolve before HTTP 200.
      await Message.insertMany([
        { conversationId: id, role: 'user', content: prompt },
        { conversationId: id, role: 'assistant', content: response }
      ], { ordered: true });
    },
    async list() {
      const rows = await Conversation.find({}).sort({ updatedAt: -1, _id: 1 })
        .select({ _id: 1, title: 1, updatedAt: 1 }).lean();
      return rows.map(({ _id, title, updatedAt }) => ({ id: _id, title, updatedAt }));
    },
    async read(id) {
      const conversation = await Conversation.findById(id).select({ _id: 1 }).lean();
      if (!conversation) throw new HttpError(404, 'Conversation not found.');
      return { conversationId: id, messages: await get(id) };
    }
  };
}
