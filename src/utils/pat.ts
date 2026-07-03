import { TL } from '../config/timelog.config.js';
import { env } from '../env.js';

export function basicAuthHeader(pat: string): string { return `Basic ${Buffer.from(`:${pat}`).toString('base64')}`; }

export function requirePat(argPat?: string): string {
  const pat = argPat?.trim() || env.ADO_PAT.trim();
  if (!pat) { throw new Error(TL.MESSAGES.NO_PAT); }
  return pat;
}

export function requireFunctionsKey(): string {
  const key = env.TIMELOG_FUNCTIONS_KEY.trim();
  if (!key) { throw new Error(TL.MESSAGES.NO_FUNCTIONS_KEY); }
  return key;
}

export function todayLocalISO(): string { return new Date().toLocaleDateString(TL.DATE.LOCALE); }