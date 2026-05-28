// Map skill stdout to coarse + fine progress. Each skill defines anchor markers
// and a target step count; the parser walks the line stream and returns
// { progress, step, needsReview } where applicable.

const SKILL_DEFS = {
  'focus.rebase': {
    totalSteps: 12,
    stepRegex: /^##\s+Step\s+(\d+)\s+—\s+(.+)/i,
    needsReview: [/unresolved conflicts? remain/i, /could not resolve/i, /\bUNRESOLVED\b/i],
  },
  'focus.branch-autofix': {
    // 7 distinct phase markers
    totalSteps: 7,
    stepRegex: /^##\s+Phase\s+(\d+)([a-z]?)/i,
    phaseToIndex: { '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7 },
    needsReview: [/NEEDS HUMAN REVIEW/i, /no consensus/i, /Pipeline stopping/i, /human attention required/i],
  },
};

function createParser(skill, onEvent) {
  const def = SKILL_DEFS[skill];
  if (!def) {
    return line => onEvent({ type: 'log-line', line });
  }
  let buffer = '';
  return chunk => {
    buffer += chunk;
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      onEvent({ type: 'log-line', line });
      const match = line.match(def.stepRegex);
      if (match) {
        const stepNum = def.phaseToIndex
          ? def.phaseToIndex[match[1]] ?? Number(match[1])
          : Number(match[1]);
        const progress = Math.min(100, Math.round((stepNum / def.totalSteps) * 100));
        onEvent({ type: 'progress', progress, step: line.trim() });
      }
      for (const rx of def.needsReview) {
        if (rx.test(line)) {
          onEvent({ type: 'needs-review', reason: line.trim() });
          break;
        }
      }
    }
  };
}

module.exports = { createParser };
