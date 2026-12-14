import { validateChat, validateId } from '../utils/validation.js';
export function createTutorController(service, memory) {
  return {
    async chat(req, res) {
      const { conversationId, prompt } = validateChat(req.body);
      const result = await service.chat(conversationId, prompt);
      return res.status(200).json(result);
    },
    async list(_req, res) {
      const result = await memory.list();
      return res.status(200).json(result);
    },
    async messages(req, res) {
      const result = await memory.read(validateId(req.params.id));
      return res.status(200).json(result);
    }
  };
}
