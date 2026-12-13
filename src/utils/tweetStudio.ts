export type TweetTheme = 'light' | 'dim' | 'black';
export type TweetBadgeType = 'blue' | 'gold' | 'none';
export type TweetAvatarShape = 'circle' | 'square';
export type TweetSourceMode = 'journalist' | 'club' | 'custom';
export type TweetViralTier = 'quiet' | 'standard' | 'breaking' | 'mega';

export interface TweetMediaItem {
  id: string;
  url: string;
  name: string;
  width: number;
  height: number;
}

export interface TweetDraft {
  sourceMode: TweetSourceMode;
  presetId: 'ornstein' | 'romano' | null;
  selectedClub: string;
  displayName: string;
  handle: string;
  avatarMode: 'image' | 'club_crest';
  avatarUrl: string;
  avatarShape: TweetAvatarShape;
  badge: TweetBadgeType;
  body: string;
  media: TweetMediaItem[];
  timestampText: string;
  views: number;
  replies: number;
  reposts: number;
  likes: number;
  bookmarks: number;
  isLiked: boolean;
  isReposted: boolean;
  isBookmarked: boolean;
  theme: TweetTheme;
  cardPadding: boolean;
}

export interface JournalistPreset {
  id: 'ornstein' | 'romano';
  displayName: string;
  handle: string;
  role: string;
  avatarUrl: string;
  badge: TweetBadgeType;
  avatarShape: TweetAvatarShape;
  defaultTier: TweetViralTier;
  sampleBody: string;
}

export const JOURNALIST_PRESETS: JournalistPreset[] = [
  {
    id: 'ornstein',
    displayName: 'David Ornstein',
    handle: 'David_Ornstein',
    role: 'The Athletic',
    avatarUrl: '/assets/aistudio/image_4812c4d3.png',
    badge: 'blue',
    avatarShape: 'circle',
    defaultTier: 'breaking',
    sampleBody:
      '🚨 EXCLUSIVE: Agreement in principle reached on a blockbuster summer deal. Personal terms already finalised on a 5-year contract with medical booked for tomorrow morning. @TheAthleticFC',
  },
  {
    id: 'romano',
    displayName: 'Fabrizio Romano',
    handle: 'FabrizioRomano',
    role: 'Transfer Insider',
    avatarUrl: '/assets/aistudio/image_aad00f53.png',
    badge: 'blue',
    avatarShape: 'circle',
    defaultTier: 'mega',
    sampleBody:
      '🚨🔴 EXCLUSIVE: Verbal agreement reached and documents now being prepared — deal DONE!\n\nContract valid until June 2031, medical scheduled this week as key green light just arrived.\n\nHere we go! 💣✨',
  },
];

export interface TweetThemePalette {
  id: TweetTheme;
  label: string;
  bg: string;
  stageBg: string;
  text: string;
  muted: string;
  border: string;
  mediaBorder: string;
  accent: string;
  likeActive: string;
  repostActive: string;
  avatarBg: string;
}

export const TWEET_THEME_PALETTES: Record<TweetTheme, TweetThemePalette> = {
  light: {
    id: 'light',
    label: 'Light',
    bg: '#FFFFFF',
    stageBg: '#F0F3F5',
    text: '#0F1419',
    muted: '#536471',
    border: '#EFF3F4',
    mediaBorder: '#CFD9DE',
    accent: '#1D9BF0',
    likeActive: '#F91880',
    repostActive: '#00BA7C',
    avatarBg: '#E7E9EA',
  },
  dim: {
    id: 'dim',
    label: 'Dim',
    bg: '#15202B',
    stageBg: '#0E161E',
    text: '#F7F9F9',
    muted: '#8B98A5',
    border: '#38444D',
    mediaBorder: '#38444D',
    accent: '#1D9BF0',
    likeActive: '#F91880',
    repostActive: '#00BA7C',
    avatarBg: '#1E2D3B',
  },
  black: {
    id: 'black',
    label: 'Lights Out',
    bg: '#000000',
    stageBg: '#0D0E12',
    text: '#E7E9EA',
    muted: '#71767B',
    border: '#2F3336',
    mediaBorder: '#2F3336',
    accent: '#1D9BF0',
    likeActive: '#F91880',
    repostActive: '#00BA7C',
    avatarBg: '#16181C',
  },
};

const UPPER_TOKENS = new Set([
  'FC',
  'CF',
  'AC',
  'AS',
  'SC',
  'RB',
  'SV',
  'SS',
  'UD',
  'CD',
  'CA',
  'SD',
  'SL',
  'SK',
  'FK',
  'NK',
  'AFC',
  'PFC',
  'PSG',
  'PSV',
  'AZ',
  'F1',
  'F2',
  'GP',
  'GT',
  'FIA',
  'BMW',
  'AMG',
  'USA',
  'UK',
  'NYC',
  'LA',
  'DC',
  'AI',
  'II',
  'III',
  'IV',
]);

const LOWER_JOINERS = new Set(['of', 'de', 'del', 'la', 'le', 'du', 'and', 'et', 'di', 'da']);

/** Converts stored UPPERCASE club names into authentic X display names. */
export function formatClubDisplayName(rawClub: string): string {
  const clean = rawClub.trim().replace(/\s+/g, ' ');
  if (!clean) return 'Official Club';
  return clean
    .split(' ')
    .map((word, index) => {
      const upper = word.toUpperCase();
      if (UPPER_TOKENS.has(upper)) return upper;
      const lower = word.toLowerCase();
      if (index > 0 && LOWER_JOINERS.has(lower)) return lower;
      if (word.includes('-')) {
        return word
          .split('-')
          .map((part) =>
            UPPER_TOKENS.has(part.toUpperCase())
              ? part.toUpperCase()
              : part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()
          )
          .join('-');
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

/** Generates a clean, authentic X handle from a club name (max 15 chars, alphanumeric/underscore). */
export function generateClubHandle(rawClub: string): string {
  const display = formatClubDisplayName(rawClub);
  const compact = display.replace(/[^a-zA-Z0-9]/g, '');
  if (!compact) return 'OfficialClub';
  if (compact.length <= 15) return compact;
  // Try stripping common trailing words if too long
  const shorter = display
    .replace(/\b(Football Club|Racing Team|Motorsport|Racing|Scuderia)\b/gi, '')
    .replace(/[^a-zA-Z0-9]/g, '');
  if (shorter.length >= 4 && shorter.length <= 15) return shorter;
  return compact.slice(0, 15);
}

/** Formats X counters with authentic compact notation (e.g. 942, 4.8K, 124.6K, 3.2M). */
export function formatTweetCount(n: number): string {
  const val = Math.max(0, Math.round(n));
  if (val < 1000) return String(val);
  if (val < 10000) {
    const k = val / 1000;
    const str = k.toFixed(1);
    return `${str.endsWith('.0') ? str.slice(0, -2) : str}K`;
  }
  if (val < 1000000) {
    const k = val / 1000;
    if (val < 100000) {
      const str = k.toFixed(1);
      return `${str.endsWith('.0') ? str.slice(0, -2) : str}K`;
    }
    return `${Math.round(k)}K`;
  }
  const m = val / 1000000;
  const str = m >= 10 ? m.toFixed(1) : m.toFixed(1);
  return `${str.endsWith('.0') ? str.slice(0, -2) : str}M`;
}

/** Formats current date/time into exact X focal-view format: "3:42 PM · Dec 13, 2026". */
export function formatCurrentTweetTimestamp(date = new Date()): string {
  let hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const month = months[date.getMonth()];
  const day = date.getDate();
  const year = date.getFullYear();
  return `${hours}:${minutes} ${ampm} · ${month} ${day}, ${year}`;
}

function randBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/** Generates mathematically realistic, correlated X engagement stats for a given viral tier. */
export function generateRandomEngagement(tier: TweetViralTier = 'breaking'): {
  views: number;
  likes: number;
  reposts: number;
  replies: number;
  bookmarks: number;
} {
  let views = 0;
  if (tier === 'quiet') {
    views = Math.round(randBetween(4200, 38000));
  } else if (tier === 'standard') {
    views = Math.round(randBetween(85000, 460000));
  } else if (tier === 'breaking') {
    views = Math.round(randBetween(720000, 4200000));
  } else {
    views = Math.round(randBetween(5200000, 24000000));
  }

  const likeRate = randBetween(0.022, 0.048);
  const likes = Math.max(12, Math.round(views * likeRate));
  const reposts = Math.max(2, Math.round(likes * randBetween(0.11, 0.24)));
  const replies = Math.max(1, Math.round(likes * randBetween(0.025, 0.075)));
  const bookmarks = Math.max(1, Math.round(likes * randBetween(0.035, 0.11)));

  return { views, likes, reposts, replies, bookmarks };
}

export interface TweetTemplate {
  id: string;
  label: string;
  recommendedPreset?: 'ornstein' | 'romano';
  recommendedTier: TweetViralTier;
  buildBody: (clubDisplay: string, clubHandle: string) => string;
}

export const TWEET_TEMPLATES: TweetTemplate[] = [
  {
    id: 'here-we-go',
    label: 'Here We Go!',
    recommendedPreset: 'romano',
    recommendedTier: 'mega',
    buildBody: (clubDisplay, clubHandle) =>
      `🚨💣 BREAKING: ${clubDisplay} reach full verbal agreement on record deal — here we go!\n\nAll documents approved by club board, five-year contract sealed and medical booked in the next 24 hours.\n\nDone deal for @${clubHandle}. ✨`,
  },
  {
    id: 'ornstein-exclusive',
    label: 'Exclusive',
    recommendedPreset: 'ornstein',
    recommendedTier: 'breaking',
    buildBody: (clubDisplay, clubHandle) =>
      `🚨 EXCL: ${clubDisplay} have opened formal talks over a surprise late-window move. Fee structure still being negotiated but optimism growing on all sides ahead of the deadline. #${clubHandle} @TheAthleticFC`,
  },
  {
    id: 'official-statement',
    label: 'Official Statement',
    recommendedTier: 'breaking',
    buildBody: (clubDisplay, clubHandle) =>
      `Official Club Statement.\n\n${clubDisplay} can confirm that an agreement has been reached with immediate effect. Everyone at the club thanks our supporters for their unwavering backing.\n\nFull details below 👇 #${clubHandle}`,
  },
  {
    id: 'full-time',
    label: 'Full-Time / Result',
    recommendedTier: 'standard',
    buildBody: (clubDisplay, clubHandle) =>
      `FULL TIME. Huge three points on the road for ${clubDisplay}! 🔥\n\nClinical from start to finish and right back in the title race. Drop your Man of the Match below 👇 #${clubHandle}`,
  },
];

export interface TweetTextToken {
  text: string;
  highlight: boolean;
}

const TOKEN_REGEX =
  /((?:https?:\/\/|www\.)[^\s]+|(?:^|(?<=[\s(\["'“‘]))[@#$][A-Za-z0-9_]+|\b[a-z0-9-]+\.(?:com|co\.uk|org|net|io|tv|gg)(?:\/[^\s]*)?)/gi;

/** Splits a single line of tweet text into plain and X-blue highlighted segments (@mentions, #hashtags, $cashtags, URLs). */
export function tokenizeTweetLine(line: string): TweetTextToken[] {
  if (!line) return [];
  const tokens: TweetTextToken[] = [];
  let lastIndex = 0;
  TOKEN_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = TOKEN_REGEX.exec(line)) !== null) {
    const start = match.index;
    const raw = match[0];
    // Strip trailing sentence punctuation from highlighted tokens
    const trimmed = raw.replace(/[.,!?;:)'"”’]+$/, '');
    if (start > lastIndex) {
      tokens.push({ text: line.slice(lastIndex, start), highlight: false });
    }
    if (trimmed.length > 0) {
      tokens.push({ text: trimmed, highlight: true });
    }
    if (trimmed.length < raw.length) {
      tokens.push({ text: raw.slice(trimmed.length), highlight: false });
    }
    lastIndex = start + raw.length;
  }

  if (lastIndex < line.length) {
    tokens.push({ text: line.slice(lastIndex), highlight: false });
  }
  return tokens;
}
