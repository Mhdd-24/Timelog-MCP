import { TL } from '../config/timelog.config.js';
import { env } from '../env.js';
import type { ResolvedUser } from '../interfaces/connectionData.js';
import type { LogTimePayload, LogTimeRequest, LogTimeResponse, PostTimelogResult, TimeType } from '../interfaces/timelog.js';
import { requireFunctionsKey } from '../utils/pat.js';

function apiBase(instanceId: string): string { return `${env.TIMELOG_BASE_URL}/${TL.TIMELOG.API_SEGMENT}/${instanceId}`; }

function timelogsUrl(instanceId: string): string { return `${apiBase(instanceId)}/${TL.TIMELOG.PATHS.TIMELOGS}/`; }

function timeTypesUrl(instanceId: string): string { return `${apiBase(instanceId)}/${TL.TIMELOG.PATHS.TIMETYPE_PROJECT}`; }

export async function fetchTimeTypes(instanceId: string): Promise<TimeType[]> {
  requireFunctionsKey();
  let response: Response;
  try {
    response = await fetch(timeTypesUrl(instanceId), {
      headers: {
        [TL.HEADERS.ACCEPT]: TL.HEADERS.JSON,
        [TL.HEADERS.FUNCTIONS_KEY]: env.TIMELOG_FUNCTIONS_KEY,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Network error';
    throw new Error(`${TL.MESSAGES.NETWORK_TIMETYPE} ${message}`);
  }
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(
      `${TL.MESSAGES.TIMETYPE_FAILED} ${response.status} ${response.statusText}\n${body.slice(0, TL.LIMITS.ERROR_BODY_SLICE)}`,
    );
  }
  const data: unknown = await response.json();
  if (!Array.isArray(data)) {
    throw new Error(TL.MESSAGES.TIMETYPE_NOT_ARRAY);
  }
  return data as TimeType[];
}

export function matchTimeType(input: string, types: TimeType[]): string | null {
  const norm = (value: string) => value.trim().toLowerCase();
  const target = norm(input);
  const hit = types.find((type) => !type.disabled && norm(type.description) === target);
  return hit ? hit.description : null;
}

export function listEnabledTypeDescriptions(types: TimeType[]): string[] {
  return types.filter((type) => !type.disabled).map((type) => type.description.trim()).sort((a, b) => a.localeCompare(b));
}

export async function postTimelog(user: ResolvedUser, request: LogTimePayload): Promise<PostTimelogResult> {
  requireFunctionsKey();
  const url = timelogsUrl(user.instanceId);
  const payload: LogTimeRequest = {
    ...request,
    users: [{ userId: user.userId, userName: user.userName, userEmail: user.userEmail }],
    userMakingChange: user.userName,
  };
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      [TL.HEADERS.CONTENT_TYPE]: TL.HEADERS.JSON,
      [TL.HEADERS.ACCEPT]: TL.HEADERS.JSON,
      [TL.HEADERS.FUNCTIONS_KEY]: env.TIMELOG_FUNCTIONS_KEY,
      [TL.HEADERS.USER_MAKING_CHANGE]: user.userName,
    },
    body: JSON.stringify(payload),
  });
  const body = await response.text().catch(() => '');
  let data: LogTimeResponse | undefined;
  if (body) {
    try {
      data = JSON.parse(body) as LogTimeResponse;
    } catch {
      // Non-JSON error bodies are returned as text.
    }
  }
  return { status: response.status, body, url, data };
}

export function isSuccessStatus(status: number): boolean { return status >= TL.HTTP.SUCCESS_MIN && status <= TL.HTTP.SUCCESS_MAX; }