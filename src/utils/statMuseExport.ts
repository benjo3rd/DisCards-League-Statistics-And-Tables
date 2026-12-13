import type { ClubMeta, StarWarsTheme } from '../types';
import {
  drawClubCrestCanvas,
  getClubMeta,
  preloadCustomEmblems,
} from './clubIdentity';
import { downloadBlob } from './gifExport';
import { STAR_WARS_PALETTES } from './imageExport';
import type { StatMuseAccentTone, StatMuseAnswer } from './statMuseEngine';

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    let tail = current;
    while (tail.length > 3 && ctx.measureText(tail).width > maxWidth) {
      tail = `${tail.slice(0, -2)}…`;
    }
    lines.push(tail);
  }
  return lines;
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 2 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function resolveToneColor(
  tone: StatMuseAccentTone | 'neutral' | undefined,
  palette: (typeof STAR_WARS_PALETTES)[StarWarsTheme]
): string {
  switch (tone) {
    case 'gold':
      return palette.gold;
    case 'promo':
      return palette.promo;
    case 'danger':
      return palette.danger;
    case 'primary':
      return palette.primary;
    default:
      return 'rgba(226, 232, 240, 0.45)';
  }
}

export async function exportStatMuseCardPng(
  answer: StatMuseAnswer,
  theme: StarWarsTheme,
  clubMeta?: Record<string, ClubMeta>
): Promise<void> {
  const palette = STAR_WARS_PALETTES[theme];

  // Preload custom club emblems for featured, secondary, and top-6 chart/table clubs
  const clubsToPreload = new Set<string>();
  if (answer.featuredClub) clubsToPreload.add(answer.featuredClub);
  if (answer.secondaryClub) clubsToPreload.add(answer.secondaryClub);
  if (answer.chart?.type === 'bars') {
    answer.chart.items.forEach((it) => {
      if (it.club) clubsToPreload.add(it.club);
    });
  }
  answer.rows.slice(0, 6).forEach((r) => {
    if (r.club) clubsToPreload.add(r.club);
  });

  if (clubsToPreload.size > 0) {
    await preloadCustomEmblems(clubMeta);
  }

  const W = 1200;
  const H = 675;
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = W * scale;
  canvas.height = H * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(scale, scale);

  // 1. Deep Carbon Broadcast Backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, palette.bgStops[0]);
  bgGrad.addColorStop(0.5, palette.bgStops[1]);
  bgGrad.addColorStop(1, palette.bgStops[3]);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle diagonal carbon weave
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
  ctx.lineWidth = 1;
  for (let x = -H; x < W + H; x += 22) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + H, H);
    ctx.stroke();
  }
  ctx.restore();

  const accentHex = resolveToneColor(answer.accentTone, palette);

  // Soft corner radial accent glow
  const glow = ctx.createRadialGradient(W * 0.16, H * 0.25, 10, W * 0.16, H * 0.25, 420);
  glow.addColorStop(0, `${accentHex}2a`);
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // 2. Top FIA Kerb Strip (4px)
  const segW = 28;
  for (let x = 0; x < W; x += segW) {
    ctx.fillStyle = Math.floor(x / segW) % 2 === 0 ? palette.primary : '#ffffff';
    ctx.fillRect(x, 0, segW, 5);
  }

  // Outer crisp hairline frame
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(18, 22, W - 36, H - 40);

  // 3. Top Header Metadata Row (Clean Unboxed Text with · Separator)
  ctx.fillStyle = accentHex;
  ctx.font = '700 13px "JetBrains Mono", "Space Mono", monospace';
  ctx.textBaseline = 'top';
  ctx.fillText('STATMUSE', 48, 42);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillText('·', 124, 42);

  ctx.fillStyle = palette.muted;
  ctx.font = '600 13px "JetBrains Mono", "Space Mono", monospace';
  ctx.fillText(answer.categoryLabel.toUpperCase(), 142, 42);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.fillText('FIA MOTORSPORT ARCHIVES', W - 48, 42);
  ctx.textAlign = 'left';

  // Header divider
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fillRect(48, 70, W - 96, 1);

  // 4. Left Column: Featured Crest + Banter Verdict + Giant Hero Stat
  const leftX = 48;
  const leftW = 545;

  // Query line
  ctx.fillStyle = 'rgba(226, 232, 240, 0.65)';
  ctx.font = '600 15px "Plus Jakarta Sans", "DM Sans", sans-serif';
  ctx.fillText(truncateText(ctx, `“${answer.query}”`, leftW), leftX, 90);

  // Featured Crest Lockup
  let cursorY = 128;
  if (answer.featuredClub) {
    const primaryMeta = getClubMeta(answer.featuredClub, clubMeta);
    // Livery bar
    ctx.fillStyle = primaryMeta.primaryColor || accentHex;
    ctx.fillRect(leftX, cursorY + 4, 5, 76);

    drawClubCrestCanvas(ctx, leftX + 54, cursorY + 42, 38, primaryMeta);

    if (answer.secondaryClub) {
      const secondaryMeta = getClubMeta(answer.secondaryClub, clubMeta);
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.font = '700 14px "JetBrains Mono", monospace';
      ctx.fillText('VS', leftX + 104, cursorY + 34);
      drawClubCrestCanvas(ctx, leftX + 168, cursorY + 42, 34, secondaryMeta);

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 22px "Barlow Condensed", "Oswald", sans-serif';
      ctx.fillText(
        truncateText(ctx, `${answer.featuredClub} vs ${answer.secondaryClub}`, leftW - 216),
        leftX + 214,
        cursorY + 28
      );
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 30px "Barlow Condensed", "Oswald", sans-serif';
      ctx.fillText(
        truncateText(ctx, answer.featuredClub, leftW - 110),
        leftX + 108,
        cursorY + 24
      );
      ctx.fillStyle = palette.muted;
      ctx.font = '600 13px "JetBrains Mono", monospace';
      ctx.fillText(
        truncateText(ctx, primaryMeta.planet.toUpperCase(), leftW - 110),
        leftX + 108,
        cursorY + 60
      );
    }
    cursorY += 102;
  } else {
    cursorY += 12;
  }

  // Oversized Hero Stat Number
  ctx.fillStyle = accentHex;
  ctx.font = '900 76px "Barlow Condensed", "Oswald", sans-serif';
  ctx.fillText(truncateText(ctx, answer.heroValue, leftW), leftX, cursorY);
  cursorY += 86;

  // Hero Label
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 19px "Plus Jakarta Sans", "DM Sans", sans-serif';
  const labelLines = wrapLines(ctx, answer.heroLabel, leftW, 2);
  labelLines.forEach((ln) => {
    ctx.fillText(ln, leftX, cursorY);
    cursorY += 26;
  });

  cursorY += 14;

  // Banter Verdict Headline
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.font = 'italic 700 23px "Plus Jakarta Sans", "DM Sans", sans-serif';
  const banterLines = wrapLines(ctx, answer.banterHeadline, leftW, 3);
  banterLines.forEach((ln) => {
    ctx.fillText(ln, leftX, cursorY);
    cursorY += 32;
  });

  // Proof line pinned cleanly near bottom left
  ctx.fillStyle = palette.muted;
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillText(truncateText(ctx, answer.proofLine, leftW), leftX, H - 86);

  // Vertical hairline divider between Left Verdict and Right Breakdown
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.fillRect(622, 92, 1, H - 154);

  // 5. Right Column: Chart + Top Breakdown Timing Tower
  const rightX = 650;
  const rightW = W - rightX - 48;
  let rightY = 92;

  if (answer.chart && answer.chart.type === 'bars' && answer.chart.items.length > 0) {
    ctx.fillStyle = palette.muted;
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.fillText((answer.chart.title || 'LEADERBOARD').toUpperCase(), rightX, rightY);
    rightY += 24;

    const items = answer.chart.items.slice(0, 6);
    const maxVal = Math.max(1, ...items.map((it) => Math.abs(it.value)));

    items.forEach((item, i) => {
      const rowH = 38;
      const barY = rightY + 18;
      const barMaxW = rightW - 96;
      const fillW = Math.max(8, (Math.abs(item.value) / maxVal) * barMaxW);

      // Label + Value
      ctx.fillStyle = i === 0 ? '#ffffff' : 'rgba(226, 232, 240, 0.85)';
      ctx.font = i === 0 ? '700 13px "JetBrains Mono", monospace' : '500 13px "JetBrains Mono", monospace';
      ctx.fillText(truncateText(ctx, `${i + 1}. ${item.label}`, rightW - 110), rightX, rightY);

      ctx.textAlign = 'right';
      ctx.fillStyle = i === 0 ? accentHex : '#ffffff';
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.fillText(item.displayValue, rightX + rightW, rightY);
      ctx.textAlign = 'left';

      // Track
      ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
      ctx.fillRect(rightX, barY, rightW, 9);

      // Fill
      ctx.fillStyle =
        i === 0
          ? accentHex
          : item.club
          ? getClubMeta(item.club, clubMeta).primaryColor
          : resolveToneColor(item.tone, palette);
      ctx.fillRect(rightX, barY, fillW, 9);

      rightY += rowH;
    });
    rightY += 16;
  } else if (answer.chart && answer.chart.type === 'split') {
    ctx.fillStyle = palette.muted;
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.fillText((answer.chart.title || 'HEAD-TO-HEAD SPLIT').toUpperCase(), rightX, rightY);
    rightY += 26;

    const total = Math.max(1, answer.chart.leftValue + answer.chart.rightValue);
    const leftPct = answer.chart.leftValue / total;
    const leftMeta = answer.chart.leftClub
      ? getClubMeta(answer.chart.leftClub, clubMeta)
      : null;
    const rightMeta = answer.chart.rightClub
      ? getClubMeta(answer.chart.rightClub, clubMeta)
      : null;

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillText(`${answer.chart.leftLabel} (${answer.chart.leftValue})`, rightX, rightY);
    ctx.textAlign = 'right';
    ctx.fillText(
      `(${answer.chart.rightValue}) ${answer.chart.rightLabel}`,
      rightX + rightW,
      rightY
    );
    ctx.textAlign = 'left';
    rightY += 24;

    const barH = 20;
    const leftBarW = Math.round(rightW * leftPct);
    ctx.fillStyle = leftMeta?.primaryColor || palette.primary;
    ctx.fillRect(rightX, rightY, leftBarW, barH);
    ctx.fillStyle = rightMeta?.primaryColor || 'rgba(255,255,255,0.35)';
    ctx.fillRect(rightX + leftBarW + 3, rightY, Math.max(0, rightW - leftBarW - 3), barH);
    rightY += 44;
  }

  // Compact Top Receipts Table (fills remaining right column cleanly)
  if (answer.rows.length > 0 && rightY < H - 140) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(rightX, rightY, rightW, 1);
    rightY += 14;

    ctx.fillStyle = palette.muted;
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.fillText('ARCHIVE RECEIPTS', rightX, rightY);
    rightY += 20;

    const cols = answer.columns;
    const firstKey = cols[0]?.key;
    const secondKey = cols[1]?.key;
    const lastKey = cols[cols.length - 1]?.key;
    const maxVisible = Math.max(2, Math.floor((H - 84 - rightY) / 30));

    answer.rows.slice(0, maxVisible).forEach((r, idx) => {
      if (idx % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
        ctx.fillRect(rightX, rightY - 4, rightW, 26);
      }

      const leftText =
        firstKey && secondKey && firstKey !== lastKey && secondKey !== lastKey
          ? `${r.cells[firstKey]}  ${r.cells[secondKey]}`
          : firstKey
          ? String(r.cells[firstKey])
          : '';
      const rightText = lastKey ? String(r.cells[lastKey]) : '';

      ctx.fillStyle = idx === 0 ? '#ffffff' : 'rgba(226, 232, 240, 0.85)';
      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.fillText(truncateText(ctx, leftText, rightW - 110), rightX + 8, rightY + 3);

      ctx.textAlign = 'right';
      ctx.fillStyle = idx === 0 ? accentHex : '#ffffff';
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.fillText(truncateText(ctx, rightText, 105), rightX + rightW - 8, rightY + 3);
      ctx.textAlign = 'left';

      rightY += 30;
    });
  }

  // 6. Quiet Bottom Footer
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fillRect(48, H - 56, W - 96, 1);

  ctx.fillStyle = 'rgba(226, 232, 240, 0.45)';
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillText('100% VERIFIED ARCHIVE TELEMETRY · STATMUSE RECEIPT', 48, H - 40);

  ctx.textAlign = 'right';
  ctx.fillText('FIA FORMULA ONE · FORMULA TWO · LE MANS', W - 48, H - 40);
  ctx.textAlign = 'left';

  const slug = answer.id
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);

  await new Promise<void>((resolve) => {
    canvas.toBlob((blob) => {
      if (blob) {
        downloadBlob(blob, `statmuse-${slug || 'receipt'}.png`);
      }
      resolve();
    }, 'image/png');
  });
}
