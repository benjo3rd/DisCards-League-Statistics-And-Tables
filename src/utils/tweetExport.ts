import type { ClubMeta } from '../types';
import {
  drawClubCrestCanvas,
  getClubMeta,
  preloadCustomEmblems,
} from './clubIdentity';
import { downloadBlob } from './gifExport';
import {
  formatTweetCount,
  tokenizeTweetLine,
  TWEET_THEME_PALETTES,
  type TweetBadgeType,
  type TweetDraft,
  type TweetMediaItem,
  type TweetTextToken,
} from './tweetStudio';

const X_FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
): void {
  const sw = img.naturalWidth || img.width || 1;
  const sh = img.naturalHeight || img.height || 1;
  const targetRatio = dw / dh;
  const sourceRatio = sw / sh;

  let sx = 0;
  let sy = 0;
  let cropW = sw;
  let cropH = sh;

  if (sourceRatio > targetRatio) {
    cropW = sh * targetRatio;
    sx = (sw - cropW) / 2;
  } else {
    cropH = sw / targetRatio;
    sy = (sh - cropH) / 2;
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, cropW, cropH, dx, dy, dw, dh);
}

/** Draws authentic X scalloped verified badge (Blue or Gold) centered at (cx, cy). */
function drawVerifiedBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  badge: TweetBadgeType
): void {
  if (badge === 'none') return;

  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  const scale = size / 22;
  ctx.scale(scale, scale);

  // Authentic X 22x22 verified badge path
  const sealPath = new Path2D(
    'M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246.223-.607.27-1.264.14-1.897-.131-.634-.437-1.218-.882-1.687-.47-.445-1.053-.75-1.687-.882-.633-.13-1.29-.083-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.62 11 1.604c-.646.017-1.273.213-1.813.568s-.969.854-1.24 1.44c-.608-.223-1.267-.272-1.902-.14-.635.13-1.22.436-1.69.882-.445.47-.749 1.055-.878 1.688-.13.633-.08 1.29.144 1.896-.587.274-1.087.705-1.443 1.245-.356.54-.555 1.17-.574 1.817.02.647.218 1.276.574 1.817.356.54.856.972 1.443 1.245-.224.606-.274 1.263-.144 1.896.13.634.433 1.218.877 1.688.47.443 1.054.747 1.687.878.633.132 1.29.084 1.897-.136.274.586.705 1.084 1.246 1.439.54.354 1.17.551 1.816.569.647-.016 1.276-.213 1.817-.567s.972-.854 1.245-1.44c.604.239 1.266.296 1.903.164.636-.132 1.22-.447 1.68-.907.46-.46.776-1.044.908-1.681s.075-1.299-.165-1.903c.586-.274 1.084-.705 1.439-1.246.354-.54.551-1.17.569-1.816z'
  );

  if (badge === 'gold') {
    const grad = ctx.createLinearGradient(2, 2, 20, 20);
    grad.addColorStop(0, '#F5D042');
    grad.addColorStop(0.5, '#E2B719');
    grad.addColorStop(1, '#C78E0C');
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = '#1D9BF0';
  }
  ctx.fill(sealPath);

  // Crisp inner checkmark
  const checkPath = new Path2D('M9.662 14.85l-3.429-3.428 1.293-1.302 2.072 2.072 4.4-4.794 1.347 1.246z');
  ctx.fillStyle = '#FFFFFF';
  ctx.fill(checkPath);

  ctx.restore();
}

function drawSvgPathIcon(
  ctx: CanvasRenderingContext2D,
  pathD: string,
  x: number,
  y: number,
  size: number,
  color: string
): void {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 24;
  ctx.scale(s, s);
  ctx.fillStyle = color;
  ctx.fill(new Path2D(pathD));
  ctx.restore();
}

// Exact X 24x24 icon paths
const ICON_REPLY =
  'M1.751 10c0-4.42 3.584-8 8.005-8h4.366c4.49 0 8.129 3.64 8.129 8.13 0 2.96-1.607 5.68-4.196 7.11l-8.054 4.46v-3.69h-.067c-4.49.1-8.183-3.51-8.183-8.01zm8.005-6c-3.317 0-6.005 2.69-6.005 6 0 3.37 2.77 6.08 6.138 6.01l.351-.01h1.761v2.3l5.087-2.81c1.951-1.08 3.163-3.13 3.163-5.36 0-3.39-2.744-6.13-6.129-6.13H9.756z';
const ICON_REPOST =
  'M4.5 3.88l4.432 4.14-1.364 1.46L5.5 7.55V16c0 1.1.896 2 2 2H13v2H7.5c-2.209 0-4-1.79-4-4V7.55L1.432 9.48.068 8.02 4.5 3.88zM16.5 6H11V4h5.5c2.209 0 4 1.79 4 4v8.45l2.068-1.93 1.364 1.46-4.432 4.14-4.432-4.14 1.364-1.46 2.068 1.93V8c0-1.1-.896-2-2-2z';
const ICON_LIKE_OUTLINE =
  'M16.697 5.5c-1.222-.06-2.679.51-3.89 2.16l-.805 1.09-.806-1.09C9.984 6.01 8.526 5.44 7.304 5.5c-1.243.07-2.349.78-2.91 1.91-.552 1.12-.633 2.78.479 4.82 1.074 1.97 3.257 4.27 7.129 6.61 3.87-2.34 6.052-4.64 7.126-6.61 1.111-2.04 1.03-3.7.477-4.82-.561-1.13-1.666-1.84-2.908-1.91zm4.187 7.69c-1.351 2.48-4.001 5.12-8.379 7.67l-.503.3-.504-.3c-4.379-2.55-7.029-5.19-8.382-7.67-1.36-2.5-1.41-4.86-.514-6.67.887-1.79 2.647-2.91 4.601-3.01 1.651-.09 3.368.56 4.798 2.01 1.429-1.45 3.146-2.1 4.796-2.01 1.954.1 3.714 1.22 4.601 3.01.896 1.81.846 4.17-.514 6.67z';
const ICON_LIKE_FILLED =
  'M20.884 13.19c-1.351 2.48-4.001 5.12-8.379 7.67l-.503.3-.504-.3c-4.379-2.55-7.029-5.19-8.382-7.67-1.36-2.5-1.41-4.86-.514-6.67.887-1.79 2.647-2.91 4.601-3.01 1.651-.09 3.368.56 4.798 2.01 1.429-1.45 3.146-2.1 4.796-2.01 1.954.1 3.714 1.22 4.601 3.01.896 1.81.846 4.17-.514 6.67z';
const ICON_BOOKMARK_OUTLINE =
  'M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5zM6.5 4c-.276 0-.5.22-.5.5v14.56l6-4.29 6 4.29V4.5c0-.28-.224-.5-.5-.5h-11z';
const ICON_BOOKMARK_FILLED =
  'M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5z';
const ICON_SHARE =
  'M12 2.59l5.7 5.7-1.41 1.42L13 6.41V16h-2V6.41l-3.3 3.3-1.41-1.42L12 2.59zM21 15l-.02 3.51c0 1.38-1.12 2.49-2.5 2.49H5.5C4.11 21 3 19.88 3 18.5V15h2v3.5c0 .28.22.5.5.5h12.98c.28 0 .5-.22.5-.5L19 15h2z';
const ICON_MORE =
  'M3 12c0-1.1.9-2 2-2s2 .9 2 2-.9 2-2 2-2-.9-2-2zm9 2c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm7 0c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2z';

interface WrappedSegment {
  text: string;
  highlight: boolean;
}

/** Word-wraps a multi-paragraph tweet into styled lines that fit exactly inside maxWidth. */
function layoutRichTweetLines(
  ctx: CanvasRenderingContext2D,
  body: string,
  maxWidth: number
): WrappedSegment[][] {
  const paragraphs = body.split('\n');
  const allLines: WrappedSegment[][] = [];

  for (const para of paragraphs) {
    if (para.trim() === '') {
      allLines.push([]);
      continue;
    }

    const tokens: TweetTextToken[] = tokenizeTweetLine(para);
    // Split tokens into atomic words/spaces while preserving highlight flags
    const pieces: WrappedSegment[] = [];
    for (const tok of tokens) {
      const chunks = tok.text.split(/(\s+)/).filter((c) => c.length > 0);
      for (const ch of chunks) {
        pieces.push({ text: ch, highlight: tok.highlight });
      }
    }

    let currentLine: WrappedSegment[] = [];
    let currentW = 0;

    const pushCurrent = () => {
      // Trim trailing whitespace on wrapped line
      while (
        currentLine.length > 0 &&
        /^\s+$/.test(currentLine[currentLine.length - 1].text)
      ) {
        currentLine.pop();
      }
      allLines.push(currentLine);
      currentLine = [];
      currentW = 0;
    };

    for (const piece of pieces) {
      const isSpace = /^\s+$/.test(piece.text);
      if (isSpace && currentLine.length === 0) continue;

      const pieceW = ctx.measureText(piece.text).width;
      if (currentW + pieceW <= maxWidth) {
        currentLine.push(piece);
        currentW += pieceW;
        continue;
      }

      if (currentLine.length > 0) {
        pushCurrent();
        if (isSpace) continue;
      }

      // Single word wider than maxWidth — split by grapheme/char
      if (pieceW > maxWidth) {
        const chars = Array.from(piece.text);
        let buf = '';
        for (const ch of chars) {
          const testW = ctx.measureText(buf + ch).width;
          if (testW > maxWidth && buf.length > 0) {
            allLines.push([{ text: buf, highlight: piece.highlight }]);
            buf = ch;
          } else {
            buf += ch;
          }
        }
        if (buf) {
          currentLine = [{ text: buf, highlight: piece.highlight }];
          currentW = ctx.measureText(buf).width;
        }
      } else {
        currentLine = [piece];
        currentW = pieceW;
      }
    }

    if (currentLine.length > 0) {
      pushCurrent();
    }
  }

  return allLines;
}

function computeMediaBoxHeight(media: TweetMediaItem[], boxW: number): number {
  if (media.length === 0) return 0;
  if (media.length === 1) {
    const m = media[0];
    const ratio = m.width > 0 && m.height > 0 ? m.height / m.width : 9 / 16;
    return Math.round(Math.max(210, Math.min(540, boxW * ratio)));
  }
  return Math.round(boxW * (9 / 16));
}

/** Renders the TweetDraft onto a 2x Retina HTML5 Canvas and returns a PNG Blob. */
export async function renderTweetToPngBlob(
  draft: TweetDraft,
  clubMeta?: Record<string, ClubMeta>
): Promise<Blob | null> {
  const palette = TWEET_THEME_PALETTES[draft.theme];

  if (draft.avatarMode === 'club_crest' && draft.selectedClub) {
    await preloadCustomEmblems(clubMeta);
  }

  const [avatarImg, ...mediaImgs] = await Promise.all([
    draft.avatarMode === 'image' && draft.avatarUrl
      ? loadImage(draft.avatarUrl)
      : Promise.resolve(null),
    ...draft.media.slice(0, 4).map((m) => loadImage(m.url)),
  ]);

  const cardW = 598;
  const padX = 16;
  const padTop = 16;
  const padBottom = 8;
  const outerPad = draft.cardPadding ? 28 : 0;
  const contentW = cardW - padX * 2;

  // Measure body layout using scratch context
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) return null;
  mctx.font = `400 17px ${X_FONT_STACK}`;

  const bodyText = draft.body.trimEnd();
  const bodyLines = bodyText ? layoutRichTweetLines(mctx, bodyText, contentW) : [];
  const lineH = 24;
  const bodyHeight = bodyLines.length > 0 ? bodyLines.length * lineH : 0;

  const activeMedia = draft.media.slice(0, 4);
  const mediaH = computeMediaBoxHeight(activeMedia, contentW);

  // Vertical layout calculation
  const headerH = 40;
  const afterHeaderGap = bodyHeight > 0 ? 12 : 0;
  const beforeMediaGap = mediaH > 0 ? 12 : 0;
  const beforeTimestampGap = 14;
  const timestampH = 20;
  const timestampBottomPad = 14;
  const actionRowH = 44;

  const cardH =
    padTop +
    headerH +
    afterHeaderGap +
    bodyHeight +
    beforeMediaGap +
    mediaH +
    beforeTimestampGap +
    timestampH +
    timestampBottomPad +
    actionRowH +
    padBottom;

  const totalW = cardW + outerPad * 2;
  const totalH = cardH + outerPad * 2;
  const scale = 2.5; // Ultra-crisp 2.5x export

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(totalW * scale);
  canvas.height = Math.round(totalH * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.scale(scale, scale);

  // 1. Optional outer backdrop padding
  if (outerPad > 0) {
    ctx.fillStyle = palette.stageBg;
    ctx.fillRect(0, 0, totalW, totalH);

    ctx.save();
    traceRoundedRect(ctx, outerPad, outerPad, cardW, cardH, 16);
    ctx.fillStyle = palette.bg;
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  } else {
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, totalW, totalH);
  }

  const originX = outerPad;
  const originY = outerPad;
  const leftX = originX + padX;
  let y = originY + padTop;

  // 2. Author Header Row (Avatar + Name + Badge + @handle + ···)
  const avatarSize = 40;
  const avatarR = draft.avatarShape === 'square' ? 4 : avatarSize / 2;

  ctx.save();
  traceRoundedRect(ctx, leftX, y, avatarSize, avatarSize, avatarR);
  ctx.clip();
  ctx.fillStyle = palette.avatarBg;
  ctx.fillRect(leftX, y, avatarSize, avatarSize);

  if (draft.avatarMode === 'club_crest' && draft.selectedClub) {
    const meta = getClubMeta(draft.selectedClub, clubMeta);
    if (meta.customImage) {
      const customLogo = await loadImage(meta.customImage);
      if (customLogo) {
        drawImageCover(ctx, customLogo, leftX, y, avatarSize, avatarSize);
      } else {
        drawClubCrestCanvas(ctx, leftX + avatarSize / 2, y + avatarSize / 2, 18, meta);
      }
    } else {
      // Subtle club-tinted backing behind shield for clean contrast
      ctx.fillStyle = draft.theme === 'light' ? '#11131a' : '#161922';
      ctx.fillRect(leftX, y, avatarSize, avatarSize);
      drawClubCrestCanvas(ctx, leftX + avatarSize / 2, y + avatarSize / 2, 17, meta);
    }
  } else if (avatarImg) {
    drawImageCover(ctx, avatarImg, leftX, y, avatarSize, avatarSize);
  } else {
    // Clean typographic monogram fallback
    ctx.fillStyle = palette.accent;
    ctx.fillRect(leftX, y, avatarSize, avatarSize);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 16px ${X_FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const initial = (draft.displayName.trim()[0] || 'X').toUpperCase();
    ctx.fillText(initial, leftX + avatarSize / 2, y + avatarSize / 2 + 1);
    ctx.textAlign = 'left';
  }
  ctx.restore();

  // Subtle hairline around avatar
  ctx.save();
  traceRoundedRect(ctx, leftX, y, avatarSize, avatarSize, avatarR);
  ctx.strokeStyle =
    draft.theme === 'light' ? 'rgba(0, 0, 0, 0.08)' : 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  // Author Display Name + Verified Badge
  const nameX = leftX + avatarSize + 10;
  const maxNameW = contentW - avatarSize - 46;
  ctx.textBaseline = 'top';
  ctx.font = `700 15px ${X_FONT_STACK}`;
  ctx.fillStyle = palette.text;

  let displayName = draft.displayName.trim() || 'Account Name';
  while (displayName.length > 2 && ctx.measureText(displayName).width > maxNameW) {
    displayName = `${displayName.slice(0, -2)}…`;
  }
  ctx.fillText(displayName, nameX, y + 1);

  if (draft.badge !== 'none') {
    const nameW = ctx.measureText(displayName).width;
    drawVerifiedBadge(ctx, nameX + nameW + 11, y + 10, 18, draft.badge);
  }

  // @handle
  const cleanHandle = draft.handle.trim().replace(/^@+/, '') || 'handle';
  ctx.font = `400 15px ${X_FONT_STACK}`;
  ctx.fillStyle = palette.muted;
  ctx.fillText(`@${cleanHandle}`, nameX, y + 20);

  // Far-right ··· icon
  drawSvgPathIcon(ctx, ICON_MORE, originX + cardW - padX - 19, y + 3, 19, palette.muted);

  y += headerH;

  // 3. Tweet Body Text (17px / 24px leading, X Blue @mentions & #hashtags)
  if (bodyLines.length > 0) {
    y += afterHeaderGap;
    ctx.font = `400 17px ${X_FONT_STACK}`;
    ctx.textBaseline = 'top';

    for (const line of bodyLines) {
      let curX = leftX;
      for (const seg of line) {
        ctx.fillStyle = seg.highlight ? palette.accent : palette.text;
        ctx.fillText(seg.text, curX, y);
        curX += ctx.measureText(seg.text).width;
      }
      y += lineH;
    }
  }

  // 4. Optional Media Grid (1, 2, 3, or 4 uploaded photos with 16px outer radius & 2px gutters)
  if (activeMedia.length > 0 && mediaH > 0) {
    y += beforeMediaGap;
    const gap = 2;

    ctx.save();
    traceRoundedRect(ctx, leftX, y, contentW, mediaH, 16);
    ctx.clip();
    ctx.fillStyle = palette.bg;
    ctx.fillRect(leftX, y, contentW, mediaH);

    const drawSlot = (img: HTMLImageElement | null, sx: number, sy: number, sw: number, sh: number) => {
      if (img) {
        drawImageCover(ctx, img, sx, sy, sw, sh);
      } else {
        ctx.fillStyle = palette.avatarBg;
        ctx.fillRect(sx, sy, sw, sh);
      }
    };

    if (activeMedia.length === 1) {
      drawSlot(mediaImgs[0] ?? null, leftX, y, contentW, mediaH);
    } else if (activeMedia.length === 2) {
      const halfW = (contentW - gap) / 2;
      drawSlot(mediaImgs[0] ?? null, leftX, y, halfW, mediaH);
      drawSlot(mediaImgs[1] ?? null, leftX + halfW + gap, y, halfW, mediaH);
    } else if (activeMedia.length === 3) {
      const halfW = (contentW - gap) / 2;
      const halfH = (mediaH - gap) / 2;
      drawSlot(mediaImgs[0] ?? null, leftX, y, halfW, mediaH);
      drawSlot(mediaImgs[1] ?? null, leftX + halfW + gap, y, halfW, halfH);
      drawSlot(mediaImgs[2] ?? null, leftX + halfW + gap, y + halfH + gap, halfW, halfH);
    } else {
      const halfW = (contentW - gap) / 2;
      const halfH = (mediaH - gap) / 2;
      drawSlot(mediaImgs[0] ?? null, leftX, y, halfW, halfH);
      drawSlot(mediaImgs[1] ?? null, leftX + halfW + gap, y, halfW, halfH);
      drawSlot(mediaImgs[2] ?? null, leftX, y + halfH + gap, halfW, halfH);
      drawSlot(mediaImgs[3] ?? null, leftX + halfW + gap, y + halfH + gap, halfW, halfH);
    }

    ctx.restore();

    // Subtle 1px media frame border
    ctx.save();
    traceRoundedRect(ctx, leftX + 0.5, y + 0.5, contentW - 1, mediaH - 1, 16);
    ctx.strokeStyle = palette.mediaBorder;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    y += mediaH;
  }

  // 5. Timestamp · Views Row
  y += beforeTimestampGap;
  ctx.textBaseline = 'top';
  ctx.font = `400 15px ${X_FONT_STACK}`;
  ctx.fillStyle = palette.muted;

  const tsPrefix = `${draft.timestampText.trim() || '3:42 PM · Dec 13, 2026'}  ·  `;
  ctx.fillText(tsPrefix, leftX, y);
  const tsW = ctx.measureText(tsPrefix).width;

  const viewsNumStr = formatTweetCount(draft.views);
  ctx.font = `700 15px ${X_FONT_STACK}`;
  ctx.fillStyle = palette.text;
  ctx.fillText(viewsNumStr, leftX + tsW, y);
  const viewsW = ctx.measureText(viewsNumStr).width;

  ctx.font = `400 15px ${X_FONT_STACK}`;
  ctx.fillStyle = palette.muted;
  ctx.fillText(' Views', leftX + tsW + viewsW, y);

  y += timestampH + timestampBottomPad;

  // Top divider above action bar
  ctx.fillStyle = palette.border;
  ctx.fillRect(leftX, y, contentW, 1);

  // 6. Action Bar Row (Reply, Repost, Like, Bookmark, Share)
  const iconSize = 20;
  const iconY = y + (actionRowH - iconSize) / 2;
  const textY = y + (actionRowH - 14) / 2;

  const actions = [
    {
      path: ICON_REPLY,
      count: draft.replies,
      color: palette.muted,
    },
    {
      path: ICON_REPOST,
      count: draft.reposts,
      color: draft.isReposted ? palette.repostActive : palette.muted,
    },
    {
      path: draft.isLiked ? ICON_LIKE_FILLED : ICON_LIKE_OUTLINE,
      count: draft.likes,
      color: draft.isLiked ? palette.likeActive : palette.muted,
    },
    {
      path: draft.isBookmarked ? ICON_BOOKMARK_FILLED : ICON_BOOKMARK_OUTLINE,
      count: draft.bookmarks,
      color: draft.isBookmarked ? palette.accent : palette.muted,
    },
  ];

  // Distribute 4 counter actions + 1 right-aligned share icon cleanly across contentW
  const colPositions = [
    leftX + 2,
    leftX + Math.round(contentW * 0.24),
    leftX + Math.round(contentW * 0.49),
    leftX + Math.round(contentW * 0.74),
  ];

  ctx.font = `400 13px ${X_FONT_STACK}`;
  ctx.textBaseline = 'top';

  actions.forEach((act, idx) => {
    const ax = colPositions[idx];
    drawSvgPathIcon(ctx, act.path, ax, iconY, iconSize, act.color);
    if (act.count > 0) {
      ctx.fillStyle = act.color;
      ctx.fillText(formatTweetCount(act.count), ax + iconSize + 6, textY + 1);
    }
  });

  // Share icon anchored cleanly on far right
  drawSvgPathIcon(ctx, ICON_SHARE, leftX + contentW - iconSize - 2, iconY, iconSize, palette.muted);

  return await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

export async function downloadTweetPng(
  draft: TweetDraft,
  clubMeta?: Record<string, ClubMeta>
): Promise<boolean> {
  const blob = await renderTweetToPngBlob(draft, clubMeta);
  if (!blob) return false;
  const slug = (draft.handle || draft.displayName || 'tweet')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  downloadBlob(blob, `tweet-${slug || 'post'}.png`);
  return true;
}

export async function copyTweetPngToClipboard(
  draft: TweetDraft,
  clubMeta?: Record<string, ClubMeta>
): Promise<'copied' | 'fallback_download' | 'error'> {
  const blob = await renderTweetToPngBlob(draft, clubMeta);
  if (!blob) return 'error';

  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.write === 'function' &&
      typeof ClipboardItem !== 'undefined'
    ) {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return 'copied';
    }
  } catch {
    // Fall back to direct download if clipboard image write is blocked by browser permissions
  }

  const slug = (draft.handle || draft.displayName || 'tweet')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  downloadBlob(blob, `tweet-${slug || 'post'}.png`);
  return 'fallback_download';
}
