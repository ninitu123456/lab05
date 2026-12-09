# Homework 2 — Agentic WebMCP Evidence & Chat Copilot

| Requirement | Implementation | Result |
|-------------|----------------|--------|
| `queryEvidenceTelemetry` read-only | `src/agent/telemetryTools.js`, `readOnlyHint: true` | ✅ |
| `compareBanTimeline` read-only | `src/agent/banTimelineTool.js` (sourced timeline + caveats) | ✅ |
| `draftCommunityAppeal` mutating | Zod strict schema → `requestUserInteraction` → stage only | ✅ |
| Zod / JSON Schema validation | `src/agent/schemas.js` → `z.toJSONSchema()`; unknown keys rejected | ✅ |
| Lifecycle & fallback guard | `useEffect` register, unregister on unmount; `'modelContext' in navigator` | ✅ |
| Injection defense | `src/agent/untrusted.js` (sanitize, flag, wrap as data); server `cleanText` setter | ✅ |
| Rate limit | 100 GET/min per client, 429 + `Retry-After` (`server/middleware/rateLimit.js`) | ✅ |
| Agent discovery | `public/llms.txt`, `public/robots.txt` | ✅ |

## Evidence
![queryEvidenceTelemetry](../../evidence/hw2-query-telemetry.png)
![compareBanTimeline](../../evidence/hw2-compare-ban-timeline.png)
![Consent dialog](../../evidence/hw2-draft-appeal-consent.png)
![Staged draft](../../evidence/hw2-draft-staged.png)
![Injection refused](../../evidence/hw2-injection-defense.png)