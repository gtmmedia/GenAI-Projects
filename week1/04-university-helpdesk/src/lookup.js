// lookup.js - a NORMAL JavaScript function. No AI, no LangChain. Test it on its own first.
import { universityInformation } from "./universityData.js";

// Lowercase, trim, and collapse repeated spaces: "  LIBRARY   Hours " -> "library hours".
export function normalizeTopic(text) {
  return String(text).toLowerCase().trim().replace(/\s+/g, " ");
}

const MIN_PARTIAL_LENGTH = 3; // stops 1-2 letter inputs (like "a") matching everything

/**
 * Find the entry for a topic.
 *   1) exact match after normalising  ("Library" -> library)
 *   2) tolerant match: one contains the other ("library hours" -> library, "fee" -> fees)
 *
 * @returns {{ found: true, topic: string, information: string }
 *         | { found: false, requestedTopic: string, message: string, availableTopics: string[] }}
 */
export function lookupUniversityInformation(topic, data = universityInformation) {
  const wanted = normalizeTopic(topic);

  let entry = data.find((e) => e.topic === wanted);

  if (!entry && wanted.length >= MIN_PARTIAL_LENGTH) {
    entry = data.find((e) => wanted.includes(e.topic) || e.topic.includes(wanted));
  }

  if (entry) {
    return { found: true, topic: entry.topic, information: entry.information };
  }

  // NOT FOUND is a normal, expected result - not an exception. We return a clear message
  // (so the model can say "I don't have that") and the list of valid topics (so it can retry).
  return {
    found: false,
    requestedTopic: wanted,
    message: `No university information is stored for the topic "${wanted}".`,
    availableTopics: data.map((e) => e.topic),
  };
}
