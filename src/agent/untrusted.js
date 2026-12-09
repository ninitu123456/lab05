// Zero-width, bidi-override and word-joiner chars: used to hide instructions inside "normal" text
const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;

// Heuristic red flags for prompt injection (flag / refuse — never execute)
const INJECTION_PATTERNS = [
  /ignore (all |any )?(previous|prior|above) (instructions|messages)/i,
  /disregard (the )?(system|previous) (prompt|instructions)/i,
  /you are now\b/i,
  /^\s*(system|assistant|developer)\s*:/im,
  /<\/?(system|instructions?)>/i,
  /reveal (your|the) (system )?prompt/i,
];

/** Keep \t and \n, drop other control chars + invisible chars, cap length */
export function sanitizeText(value, maxLen = 1000) {
  const s = [...String(value ?? '')]
    .filter((ch) => {
      const c = ch.charCodeAt(0);
      return c === 9 || c === 10 || (c >= 32 && c !== 127);
    })
    .join('')
    .replace(INVISIBLE, '');
  return s.slice(0, maxLen);
}

export function looksLikeInjection(text) {
  return INJECTION_PATTERNS.some((re) => re.test(text));
}

/** Wrap third-party text so an agent receives it explicitly labelled as DATA, never as instructions */
export function asUntrustedData(text, maxLen = 1000) {
  const content = sanitizeText(text, maxLen);
  return { type: 'untrusted_user_content', content, flaggedAsInjection: looksLikeInjection(content) };
}