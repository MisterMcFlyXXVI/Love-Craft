/**
 * Dialogue speech pagination (Pass 22): caps each page so the fixed speech region never overflows or
 * pushes choice buttons. Splits on sentence ends, then on word boundaries for very long sentences.
 */
export const SPEECH_PAGE_MAX = 138;

function splitLong(piece: string, max: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const raw of piece.split(/\s+/)) {
    let word = raw;
    while (word.length > max) {
      if (cur) { out.push(cur.trim()); cur = ''; }
      out.push(word.slice(0, max));
      word = word.slice(max);
    }
    const next = cur ? `${cur} ${word}` : word;
    if (next.length > max) { if (cur) out.push(cur.trim()); cur = word; }
    else cur = next;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** Split one speech into pages of at most `max` characters. Always returns at least one page. */
export function paginateSpeech(text: string, max = SPEECH_PAGE_MAX): string[] {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  if (clean.length <= max) return [clean];
  const sentences = clean.match(/[^.!?…]+[.!?…]+["')\]]*|[^.!?…]+$/g) ?? [clean];
  const pages: string[] = [];
  let cur = '';
  const flush = (): void => { if (cur.trim()) { pages.push(cur.trim()); cur = ''; } };
  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;
    if (sentence.length > max) {
      flush();
      for (const chunk of splitLong(sentence, max)) pages.push(chunk);
      continue;
    }
    const next = cur ? `${cur} ${sentence}` : sentence;
    if (next.length > max) { flush(); cur = sentence; }
    else cur = next;
  }
  flush();
  return pages.length ? pages : [clean.slice(0, max)];
}
