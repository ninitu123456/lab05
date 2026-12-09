export const ALL = '';

/** Pure multi-filter: '' means "all" for each dimension */
export function filterEvidence(list, { tag = ALL, player = ALL, stage = ALL } = {}) {
  if (!tag && !player && !stage) return list;
  return list.filter(
    (e) => (!tag || e.tag === tag) && (!player || e.player === player) && (!stage || e.stage === stage),
  );
}

/** Kept for backward compatibility (Exercise 0.2 callers) */
export function filterByTag(list, tag) {
  return filterEvidence(list, { tag });
}

/** [[tag, count], ...] sorted A→Z — chips derived from data, never hard-coded */
export function countByTag(list) {
  const counts = new Map();
  for (const e of list) counts.set(e.tag, (counts.get(e.tag) ?? 0) + 1);
  return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b));
}

const STAGE_ORDER = ['Groups', 'Semifinals', 'Finals'];

/** Distinct option values for a select; stages keep tournament order */
export function distinctValues(list, key) {
  const values = [...new Set(list.map((e) => e[key]).filter(Boolean))];
  return key === 'stage'
    ? values.sort((a, b) => STAGE_ORDER.indexOf(a) - STAGE_ORDER.indexOf(b))
    : values.sort((a, b) => a.localeCompare(b));
}