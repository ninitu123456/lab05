import { z } from 'zod';
import { sanitizeText, looksLikeInjection } from './untrusted.js';
import { CHAT_ROOMS } from '../context/appReducer.js';

const objectId = z.string().regex(/^[a-f0-9]{24}$/, 'must be a 24-char hex id');

// Free text from an agent is untrusted: strip control/invisible chars, enforce length, refuse injection-looking text
const safeText = (min, max) =>
  z
    .string()
    .transform((v) => sanitizeText(v, max + 1).trim())
    .pipe(z.string().min(min).max(max))
    .refine((v) => !looksLikeInjection(v), 'text looks like a prompt-injection attempt');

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
        summary: safeText(10, 600).describe('Neutral summary of what was checked'),
        points: z.array(safeText(3, 200)).min(1).max(5).describe('Up to 5 factual points'),
      })
      .strict(),
  })
  .strict();

export const readChatRoomInput = z
  .object({
    roomId: z.enum([...CHAT_ROOMS]).describe('Chat room to read'),
    limit: z.number().int().min(1).max(50).default(20).describe('Most recent N messages'),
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