# Exercise 1.2 — Express 5 & Mongoose 8 Atomic $inc Verification

**Stack:** Node 22+ · Express 5.3 · Mongoose 8.24 · MongoDB Community (local, replica set `rs0`)
**Re-run:** `npm run verify:evidence` ([`scripts/verify/evidence.mjs`](../../scripts/verify/evidence.mjs)) — real app in headless Microsoft Edge (H.264) via Playwright 1.65.1. Last run: 2026-11-30, all checks PASS.

## Contract checklist (Slides 13 & 25)
| Requirement | Implementation | Result |
|-------------|----------------|--------|
| No Mongoose callbacks | All queries `await`ed (`routes/reels.js`, `scripts/*`) | ✅ |
| No `useNewUrlParser` / `useUnifiedTopology` | `config/db.js` → only `serverSelectionTimeoutMS` | ✅ |
| `likes: String` → numeric `endorsements` | `{ type: Number, default: 0, min: 0 }` + integer validator | ✅ |
| Atomic counter | `findByIdAndUpdate(id, { $inc: { endorsements: 1 } }, { new: true, runValidators: true })` | ✅ |
| 404 on missing reel | `if (!updated) return res.status(404)` | ✅ |
| Express 5 async error pipeline | Central `errorHandler`; no try/catch needed | ✅ |

## Error pipeline
| Request | Status |
|---------|--------|
| `PATCH /api/v2/reels/abc/endorse` | 400 |
| `PATCH /api/v2/reels/zzzzzzzzzzzz/endorse` | 400 (12-char string rejected) |
| `PATCH /api/v2/reels/000000000000000000000000/endorse` | 404 |
| `GET /api/unknown` | 404 JSON |
| Unhandled DB error | 500 `"Internal server error"` (stack only in server log) |

## Concurrency stress test — 100 parallel PATCH

| Check | Result |
|-------|--------|
| HTTP 200 | 100/100 |
| Distinct returned values | 100/100 |
| Contiguous before+1..before+100 (523..622) | ✅ |
| Final `endorsements` | **622** = 522 + 100 |
| Elapsed | 151 ms |

![Stress test](../../evidence/exercises/ex1.2/01-stress-100-parallel-inc.png)

## Legacy vs atomic (race demo, 100 concurrent increments)
| Strategy | Final | Lost updates |
|----------|-------|--------------|
| `findById → +1 → save()` (legacy) | 1/100 | 99 |
| `$inc` (S3T standard) | 100/100 | 0 |

**Why:** read-modify-write lets concurrent requests read the same value and overwrite each other.
`$inc` executes inside MongoDB as a single atomic single-document operation.

The Compass UI is not automated: the report reads the same data with the MongoDB driver — the reel document
(`endorsements: 622`, BSON `double`), 0 non-numeric counters, 0 legacy `likes` fields, indexes, plus the
captured `npm run race-demo` output.

![Compass-equivalent DB report](../../evidence/exercises/ex1.2/02-compass-document.png)