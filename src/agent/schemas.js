import { z } from 'zod';

const objectId = z.string().regex(/^[a-f0-9]{24}$/, 'must be a 24-char hex id');

// .strict(): unknown keys are REJECTED (agents cannot smuggle extra fields)
export const queryEvidenceTelemetryInput = z
  .object({ reelId: objectId.describe('Reel _id to inspect') })
  .strict();

export const compareBanTimelineInput = z
  .object({ reelId: objectId.describe('Reel _id whose player is compared against the ban timeline') })
  .strict();

export const draftCommunityAppealInput = z
  .object({
    reelId: objectId.describe('Reel _id the appeal refers to'),
    verifiedData: z
      .object({
        summary: z.string().trim().min(10).max(600).describe('Neutral summary of what was checked'),
        points: z.array(z.string().trim().min(3).max(200)).min(1).max(5).describe('Up to 5 factual points'),
      })
      .strict(),
  })
  .strict();

/** Zod → plain JSON Schema for WebMCP `inputSchema` (single source of truth for validation + docs) */
export function toInputSchema(schema) {
  const jsonSchema = z.toJSONSchema(schema);
  delete jsonSchema.$schema; // WebMCP inputSchema is a plain JSON Schema object
  return jsonSchema;
}

/** Validate agent input BEFORE any work; readable error for the agent on failure */
export function parseInput(schema, input) {
  const result = schema.safeParse(input ?? {});
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ');
    throw new Error(`Invalid input — ${issues}`);
  }
  return result.data;
}