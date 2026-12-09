import { useMemo } from 'react';
import { useAppState, useAppDispatch } from '../context/useAppContext.js';
import { ActionTypes, PAGE_SIZES } from '../context/appReducer.js';
import { countByTag, distinctValues } from '../utils/evidence.js';

export default function FilterBar() {
  const { evidenceList, evidenceStatus, filterTag, filterPlayer, filterStage, pageSize } = useAppState();
  const dispatch = useAppDispatch();

  // All filter options are DERIVED from the data, never hard-coded
  const tagCounts = useMemo(() => countByTag(evidenceList), [evidenceList]);
  const players = useMemo(() => distinctValues(evidenceList, 'player'), [evidenceList]);
  const stages = useMemo(() => distinctValues(evidenceList, 'stage'), [evidenceList]);

  if (evidenceStatus !== 'success') return null;

  const options = [['', evidenceList.length], ...tagCounts];

  return (
    <div className="filter-bar">
      <div className="filter-bar__tags" role="group" aria-label="Filter evidence by tag">
        {options.map(([tag, count]) => (
          <button
            key={tag || 'all'}
            type="button"
            className="filter-bar__chip"
            aria-pressed={tag === filterTag}
            onClick={() => dispatch({ type: ActionTypes.SET_FILTER_TAG, payload: tag })}
          >
            {tag || 'all'} <span className="filter-bar__count">({count})</span>
          </button>
        ))}
      </div>

      <div className="filter-bar__selects">
        <label className="filter-bar__size">
          Player
          <select value={filterPlayer} onChange={(e) => dispatch({ type: ActionTypes.SET_FILTER_PLAYER, payload: e.target.value })}>
            <option value="">All</option>
            {players.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </label>
        <label className="filter-bar__size">
          Stage
          <select value={filterStage} onChange={(e) => dispatch({ type: ActionTypes.SET_FILTER_STAGE, payload: e.target.value })}>
            <option value="">All</option>
            {stages.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="filter-bar__size">
          Per page
          <select value={pageSize} onChange={(e) => dispatch({ type: ActionTypes.SET_PAGE_SIZE, payload: Number(e.target.value) })}>
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>{size}</option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}