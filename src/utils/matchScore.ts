/**
 * Shared 1v1 Match & Penalty Shootout Score Parsing & Formatting Utilities
 * Used across Cup Finals (Outer Rim Showdown, Copa del Cartel, Podracer Super Shield),
 * Season Summary, Club Dossier Chronology, Opening Crawl, Knockout Brackets, and PNG Exports.
 */

export interface ParsedScoreToken {
  goals: number | null;
  pen: number | null;
  goalsText: string;
  penText: string;
}

/**
 * Parses a single score string such as "2", "2 (5)", "2(5p)", or "2 p5".
 */
export function parseScoreToken(raw: string | undefined | null): ParsedScoreToken {
  const s = (raw ?? '').trim();
  if (!s) {
    return { goals: null, pen: null, goalsText: '', penText: '' };
  }

  // Match "2 (5)" or "2 (5p)" or "2(5)" or "2 p5" or "2 pen 5"
  const embeddedMatch = s.match(
    /^(\d+)\s*(?:\(\s*(\d+)\s*(?:p|pen)?\s*\)|(?:p|pen)\.?\s*(\d+))$/i
  );
  if (embeddedMatch) {
    const goalsText = embeddedMatch[1];
    const penText = embeddedMatch[2] ?? embeddedMatch[3] ?? '';
    return {
      goals: parseInt(goalsText, 10),
      pen: penText ? parseInt(penText, 10) : null,
      goalsText,
      penText,
    };
  }

  const numMatch = s.match(/^-?\d+/);
  if (numMatch) {
    return {
      goals: parseInt(numMatch[0], 10),
      pen: null,
      goalsText: numMatch[0],
      penText: '',
    };
  }

  return { goals: null, pen: null, goalsText: s, penText: '' };
}

export interface FormattedCupScore {
  leftGoals: string;
  rightGoals: string;
  leftPen: string;
  rightPen: string;
  hasPen: boolean;
  /** e.g. "2 - 2" */
  mainScore: string;
  /** e.g. "5-4 pen" or null */
  penBadge: string | null;
  /** e.g. "2-2 (5-4 pen)" or "2-1" */
  fullScore: string;
}

/**
 * Extracts & formats a 1v1 cup final row:
 * [season, winnerClub, winnerScore, runnerScore, runnerClub, winnerPen?, runnerPen?]
 * Also supports inline penalty syntax like "2 (5)" in winnerScore / runnerScore.
 */
export function getCupScoreParts(row: string[] | undefined, reverse = false): FormattedCupScore {
  const r = row || [];
  const rawLeft = parseScoreToken(r[2]);
  const rawRight = parseScoreToken(r[3]);

  const wGoals = rawLeft.goalsText || '0';
  const rGoals = rawRight.goalsText || '0';

  const explicitWPen = (r[5] ?? '').trim();
  const explicitRPen = (r[6] ?? '').trim();
  const wPen = explicitWPen || rawLeft.penText;
  const rPen = explicitRPen || rawRight.penText;

  const leftGoals = reverse ? rGoals : wGoals;
  const rightGoals = reverse ? wGoals : rGoals;
  const leftPen = reverse ? rPen : wPen;
  const rightPen = reverse ? wPen : rPen;

  const hasPen = Boolean(leftPen || rightPen);
  const penDisplayLeft = leftPen || '0';
  const penDisplayRight = rightPen || '0';

  const mainScore = `${leftGoals} - ${rightGoals}`;
  const penBadge = hasPen ? `${penDisplayLeft}-${penDisplayRight} PEN` : null;
  const fullScore = hasPen
    ? `${leftGoals}-${rightGoals} (${penDisplayLeft}-${penDisplayRight} pen)`
    : `${leftGoals}-${rightGoals}`;

  return {
    leftGoals,
    rightGoals,
    leftPen,
    rightPen,
    hasPen,
    mainScore,
    penBadge,
    fullScore,
  };
}

/**
 * Compares two knockout scores (single-leg or two-leg aggregate) with penalty shootout tiebreak.
 * Supports both dedicated penA/penB fields and inline "2 (5)" notation.
 * Returns 1 if Team A leads/wins, -1 if Team B leads/wins, 0 if completely tied.
 */
export function compareKnockoutScores(
  scoreA: string | undefined,
  scoreB: string | undefined,
  penA?: string | undefined,
  penB?: string | undefined
): number {
  const a = parseScoreToken(scoreA);
  const b = parseScoreToken(scoreB);
  const gA = a.goals ?? 0;
  const gB = b.goals ?? 0;

  if (gA !== gB) {
    return gA > gB ? 1 : -1;
  }

  const pAStr = (penA ?? '').trim() || a.penText;
  const pBStr = (penB ?? '').trim() || b.penText;
  if (!pAStr && !pBStr) return 0;

  const pA = parseInt(pAStr, 10);
  const pB = parseInt(pBStr, 10);
  if (Number.isNaN(pA) && Number.isNaN(pB)) return 0;
  const vA = Number.isNaN(pA) ? 0 : pA;
  const vB = Number.isNaN(pB) ? 0 : pB;
  if (vA === vB) return 0;
  return vA > vB ? 1 : -1;
}

/**
 * Formats a knockout score cell for PNG export (e.g. "2 (5p)" when penalties are present).
 */
export function formatBracketScoreDisplay(
  scoreStr: string | undefined,
  penStr?: string | undefined
): string {
  const parsed = parseScoreToken(scoreStr);
  const goals = parsed.goalsText || '0';
  const pen = (penStr ?? '').trim() || parsed.penText;
  return pen ? `${goals} (${pen}p)` : goals;
}
