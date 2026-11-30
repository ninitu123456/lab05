import { memo } from 'react';
import { useEvidenceLoader } from '../hooks/useEvidenceLoader.js';
import FilterBar from './FilterBar.jsx';
import EvidenceGrid from './EvidenceGrid.jsx';
import Pagination from './Pagination.jsx';

/**
 * Composition root of the Evidence tab.
 * - Reads NO state → never re-renders on data/filter/page changes; only its leaf consumers do.
 * - Owns the loader lifecycle: mounting the tab fetches, leaving the tab aborts (AbortController).
 */
function EvidencePanel() {
  useEvidenceLoader();

  return (
    <>
      <FilterBar />
      <EvidenceGrid />
      <Pagination />
    </>
  );
}

// memo: TabPanel re-renders on every state change (it reads activeTab); without memo the new
// <EvidencePanel /> element would re-render this panel on every page/filter change.
export default memo(EvidencePanel);