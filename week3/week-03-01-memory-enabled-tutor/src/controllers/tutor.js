import { validateChat, validateId } from '../utils/validation.js';

export function createTutorController(service) {
  return {
    async chat(req, res) {
      const { conversationId, prompt } = validateChat(req.body);
      const result = await service.chat(conversationId, prompt);
      return res.status(200).json(result);
    },
    clear(req, res) {
      service.clear(validateId(req.params.id));
      return res.status(204).end();
    }
  };
}
