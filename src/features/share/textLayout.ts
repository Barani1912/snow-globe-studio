import { splitGraphemes } from '../../shared/schema';

export type TextDirection = 'ltr' | 'rtl';

const RTL_CHAR_REGEX =
  /[\u0591-\u07FF\u200F\u202B\u202E\uFB1D-\uFDFD\uFE70-\uFEFC]/;
const LTR_CHAR_REGEX = /[A-Za-z\u00C0-\u02B8\u0B80-\u0BFF]/;

/**
 * Mirrors HTML `dir="auto"` strong-character first-direction detection
 * for Canvas2D rendering of Arabic, Hebrew, Tamil, English, and Emoji.
 */
export function detectTextDirection(text: string): TextDirection {
  for (const ch of text) {
    if (RTL_CHAR_REGEX.test(ch)) return 'rtl';
    if (LTR_CHAR_REGEX.test(ch)) return 'ltr';
  }
  return 'ltr';
}

export interface TextMeasureLike {
  measureText(text: string): { width: number };
}

export interface WrappedTextResult {
  lines: string[];
  truncated: boolean;
  direction: TextDirection;
}

/**
 * Wraps arbitrary Unicode text into at most `maxLines` lines fitting `maxWidth`,
 * breaking by spaces first and then by grapheme clusters for unbroken long words,
 * appending an ellipsis if truncated.
 */
export function wrapUnicodeText(
  ctx: TextMeasureLike,
  text: string,
  maxWidth: number,
  maxLines = 3,
): WrappedTextResult {
  const normalized = text.normalize('NFC').trim();
  const direction = detectTextDirection(normalized);

  if (!normalized || maxWidth <= 10 || maxLines <= 0) {
    return { lines: [], truncated: false, direction };
  }

  const paragraphs = normalized.split(/\n+/);
  const rawLines: string[] = [];

  for (const paragraph of paragraphs) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;

    let currentLine = '';

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
        continue;
      }

      if (currentLine) {
        rawLines.push(currentLine);
      }

      // Check if the single word fits on its own line
      if (ctx.measureText(word).width <= maxWidth) {
        currentLine = word;
      } else {
        // Break word safely by grapheme clusters (never split Tamil vowel signs or ZWJ emoji)
        const graphemes = splitGraphemes(word);
        let chunk = '';
        for (const g of graphemes) {
          const nextChunk = chunk + g;
          if (ctx.measureText(nextChunk).width <= maxWidth || chunk.length === 0) {
            chunk = nextChunk;
          } else {
            rawLines.push(chunk);
            chunk = g;
          }
        }
        currentLine = chunk;
      }
    }

    if (currentLine) {
      rawLines.push(currentLine);
    }
  }

  if (rawLines.length <= maxLines) {
    return { lines: rawLines, truncated: false, direction };
  }

  const lines = rawLines.slice(0, maxLines);
  const lastIdx = maxLines - 1;
  let last = lines[lastIdx];
  const ellipsis = '…';
  const graphemes = splitGraphemes(last);

  while (
    graphemes.length > 0 &&
    ctx.measureText(graphemes.join('') + ellipsis).width > maxWidth
  ) {
    graphemes.pop();
  }
  last = graphemes.join('').trimEnd() + ellipsis;
  lines[lastIdx] = last;

  return { lines, truncated: true, direction };
}
