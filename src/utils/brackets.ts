import type { DrawMatch, KnockoutFormat, KnockoutLegsMode } from '../types';

export interface BracketTargetRef {
  matchKey: string;
  slot: 0 | 1;
}

export interface BracketTeamSlot {
  defaultName: string;
  isFinal: boolean;
  /** Initial seed rank for entry slots (1 = highest seed); undefined for feeder slots */
  initialSeed?: number;
  /** Index of team name in flat knockoutData */
  nameIdx: number;
  /** Single-leg score index (when single or isFinal) */
  scoreIdx?: number;
  /** Two-leg score indices (when two-leg and !isFinal) */
  leg1Idx?: number;
  leg2Idx?: number;
  aggIdx?: number;
  /** Optional penalty shootout score index (appended after base slots for backwards compatibility) */
  penIdx: number;
}

export interface BracketMatchSpec {
  id: string;
  key: string;
  stage: number;
  isFinal?: boolean;
  winnerTo?: BracketTargetRef;
  loserTo?: BracketTargetRef;
  teams: [BracketTeamSlot, BracketTeamSlot];
}

export interface BracketHalfSpec {
  header?: string;
  align: 'space' | 'center';
  empty?: boolean;
  matches: BracketMatchSpec[];
}

export interface BracketColumnSpec {
  mode: 'full' | 'split';
  side?: 'left' | 'center' | 'right';
  halves: BracketHalfSpec[];
}

export interface BuiltBracketLayout {
  isConverging: boolean;
  columns: BracketColumnSpec[];
  totalCells: number;
}

interface RawMatch {
  key: string;
  stage: number;
  teamA: string;
  teamB: string;
  seedA?: number;
  seedB?: number;
  isFinal?: boolean;
  winnerTo?: BracketTargetRef;
  loserTo?: BracketTargetRef;
}

interface RawHalf {
  header?: string;
  align: 'space' | 'center';
  empty?: boolean;
  matches: RawMatch[];
}

interface RawColumn {
  mode: 'full' | 'split';
  side?: 'left' | 'center' | 'right';
  halves: RawHalf[];
}

const RAW_STRUCTURES: Record<KnockoutFormat, { isConverging: boolean; columns: RawColumn[] }> = {
  '10-man': {
    isConverging: false,
    columns: [
      {
        mode: 'split',
        halves: [
          {
            header: 'ROUND 1 (PLAY-IN)',
            align: 'space',
            matches: [
              {
                key: 'r1m1',
                stage: 0,
                teamA: 'SEED 3',
                teamB: 'UNSEEDED A',
                seedA: 3,
                seedB: 7,
                winnerTo: { matchKey: 'qf1', slot: 0 },
              },
              {
                key: 'r1m2',
                stage: 0,
                teamA: 'SEED 6',
                teamB: 'UNSEEDED D',
                seedA: 6,
                seedB: 10,
                winnerTo: { matchKey: 'qf1', slot: 1 },
              },
            ],
          },
          {
            align: 'space',
            matches: [
              {
                key: 'r1m3',
                stage: 0,
                teamA: 'SEED 4',
                teamB: 'UNSEEDED B',
                seedA: 4,
                seedB: 8,
                winnerTo: { matchKey: 'qf2', slot: 0 },
              },
              {
                key: 'r1m4',
                stage: 0,
                teamA: 'SEED 5',
                teamB: 'UNSEEDED C',
                seedA: 5,
                seedB: 9,
                winnerTo: { matchKey: 'qf2', slot: 1 },
              },
            ],
          },
        ],
      },
      {
        mode: 'split',
        halves: [
          {
            header: 'QUARTERFINALS',
            align: 'space',
            matches: [
              {
                key: 'qf1',
                stage: 1,
                teamA: 'R1 M1 WINNER',
                teamB: 'R1 M2 WINNER',
                winnerTo: { matchKey: 'sf1', slot: 1 },
              },
            ],
          },
          {
            align: 'space',
            matches: [
              {
                key: 'qf2',
                stage: 1,
                teamA: 'R1 M3 WINNER',
                teamB: 'R1 M4 WINNER',
                winnerTo: { matchKey: 'sf2', slot: 1 },
              },
            ],
          },
        ],
      },
      {
        mode: 'split',
        halves: [
          {
            header: 'SEMIFINALS',
            align: 'center',
            matches: [
              {
                key: 'sf1',
                stage: 2,
                teamA: 'SEED 1',
                teamB: 'QF 1 WINNER',
                seedA: 1,
                winnerTo: { matchKey: 'gf', slot: 0 },
              },
            ],
          },
          {
            align: 'center',
            matches: [
              {
                key: 'sf2',
                stage: 2,
                teamA: 'SEED 2',
                teamB: 'QF 2 WINNER',
                seedA: 2,
                winnerTo: { matchKey: 'gf', slot: 1 },
              },
            ],
          },
        ],
      },
      {
        mode: 'full',
        halves: [
          {
            header: 'GRAND FINAL',
            align: 'center',
            matches: [
              {
                key: 'gf',
                stage: 3,
                teamA: 'SF1 WINNER',
                teamB: 'SF2 WINNER',
                isFinal: true,
              },
            ],
          },
        ],
      },
    ],
  },
  '8-man-double-2lb': {
    isConverging: false,
    columns: [
      {
        mode: 'split',
        halves: [
          {
            header: 'UPPER R1',
            align: 'space',
            matches: [
              {
                key: 'ur1m1',
                stage: 0,
                teamA: 'SEED 4',
                teamB: 'SEED 5',
                seedA: 4,
                seedB: 5,
                winnerTo: { matchKey: 'us1', slot: 1 },
                loserTo: { matchKey: 'lr1m1', slot: 1 },
              },
              {
                key: 'ur1m2',
                stage: 0,
                teamA: 'SEED 3',
                teamB: 'SEED 6',
                seedA: 3,
                seedB: 6,
                winnerTo: { matchKey: 'us2', slot: 1 },
                loserTo: { matchKey: 'lr1m2', slot: 1 },
              },
            ],
          },
          {
            header: 'LOWER R1',
            align: 'space',
            matches: [
              {
                key: 'lr1m1',
                stage: 1,
                teamA: 'SEED 7',
                teamB: 'LOSER UR1 M1',
                seedA: 7,
                winnerTo: { matchKey: 'lr2m1', slot: 0 },
              },
              {
                key: 'lr1m2',
                stage: 1,
                teamA: 'SEED 8',
                teamB: 'LOSER UR1 M2',
                seedA: 8,
                winnerTo: { matchKey: 'lr2m2', slot: 0 },
              },
            ],
          },
        ],
      },
      {
        mode: 'split',
        halves: [
          {
            header: 'UPPER SEMIS',
            align: 'space',
            matches: [
              {
                key: 'us1',
                stage: 1,
                teamA: 'SEED 1',
                teamB: 'WINNER UR1 M1',
                seedA: 1,
                winnerTo: { matchKey: 'uf', slot: 0 },
                loserTo: { matchKey: 'lr2m2', slot: 1 },
              },
              {
                key: 'us2',
                stage: 1,
                teamA: 'SEED 2',
                teamB: 'WINNER UR1 M2',
                seedA: 2,
                winnerTo: { matchKey: 'uf', slot: 1 },
                loserTo: { matchKey: 'lr2m1', slot: 1 },
              },
            ],
          },
          {
            header: 'LOWER R2',
            align: 'space',
            matches: [
              {
                key: 'lr2m1',
                stage: 2,
                teamA: 'WINNER LR1 M1',
                teamB: 'LOSER US M2',
                winnerTo: { matchKey: 'ls', slot: 0 },
              },
              {
                key: 'lr2m2',
                stage: 2,
                teamA: 'WINNER LR1 M2',
                teamB: 'LOSER US M1',
                winnerTo: { matchKey: 'ls', slot: 1 },
              },
            ],
          },
        ],
      },
      {
        mode: 'split',
        halves: [
          {
            header: 'UPPER FINAL',
            align: 'center',
            matches: [
              {
                key: 'uf',
                stage: 2,
                teamA: 'WINNER US M1',
                teamB: 'WINNER US M2',
                winnerTo: { matchKey: 'gf', slot: 0 },
                loserTo: { matchKey: 'lf', slot: 1 },
              },
            ],
          },
          {
            header: 'LOWER SEMI',
            align: 'center',
            matches: [
              {
                key: 'ls',
                stage: 3,
                teamA: 'WINNER LR2 M1',
                teamB: 'WINNER LR2 M2',
                winnerTo: { matchKey: 'lf', slot: 0 },
              },
            ],
          },
        ],
      },
      {
        mode: 'split',
        halves: [
          { align: 'center', empty: true, matches: [] },
          {
            header: 'LOWER FINAL',
            align: 'center',
            matches: [
              {
                key: 'lf',
                stage: 4,
                teamA: 'WINNER LOWER SEMI',
                teamB: 'LOSER UPPER FINAL',
                winnerTo: { matchKey: 'gf', slot: 1 },
              },
            ],
          },
        ],
      },
      {
        mode: 'full',
        halves: [
          {
            header: 'GRAND FINALS',
            align: 'center',
            matches: [
              {
                key: 'gf',
                stage: 5,
                teamA: 'UPPER CHAMPION',
                teamB: 'LOWER CHAMPION',
                isFinal: true,
              },
            ],
          },
        ],
      },
    ],
  },
  '4-man-double': {
    isConverging: false,
    columns: [
      {
        mode: 'split',
        halves: [
          {
            header: 'UPPER SEMIFINALS',
            align: 'space',
            matches: [
              {
                key: 'ub1',
                stage: 0,
                teamA: 'SEED 1',
                teamB: 'SEED 4',
                seedA: 1,
                seedB: 4,
                winnerTo: { matchKey: 'uf', slot: 0 },
                loserTo: { matchKey: 'ls', slot: 0 },
              },
              {
                key: 'ub2',
                stage: 0,
                teamA: 'SEED 2',
                teamB: 'SEED 3',
                seedA: 2,
                seedB: 3,
                winnerTo: { matchKey: 'uf', slot: 1 },
                loserTo: { matchKey: 'ls', slot: 1 },
              },
            ],
          },
          {
            header: 'LOWER SEMIFINAL',
            align: 'center',
            matches: [
              {
                key: 'ls',
                stage: 1,
                teamA: 'LOSER UB 1',
                teamB: 'LOSER UB 2',
                winnerTo: { matchKey: 'lf', slot: 0 },
              },
            ],
          },
        ],
      },
      {
        mode: 'split',
        halves: [
          {
            header: 'UPPER FINAL',
            align: 'center',
            matches: [
              {
                key: 'uf',
                stage: 1,
                teamA: 'WINNER UB 1',
                teamB: 'WINNER UB 2',
                winnerTo: { matchKey: 'gf', slot: 0 },
                loserTo: { matchKey: 'lf', slot: 1 },
              },
            ],
          },
          {
            header: 'LOWER FINAL',
            align: 'center',
            matches: [
              {
                key: 'lf',
                stage: 2,
                teamA: 'WINNER LOWER SEMIS',
                teamB: 'LOSER UPPER FINAL',
                winnerTo: { matchKey: 'gf', slot: 1 },
              },
            ],
          },
        ],
      },
      {
        mode: 'full',
        halves: [
          {
            header: 'GRAND FINALS',
            align: 'center',
            matches: [
              {
                key: 'gf',
                stage: 3,
                teamA: 'UPPER CHAMPION',
                teamB: 'LOWER CHAMPION',
                isFinal: true,
              },
            ],
          },
        ],
      },
    ],
  },
  '8-man': {
    isConverging: true,
    columns: [
      {
        mode: 'full',
        side: 'left',
        halves: [
          {
            header: 'QUARTERFINALS',
            align: 'space',
            matches: [
              {
                key: 'qf1',
                stage: 0,
                teamA: 'SEED 1',
                teamB: 'SEED 8',
                seedA: 1,
                seedB: 8,
                winnerTo: { matchKey: 'sf1', slot: 0 },
              },
              {
                key: 'qf2',
                stage: 0,
                teamA: 'SEED 4',
                teamB: 'SEED 5',
                seedA: 4,
                seedB: 5,
                winnerTo: { matchKey: 'sf1', slot: 1 },
              },
            ],
          },
        ],
      },
      {
        mode: 'full',
        side: 'left',
        halves: [
          {
            header: 'SEMIFINALS',
            align: 'center',
            matches: [
              {
                key: 'sf1',
                stage: 1,
                teamA: 'QF1 WINNER',
                teamB: 'QF2 WINNER',
                winnerTo: { matchKey: 'gf', slot: 0 },
              },
            ],
          },
        ],
      },
      {
        mode: 'full',
        side: 'center',
        halves: [
          {
            header: 'GRAND FINALS',
            align: 'center',
            matches: [
              {
                key: 'gf',
                stage: 2,
                teamA: 'LEFT SF WINNER',
                teamB: 'RIGHT SF WINNER',
                isFinal: true,
              },
            ],
          },
        ],
      },
      {
        mode: 'full',
        side: 'right',
        halves: [
          {
            header: 'QUARTERFINALS',
            align: 'space',
            matches: [
              {
                key: 'qf3',
                stage: 0,
                teamA: 'SEED 2',
                teamB: 'SEED 7',
                seedA: 2,
                seedB: 7,
                winnerTo: { matchKey: 'sf2', slot: 0 },
              },
              {
                key: 'qf4',
                stage: 0,
                teamA: 'SEED 3',
                teamB: 'SEED 6',
                seedA: 3,
                seedB: 6,
                winnerTo: { matchKey: 'sf2', slot: 1 },
              },
            ],
          },
        ],
      },
      {
        mode: 'full',
        side: 'right',
        halves: [
          {
            header: 'SEMIFINALS',
            align: 'center',
            matches: [
              {
                key: 'sf2',
                stage: 1,
                teamA: 'QF3 WINNER',
                teamB: 'QF4 WINNER',
                winnerTo: { matchKey: 'gf', slot: 1 },
              },
            ],
          },
        ],
      },
    ],
  },
  '6-man': {
    isConverging: false,
    columns: [
      {
        mode: 'full',
        halves: [
          {
            header: 'ROUND 1',
            align: 'space',
            matches: [
              {
                key: 'r1m1',
                stage: 0,
                teamA: 'SEED 4',
                teamB: 'SEED 5',
                seedA: 4,
                seedB: 5,
                winnerTo: { matchKey: 'sf1', slot: 1 },
              },
              {
                key: 'r1m2',
                stage: 0,
                teamA: 'SEED 3',
                teamB: 'SEED 6',
                seedA: 3,
                seedB: 6,
                winnerTo: { matchKey: 'sf2', slot: 1 },
              },
            ],
          },
        ],
      },
      {
        mode: 'full',
        halves: [
          {
            header: 'SEMIFINALS',
            align: 'space',
            matches: [
              {
                key: 'sf1',
                stage: 1,
                teamA: 'SEED 1 (BYE)',
                teamB: 'R1 M1 WINNER',
                seedA: 1,
                winnerTo: { matchKey: 'gf', slot: 0 },
              },
              {
                key: 'sf2',
                stage: 1,
                teamA: 'SEED 2 (BYE)',
                teamB: 'R1 M2 WINNER',
                seedA: 2,
                winnerTo: { matchKey: 'gf', slot: 1 },
              },
            ],
          },
        ],
      },
      {
        mode: 'full',
        halves: [
          {
            header: 'GRAND FINALS',
            align: 'center',
            matches: [
              {
                key: 'gf',
                stage: 2,
                teamA: 'SF1 WINNER',
                teamB: 'SF2 WINNER',
                isFinal: true,
              },
            ],
          },
        ],
      },
    ],
  },
  '6-man-gauntlet': {
    isConverging: false,
    columns: [
      {
        mode: 'full',
        halves: [
          {
            header: 'ROUND 1',
            align: 'center',
            matches: [
              {
                key: 'r1',
                stage: 0,
                teamA: 'SEED 5',
                teamB: 'SEED 6',
                seedA: 5,
                seedB: 6,
                winnerTo: { matchKey: 'r2', slot: 1 },
              },
            ],
          },
        ],
      },
      {
        mode: 'full',
        halves: [
          {
            header: 'ROUND 2',
            align: 'center',
            matches: [
              {
                key: 'r2',
                stage: 1,
                teamA: 'SEED 4',
                teamB: 'R1 WINNER',
                seedA: 4,
                winnerTo: { matchKey: 'qf', slot: 1 },
              },
            ],
          },
        ],
      },
      {
        mode: 'full',
        halves: [
          {
            header: 'QUARTERFINAL',
            align: 'center',
            matches: [
              {
                key: 'qf',
                stage: 2,
                teamA: 'SEED 3',
                teamB: 'R2 WINNER',
                seedA: 3,
                winnerTo: { matchKey: 'sf', slot: 1 },
              },
            ],
          },
        ],
      },
      {
        mode: 'full',
        halves: [
          {
            header: 'SEMIFINAL',
            align: 'center',
            matches: [
              {
                key: 'sf',
                stage: 3,
                teamA: 'SEED 2',
                teamB: 'QF WINNER',
                seedA: 2,
                winnerTo: { matchKey: 'gf', slot: 1 },
              },
            ],
          },
        ],
      },
      {
        mode: 'full',
        halves: [
          {
            header: 'GRAND FINALS',
            align: 'center',
            matches: [
              {
                key: 'gf',
                stage: 4,
                teamA: 'SEED 1',
                teamB: 'SF WINNER',
                seedA: 1,
                isFinal: true,
              },
            ],
          },
        ],
      },
    ],
  },
  '5-man': {
    isConverging: false,
    columns: [
      {
        mode: 'full',
        halves: [
          {
            header: 'ROUND 1',
            align: 'center',
            matches: [
              {
                key: 'r1',
                stage: 0,
                teamA: 'SEED 4',
                teamB: 'SEED 5',
                seedA: 4,
                seedB: 5,
                winnerTo: { matchKey: 'sf1', slot: 1 },
              },
            ],
          },
        ],
      },
      {
        mode: 'full',
        halves: [
          {
            header: 'SEMIFINALS',
            align: 'space',
            matches: [
              {
                key: 'sf1',
                stage: 1,
                teamA: 'SEED 1 (BYE)',
                teamB: 'R1 WINNER',
                seedA: 1,
                winnerTo: { matchKey: 'gf', slot: 0 },
              },
              {
                key: 'sf2',
                stage: 1,
                teamA: 'SEED 2',
                teamB: 'SEED 3',
                seedA: 2,
                seedB: 3,
                winnerTo: { matchKey: 'gf', slot: 1 },
              },
            ],
          },
        ],
      },
      {
        mode: 'full',
        halves: [
          {
            header: 'GRAND FINALS',
            align: 'center',
            matches: [
              {
                key: 'gf',
                stage: 2,
                teamA: 'SF1 WINNER',
                teamB: 'SF2 WINNER',
                isFinal: true,
              },
            ],
          },
        ],
      },
    ],
  },
  '4-man': {
    isConverging: false,
    columns: [
      {
        mode: 'full',
        halves: [
          {
            header: 'SEMIFINALS',
            align: 'space',
            matches: [
              {
                key: 'sf1',
                stage: 0,
                teamA: 'SEED 1',
                teamB: 'SEED 4',
                seedA: 1,
                seedB: 4,
                winnerTo: { matchKey: 'gf', slot: 0 },
              },
              {
                key: 'sf2',
                stage: 0,
                teamA: 'SEED 2',
                teamB: 'SEED 3',
                seedA: 2,
                seedB: 3,
                winnerTo: { matchKey: 'gf', slot: 1 },
              },
            ],
          },
        ],
      },
      {
        mode: 'full',
        halves: [
          {
            header: 'GRAND FINALS',
            align: 'center',
            matches: [
              {
                key: 'gf',
                stage: 1,
                teamA: 'SF1 WINNER',
                teamB: 'SF2 WINNER',
                isFinal: true,
              },
            ],
          },
        ],
      },
    ],
  },
};

export function buildBracketLayout(
  format: KnockoutFormat,
  legsMode: KnockoutLegsMode
): BuiltBracketLayout {
  const raw = RAW_STRUCTURES[format] || RAW_STRUCTURES['10-man'];
  let cursor = 0;
  let matchCounter = 0;

  const allocTeam = (
    defaultName: string,
    isFinal: boolean,
    initialSeed?: number
  ): BracketTeamSlot => {
    const useTwoLeg = legsMode === 'two-leg' && !isFinal;
    if (useTwoLeg) {
      const slot: BracketTeamSlot = {
        defaultName,
        isFinal,
        initialSeed,
        nameIdx: cursor++,
        leg1Idx: cursor++,
        leg2Idx: cursor++,
        aggIdx: cursor++,
        penIdx: -1,
      };
      return slot;
    }
    return {
      defaultName,
      isFinal,
      initialSeed,
      nameIdx: cursor++,
      scoreIdx: cursor++,
      penIdx: -1,
    };
  };

  const columns: BracketColumnSpec[] = raw.columns.map((col) => ({
    mode: col.mode,
    side: col.side,
    halves: col.halves.map((half) => ({
      header: half.header,
      align: half.align,
      empty: half.empty,
      matches: half.matches.map((m) => ({
        id: `m-${matchCounter++}`,
        key: m.key,
        stage: m.stage,
        isFinal: m.isFinal,
        winnerTo: m.winnerTo,
        loserTo: m.loserTo,
        teams: [
          allocTeam(m.teamA, Boolean(m.isFinal), m.seedA),
          allocTeam(m.teamB, Boolean(m.isFinal), m.seedB),
        ],
      })),
    })),
  }));

  // Allocate penalty shootout indices AFTER base cells so existing saved knockoutData stays 100% aligned
  columns.forEach((col) => {
    col.halves.forEach((half) => {
      half.matches.forEach((match) => {
        match.teams.forEach((slot) => {
          slot.penIdx = cursor++;
        });
      });
    });
  });

  return {
    isConverging: raw.isConverging,
    columns,
    totalCells: cursor,
  };
}

export function createInitialBracketData(
  format: KnockoutFormat,
  legsMode: KnockoutLegsMode
): string[] {
  const layout = buildBracketLayout(format, legsMode);
  const arr = new Array<string>(layout.totalCells).fill('0');
  layout.columns.forEach((col) => {
    col.halves.forEach((half) => {
      half.matches.forEach((match) => {
        match.teams.forEach((slot) => {
          arr[slot.nameIdx] = slot.defaultName;
          if (slot.scoreIdx !== undefined) arr[slot.scoreIdx] = '0';
          if (slot.leg1Idx !== undefined) arr[slot.leg1Idx] = '0';
          if (slot.leg2Idx !== undefined) arr[slot.leg2Idx] = '0';
          if (slot.aggIdx !== undefined) arr[slot.aggIdx] = '0';
          arr[slot.penIdx] = '';
        });
      });
    });
  });
  return arr;
}

export function buildExported10ManDrawData(
  matches: DrawMatch[],
  bye1: string,
  bye2: string
): string[] {
  const layout = buildBracketLayout('10-man', 'two-leg');
  const data = createInitialBracketData('10-man', 'two-leg');
  const nameSlots: number[] = [];

  layout.columns.forEach((col) => {
    col.halves.forEach((half) => {
      half.matches.forEach((match) => {
        match.teams.forEach((slot) => {
          nameSlots.push(slot.nameIdx);
        });
      });
    });
  });

  const names = [
    matches[0]?.home || 'SEED 3',
    matches[0]?.away || 'UNSEEDED A',
    matches[1]?.home || 'SEED 6',
    matches[1]?.away || 'UNSEEDED D',
    matches[2]?.home || 'SEED 4',
    matches[2]?.away || 'UNSEEDED B',
    matches[3]?.home || 'SEED 5',
    matches[3]?.away || 'UNSEEDED C',
    'R1 M1 WINNER',
    'R1 M2 WINNER',
    'R1 M3 WINNER',
    'R1 M4 WINNER',
    bye1.trim().toUpperCase() || 'SEED 1',
    'QF 1 WINNER',
    bye2.trim().toUpperCase() || 'SEED 2',
    'QF 2 WINNER',
    'SF1 WINNER',
    'SF2 WINNER',
  ];

  names.forEach((name, idx) => {
    const cellIdx = nameSlots[idx];
    if (cellIdx !== undefined) {
      data[cellIdx] = name;
    }
  });

  return data;
}

export const KNOCKOUT_FORMAT_OPTIONS: { value: KnockoutFormat; label: string }[] = [
  { value: '10-man', label: '10 Teams (Leonida State Heist Format — 2 Byes to Semis)' },
  { value: '8-man', label: '8 Teams (Standard Converging)' },
  { value: '8-man-double-2lb', label: '8 Teams (6 Upper, 2 Lower Hybrid)' },
  { value: '6-man', label: '6 Teams (2 Byes Linear)' },
  { value: '6-man-gauntlet', label: '6 Teams (Gauntlet Step-Ladder)' },
  { value: '5-man', label: '5 Teams (1st Seed Bye Linear)' },
  { value: '4-man', label: '4 Teams (Direct Semis Linear)' },
  { value: '4-man-double', label: '4 Teams (Double Elimination Linear)' },
];
