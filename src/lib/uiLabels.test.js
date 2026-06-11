import { describe, expect, it } from 'vitest';
import { WEIGHTED_OVERLAP_LABEL, weightActionLabel } from './uiLabels.js';

describe('UI labels', () => {
  it('does not show Equal weight when custom weights are active', () => {
    expect(weightActionLabel(false)).toBe('Reset weights');
  });

  it('uses Weighted overlap instead of Weighted Jaccard', () => {
    expect(WEIGHTED_OVERLAP_LABEL).toBe('Weighted overlap');
    expect(WEIGHTED_OVERLAP_LABEL).not.toContain('Weighted Jaccard');
  });
});
