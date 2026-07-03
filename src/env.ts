import dotenv from 'dotenv';

import { TL } from './config/timelog.config.js';

dotenv.config();

function readEnv(keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const value = process.env[key];
    if (value) { return value; }
  }
  return undefined;
}

export const env = {
  ADO_ORG: readEnv(TL.ENV.ADO_ORG_KEYS) ?? TL.ADO.DEFAULT_ORG,
  ADO_PAT: readEnv(TL.ENV.ADO_PAT_KEYS) ?? '',
  TIMELOG_BASE_URL: readEnv(TL.ENV.TIMELOG_BASE_URL_KEYS) ?? TL.TIMELOG.DEFAULT_BASE_URL,
  TIMELOG_FUNCTIONS_KEY: readEnv(TL.ENV.TIMELOG_FUNCTIONS_KEY_KEYS) ?? '',
  PROJECT_ID: readEnv(TL.ENV.PROJECT_ID_KEYS) ?? '',
};

export function validateEnv(): void {
  if (!env.TIMELOG_FUNCTIONS_KEY.trim()) { throw new Error(TL.MESSAGES.MISSING_FUNCTIONS_KEY); }
  if (!env.ADO_PAT.trim()) { console.error(TL.MESSAGES.MISSING_PAT_HINT); }
}