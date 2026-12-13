export type CategoryId =
  | 'league'
  | 'cups'
  | 'stats'
  | 'clubs';

export type LeagueId = 'premier' | 'championship';

export type LeagueTableMode = 'premier' | 'relegation' | 'championship';

export type TabId =
  | 'premier'
  | 'relegation'
  | 'championship'
  | 'fulltables'
  | 'ucl'
  | 'cup'
  | 'summary'
  | 'misc'
  | 'coefficient'
  | 'history'
  | 'cabinet'
  | 'alltime'
  | 'h2h'
  | 'dynasties'
  | 'predictions'
  | 'statmuse'
  | 'race'
  | 'clubs'
  | 'tweets';

export type StarWarsTheme = 'republic' | 'holonet' | 'empire';
export type LayoutMode = 'auto' | 'mobile' | 'desktop';

export type ClubEmblemId =
  | 'sunburst'
  | 'starbird'
  | 'cog'
  | 'mythosaur'
  | 'saber'
  | 'wing'
  | 'nova'
  | 'citadel'
  | 'trident'
  | 'crest';

export type GalacticSector =
  | 'Core Worlds'
  | 'Mid Rim'
  | 'Outer Rim'
  | 'Hutt Space'
  | 'Unknown Regions';

export interface ClubMeta {
  emblem: ClubEmblemId;
  primaryColor: string;
  secondaryColor: string;
  planet: string;
  sector: GalacticSector;
  /** Optional user-uploaded custom emblem image (compact data:image/* URL stored locally) */
  customImage?: string;
}

export type RaceMetric =
  | 'coefficient'
  | 'total_trophies'
  | 'ucl_wins'
  | 'premier_wins'
  | 'cup_wins'
  | 'promotions'
  | 'relegations'
  | 'runner_ups';

export interface FullTableRow {
  pos: number;
  club: string;
  mp: number;
  w: number;
  d: number;
  l: number;
  gd: string;
  pts: number;
}

export interface FullSeasonTable {
  league: LeagueId;
  seasonIndex: number;
  matchday?: string;
  rows: FullTableRow[];
  updatedAt: string;
}

export type CupCompetitionId = 'ucl' | 'cup';

export type CupStageCode = 'W' | 'F' | 'SF' | 'QF' | 'R16' | 'R32' | 'PRELIM' | 'GRP';

export type CupRoundCode = 'PRELIM' | 'R32' | 'R16' | 'QF' | 'SF' | 'F';

export type CupDecisionType = 'REG' | 'AET' | 'PENS' | 'BYE';

export interface CupGroupRow {
  pos: number;
  club: string;
  mp: number;
  gd: string;
  pts: number;
  qualified: boolean;
}

export interface CupGroupTable {
  name: string;
  rows: CupGroupRow[];
}

export interface CupBracketMatch {
  id: string;
  homeClub: string;
  awayClub: string;
  homeScore: string;
  awayScore: string;
  isBye: boolean;
  winnerSide: 'home' | 'away' | null;
  legSummary?: string;
  decidedBy?: CupDecisionType;
  penScore?: string;
}

export interface CupBracketRound {
  code: CupRoundCode;
  label: string;
  matches: CupBracketMatch[];
}

export interface CupSeasonArchive {
  competition: CupCompetitionId;
  seasonIndex: number;
  title?: string;
  groups?: CupGroupTable[];
  rounds: CupBracketRound[];
  updatedAt: string;
}

export interface AppState {
  activeCategory: CategoryId;
  activeTab: TabId;
  currentPage: number;
  summarySeason: number;
  /** Tier 1: Galactic Republic Prem Top 3 */
  premierData: string[][];
  /** Tier 1 -> Tier 2: Galactic Republic Prem Bottom 3 Relegated */
  relegationData: string[][];
  /** Tier 2: Galactic Republic Championship Top 3 (Promoted to Galactic Republic Prem) */
  championshipData: string[][];
  /** Leonida State Heist */
  uclData: string[][];
  /** Sprunk Cup */
  cupData: string[][];
  clubsData: string[];
  clubPlayers: Record<string, string[]>;
  /** Optional custom crest, colors, home neighborhood & district per club */
  clubMeta?: Record<string, ClubMeta>;
  /** Full variable-size standings tables across both tiers keyed by `${league}_${seasonIndex}` */
  fullTables?: Record<string, FullSeasonTable>;
  /** Full Cup brackets & group stage archives keyed by `${competition}_${seasonIndex}` */
  cupTournaments?: Record<string, CupSeasonArchive>;
}

export interface DisplayPrefs {
  theme: StarWarsTheme;
  holoOverlay: boolean;
  soundEnabled: boolean;
  parallaxFx: boolean;
  compactTables: boolean;
  layoutMode: LayoutMode;
}

export interface CoefficientEntry {
  name: string;
  ucl: number;
  premier: number;
  cup: number;
  champ: number;
  ucl2nd: number;
  prem2nd: number;
  cup2nd: number;
  majorTotal: number;
  coefficient: number;
}
