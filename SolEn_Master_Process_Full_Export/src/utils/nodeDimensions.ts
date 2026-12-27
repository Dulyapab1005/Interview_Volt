import { ProcessNode } from '../types';

/**
 * Counts visual horizontal characters by excluding zero-width Thai combining marks
 * (upper/lower vowels and tone marks: \u0E31, \u0E34-\u0E3A, \u0E47-\u0E4E).
 */
function getVisualCharCount(text: string): number {
  if (!text) return 0;
  return text.replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g, '').length;
}

/**
 * Calculates optimal dimensions for a ProcessNode based on its text content,
 * type, badges, buttons, and tools to prevent text overflow while keeping boxes compact.
 */
export function calculateAutoNodeDimensions(node: ProcessNode): { width: number; height: number } {
  // Respect user/node width (minimum 170px)
  let baseWidth = Math.max(node.width || 200, 170);

  // If handoff node, ensure enough width for cross-section action button
  if (node.type === 'handoff' && baseWidth < 220) {
    baseWidth = 220;
  }

  const visualTitleLength = getVisualCharCount(node.title || '');
  if (node.type === 'decision' && visualTitleLength > 55 && baseWidth < 230) {
    baseWidth = 230;
  }

  // Usable text width inside the card (accounting for p-2.5 padding + borders)
  const availableTextWidth = baseWidth - 24;
  // In Thai font at 11.5px bold, each visual character averages ~6.8px
  const charsPerLine = Math.max(20, Math.floor(availableTextWidth / 6.8));

  // Estimate line count for the title
  const titleLines = Math.max(1, Math.ceil(visualTitleLength / charsPerLine));
  const titleLineHeight = 16.5;
  const titleHeight = Math.ceil(titleLines * titleLineHeight);

  // Header row (Code pill, SLA badge, verification badge)
  const headerHeight = node.sla ? 22 : 20;
  const headerMargin = 4;

  // Type-specific extra height
  let extraContentHeight = 0;

  if (node.type === 'decision') {
    // Bottom decision choice bar ("✓ ใช่ / ตกลง" and "✕ ไม่ใช่ / Loss") with border-t
    extraContentHeight += 24;
  } else if (node.type === 'start') {
    // "จุดเริ่มต้น (Start)" label
    extraContentHeight += 15;
  } else if (node.type === 'end') {
    // "สิ้นสุดกระบวนการ / Loss" label
    extraContentHeight += 15;
  } else if (node.type === 'handoff') {
    // Cross-section navigation button
    if (node.crossSectionLink) {
      extraContentHeight += 32;
    }
  }

  // Standard process extra widgets
  if (node.type === 'process') {
    if (node.crossSectionLink) {
      extraContentHeight += 28;
    } else if (node.tools && node.tools.length > 0) {
      const totalVisualChars = node.tools.reduce((sum, t) => sum + getVisualCharCount(t) + 3, 0);
      const chipsPerLine = Math.max(22, Math.floor(availableTextWidth / 6.2));
      const rows = Math.max(1, Math.ceil(totalVisualChars / chipsPerLine));
      extraContentHeight += Math.min(rows * 19, 38) + 4;
    }
  }

  // Padding: top 10px + bottom 10px (20px) + border (4px) + internal flex gaps (6px)
  const paddingAndGaps = 28;

  const neededHeight = Math.ceil(
    headerHeight + headerMargin + titleHeight + extraContentHeight + paddingAndGaps
  );

  // Auto height is at least the predefined node.height, but grows if content needs more space
  const finalHeight = Math.max(node.height || 72, neededHeight);

  return {
    width: baseWidth,
    height: finalHeight,
  };
}

