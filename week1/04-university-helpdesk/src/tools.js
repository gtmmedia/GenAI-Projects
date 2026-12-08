// tools.js - wraps the plain lookup function as a LangChain TOOL the agent can call.
//
// What the MODEL sees:   name + description + schema   (metadata only; it never sees our code)
// What runs on OUR server: the callback below, when the agent runtime executes the model's request.
import { tool } from "langchain";
import { z } from "zod";
import { universityInformation } from "./universityData.js";
import { lookupUniversityInformation } from "./lookup.js";

// The LLM-facing tool name is a string the model uses to request a call.
// It is NOT the same thing as the JavaScript variable names in this file.
export const TOOL_NAME = "get_university_information";

/**
 * @param {{ data?: Array, log?: (line: string) => void }} [options]
 *   data: override the dataset (tests use this); log: where execution logs go.
 */
export function createUniversityTool({ data = universityInformation, log = console.log } = {}) {
  const topics = data.map((e) => e.topic).join(", ");

  return tool(
    // CALLBACK: runs on the server. Receives the ALREADY-VALIDATED arguments.
    async ({ topic }) => {
      const result = lookupUniversityInformation(topic, data);
      // This line is your proof that the tool REALLY executed, and with which topic.
      log(
        `[tool] ${TOOL_NAME} executed | requested topic="${topic}" | ` +
          (result.found ? `FOUND "${result.topic}"` : "NOT FOUND")
      );
      // Tools return strings, so we serialise the result object as JSON.
      return JSON.stringify(result);
    },
    {
      name: TOOL_NAME,
      // The description is how the model decides WHEN to use the tool. Be specific.
      description:
        "Looks up official university information for ONE topic and returns the stored policy text, " +
        `or a not-found result. Available topics: ${topics}. ` +
        "Call it once per topic. Use it for any question about university rules, deadlines, dates or hours.",
      // The schema validates the ARGUMENTS the model sends. It does NOT check that a policy exists.
      schema: z.object({
        topic: z
          .string()
          .trim()
          .min(1)
          .describe(`One topic keyword, preferably one of: ${topics}. Example: "library" for opening hours.`),
      }),
    }
  );
}
