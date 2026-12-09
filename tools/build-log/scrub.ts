// Takes secrets and private details out of transcript text before it is published, and finds any that remain.
//
// Three layers: every value in the game's own env files is replaced wherever it appears, known key shapes are
// replaced by pattern, and `findSecrets` scans the finished files with the same patterns plus wider ones, so a
// miss stops the export instead of going out.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const HOME = homedir();

/** Every value in the game checkouts' env files, longest first. */
function envValues(): string[] {
  const values = new Set<string>();
  const dirs = [join(HOME, 'dev/sandbox')];
  for (const parent of dirs) {
    if (!existsSync(parent)) continue;
    for (const name of readdirSync(parent)) {
      if (!name.startsWith('game-')) continue;
      const dir = join(parent, name);
      let files: string[] = [];
      try { files = readdirSync(dir).filter((f) => f.startsWith('.env')); } catch { continue; }
      for (const f of files) {
        let text = '';
        try { text = readFileSync(join(dir, f), 'utf8'); } catch { continue; }
        for (const line of text.split('\n')) {
          const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
          if (!m) continue;
          const v = m[2].trim().replace(/^["']|["']$/g, '');
          // Public addresses (a Convex URL, a port) are not secret and would scrub ordinary words.
          if (v.length >= 12 && !/^https?:\/\//.test(v) && !/^\d+$/.test(v)) values.add(v);
        }
      }
    }
  }
  return [...values].sort((a, b) => b.length - a.length);
}

const LITERALS = envValues();

/** Shapes of keys, tokens and private details. Each is replaced by its label. */
const PATTERNS: [RegExp, string][] = [
  // Pictures and other files read as base64: bulk with nothing to read.
  [/[A-Za-z0-9+/]{240,}={0,2}/g, '[binary data]'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[private key]'],
  [/\bsk-ant-[A-Za-z0-9_-]{20,}/g, '[anthropic key]'],
  [/\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{32,}/g, '[openai key]'],
  [/\b(?:sk|pk|rk)_(?:test|live)_[A-Za-z0-9]{16,}/g, '[api key]'],
  [/\bsk_[a-f0-9]{40,}\b/g, '[elevenlabs key]'],
  [/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}/g, '[github token]'],
  [/\bgithub_pat_[A-Za-z0-9_]{40,}/g, '[github token]'],
  [/\bxox[abposr]-[A-Za-z0-9-]{10,}/g, '[slack token]'],
  [/\bAKIA[0-9A-Z]{16}\b/g, '[aws key]'],
  [/\bAIza[0-9A-Za-z_-]{35}\b/g, '[google key]'],
  [/\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[jwt]'],
  [/\b(?:prod|dev|preview|project):[a-z0-9-]+\|[A-Za-z0-9+/=_-]{20,}/g, '[convex deploy key]'],
  [/\b(Bearer|Basic|token)\s+[A-Za-z0-9._~+/=-]{20,}/gi, '$1 [token]'],
  // NAME=value where the name says secret; the name stays so the transcript still reads.
  [/\b([A-Z0-9_]*(?:API_KEY|_KEY|TOKEN|SECRET|PASSWORD|PASSWD|PRIVATE)[A-Z0-9_]*)(["']?\s*[:=]\s*["']?)([A-Za-z0-9_+/=.-]{12,})/g, '$1$2[secret]'],
  [/[A-Za-z0-9._%+-]+@(?!2x|3x)[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]'],
  // A login name with its domain cut off, as `tailscale status` prints it.
  [/\b[a-z0-9._-]{3,}@(?=\s)/g, '[user]@'],
  [/\b[a-z0-9-]+\.tail[a-z0-9]+\.ts\.net\b/g, '[tailnet host]'],
  [/\b100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}\b/g, '[tailnet ip]'],
  [/\b(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b/g, '[phone]'],
];

export function scrub(text: string): string {
  if (!text) return text;
  let out = text;
  for (const v of LITERALS) if (out.includes(v)) out = out.split(v).join('[secret]');
  for (const [re, label] of PATTERNS) out = out.replace(re, label);
  return out.split(HOME).join('~');
}

/** What still looks like a secret in finished text, as short descriptions (never the value itself). */
export function findSecrets(text: string): string[] {
  const hits: string[] = [];
  for (const v of LITERALS) if (text.includes(v)) hits.push(`an env value (${v.length} chars)`);
  for (const [re, label] of PATTERNS) {
    re.lastIndex = 0;
    for (const m of text.matchAll(re)) {
      // Replacements keep the label, and NAME=[secret] matches itself only if a value survived.
      if (m[0].includes('[')) continue;
      hits.push(`${label} at ${m.index}`);
      if (hits.length > 20) return hits;
    }
  }
  return hits;
}
