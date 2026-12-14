import { validateGenerate, validateReview } from '../utils/validation.js';
import { requireProfile } from './profileController.js';
import { requireText } from '../services/practiceService.js';
export function createPracticeController({ Profile, Practice, Review, service }) {
  return {
    async generate(req, res) {
      const { profileId, questionCount } = validateGenerate(req.body);
      const profile = await requireProfile(Profile, profileId);
      const questionsText = requireText(await service.generate(profile, questionCount));
      const saved = await Practice.create({ profileId: profile._id, questionsText });
      return res.status(201).json(saved);
    },
    async review(req, res) {
      const { profileId, question, answer, rubric } = validateReview(req.body);
      const profile = await requireProfile(Profile, profileId);
      const feedback = requireText(await service.review(profile, question, answer, rubric));
      const saved = await Review.create({ profileId: profile._id, question, answer, rubric, feedback });
      return res.status(201).json(saved);
    }
  };
}
