import { memo } from 'react';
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
function EvidencePanel() {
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

// memo (AF-003, AF-012): TabPanel re-renders on every state change (it reads activeTab); without memo the new
// <EvidencePanel /> element would re-render this panel on every page/filter change.
export default memo(EvidencePanel);
