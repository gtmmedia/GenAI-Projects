import { validateProfile, validateId } from '../utils/validation.js';
import { HttpError } from '../utils/errors.js';
export async function requireProfile(Profile, id) {
  const profile = await Profile.findById(validateId(id));
  if (!profile) throw new HttpError(404, 'Profile not found');
  return profile;
}
export function createProfileController({ Profile, Review, Practice }) {
  return {
    async create(req, res) { const profile = await Profile.create(validateProfile(req.body)); return res.status(201).json(profile); },
    async list(req, res) { return res.status(200).json(await Profile.find().sort({ createdAt: -1, _id: -1 })); },
    async reviews(req, res) { const profile = await requireProfile(Profile, req.params.id); return res.status(200).json(await Review.find({ profileId: profile._id }).sort({ createdAt: -1, _id: -1 })); },
    async practiceSets(req, res) { const profile = await requireProfile(Profile, req.params.id); return res.status(200).json(await Practice.find({ profileId: profile._id }).sort({ createdAt: -1, _id: -1 })); }
  };
}
