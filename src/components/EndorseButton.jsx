import { memo, useState } from 'react';
import { useAppDispatch } from '../context/useAppContext.js';
import { ActionTypes } from '../context/appReducer.js';
import { endorseReel } from '../api/reels.js';

const compact = new Intl.NumberFormat('en', { notation: 'compact' });

/**
 * Sprint 2 — wired to PATCH /api/v2/reels/:id/endorse (atomic $inc).
 * - Rapid clicks allowed: each click = one request; server count is the source of truth.
 * - inFlight counter (not boolean) → stays "busy" until ALL parallel requests settle.
 */
function EndorseButton({ reelId, count }) {
  const dispatch = useAppDispatch();
  const [inFlight, setInFlight] = useState(0);
  const [error, setError] = useState(null);

  const handleClick = async () => {
    setError(null);
    setInFlight((n) => n + 1);
    try {
      const reel = await endorseReel(reelId);
      dispatch({ type: ActionTypes.REEL_ENDORSED, payload: reel });
    } catch (err) {
      setError(err.status === 404 ? 'This reel no longer exists.' : `Endorse failed: ${err.message}`);
    } finally {
      setInFlight((n) => n - 1);
    }
  };

  return (
    <div className="endorse">
      <button
        type="button"
        className="reel-card__btn endorse__btn"
        aria-label={`Endorse reel, ${count} endorsements`}
        aria-busy={inFlight > 0}
        onClick={handleClick}
      >
        <span aria-hidden="true">✊</span>
      </button>
      <span className="endorse__count" aria-hidden="true">{compact.format(count)}</span>
      {error && <p role="alert" className="endorse__error">{error}</p>}
    </div>
  );
}

export default memo(EndorseButton);