const collator = new Intl.Collator("zh-u-co-pinyin");
const LETTERS = "abcdefghjklmnopqrstwxyz";
const BOUNDS = "吖丷嚓咑妸发旮哈丌咔垃呣拏喔妑七呥仨他屲夕丫帀";

const initialCache = new Map<string, string>();
const CJK_RE = /[\u4e00-\u9fff]/;

export function hasCJK(text: string): boolean {
  return CJK_RE.test(text);
}

function cjkInitial(ch: string): string {
  const cached = initialCache.get(ch);
  if (cached !== undefined) return cached;
  if (collator.compare(ch, BOUNDS[0]) < 0) {
    initialCache.set(ch, "");
    return "";
  }
  let lo = 0;
  let hi = BOUNDS.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (collator.compare(ch, BOUNDS[mid]) >= 0) lo = mid + 1;
    else hi = mid - 1;
  }
  const out = hi >= 0 ? LETTERS[hi] : "";
  initialCache.set(ch, out);
  return out;
}

/**
 * Offline Chinese Pinyin initials string for a filename or label (e.g. "和玉资本" -> "hyzb").
 * Returns "" when the input has no CJK Unified Ideographs.
 */
export function pinyinInitials(text: string): string {
  if (!hasCJK(text)) return "";
  let out = "";
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (code >= 0x4e00 && code <= 0x9fff) {
      out += cjkInitial(ch);
    } else if (
      (code >= 0x30 && code <= 0x39) ||
      (code >= 0x41 && code <= 0x5a) ||
      (code >= 0x61 && code <= 0x7a)
    ) {
      out += ch.toLowerCase();
    }
  }
  return out;
}
