// Strict ObjectId check: exactly 24 hex characters.
// We do NOT use mongoose.isValidObjectId(): it also accepts ANY 12-character string
// (like "abcdefghijkl"), which would sail past validation and behave surprisingly later.
export const isObjectIdString = (value) => typeof value === "string" && /^[a-f\d]{24}$/i.test(value);
