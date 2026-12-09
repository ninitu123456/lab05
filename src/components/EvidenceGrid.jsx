import { useMemo } from 'react';
import { useAppState } from '../context/useAppContext.js';
import { getPageWindow } from '../utils/paginate.js';
import { filterEvidence } from '../utils/evidence.js';
import EvidenceCard from './EvidenceCard.jsx';

export default function EvidenceGrid() {
  const { evidenceList, evidenceStatus, evidenceError, filterTag, filterPlayer, filterStage, currentPage, pageSize } =
    useAppState();

  // ===== Pure derived filtering + pagination: ZERO secondary useEffect =====
  const filtered = useMemo(
    () => filterEvidence(evidenceList, { tag: filterTag, player: filterPlayer, stage: filterStage }),
    [evidenceList, filterTag, filterPlayer, filterStage],
  );
  const { start, end } = getPageWindow(filtered.length, currentPage, pageSize);
  const paginated = useMemo(() => filtered.slice(start, end), [filtered, start, end]);

  if (evidenceStatus === 'idle' || evidenceStatus === 'loading') {
    return <p role="status" className="evidence-status">Loading evidence…</p>;
  }
  if (evidenceStatus === 'error') {
    return (
      <p role="alert" className="evidence-status evidence-status--error">
        Could not load evidence: {evidenceError}
      </p>
    );
  }
  if (filtered.length === 0) {
    return <p role="status" className="evidence-status">No evidence matches these filters.</p>;
  }

  return (
    <div className="evidence-container">
      <div className="evidence-grid">
        {paginated.map((item) => (
          <EvidenceCard key={item._id} item={item} />
        ))}
      </div>
    </div>
  );
}