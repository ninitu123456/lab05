import { useEvidenceLoader } from '../hooks/useEvidenceLoader.js';
import CaseTimeline from './CaseTimeline.jsx';
import FilterBar from './FilterBar.jsx';
import EvidenceGrid from './EvidenceGrid.jsx';
import Pagination from './Pagination.jsx';

/**
 * Composition root of the Evidence tab.
 * - Reads NO state → never re-renders on data/filter/page changes.
 * - Mount = fetch (AbortController), leave tab = abort.
 */
export default function EvidencePanel() {
  useEvidenceLoader();

  return (
    <>
      <CaseTimeline />
      <FilterBar />
      <EvidenceGrid />
      <Pagination />
    </>
  );
}