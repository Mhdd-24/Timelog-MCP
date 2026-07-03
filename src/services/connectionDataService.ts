import { TL } from '../config/timelog.config.js';
import { env } from '../env.js';
import type { ConnectionDataResponse, ResolvedUser } from '../interfaces/connectionData.js';
import { basicAuthHeader } from '../utils/pat.js';

function connectionDataUrl(org: string): string { return `${TL.ADO.BASE_URL}/${encodeURIComponent(org)}${TL.ADO.CONNECTION_DATA_PATH}`; }

export async function getConnectionData(pat: string, org: string = env.ADO_ORG): Promise<ResolvedUser> {
  let response: Response;
  try {
    response = await fetch(connectionDataUrl(org), {
      headers: {
        [TL.HEADERS.AUTHORIZATION]: basicAuthHeader(pat),
        [TL.HEADERS.ACCEPT]: TL.ADO.ACCEPT,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Network error';
    throw new Error(`${TL.MESSAGES.NETWORK_CONNECTION_DATA} ${message}`);
  }
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`${TL.MESSAGES.CONNECTION_DATA_FAILED} ${response.status} ${response.statusText}. ${TL.MESSAGES.CHECK_PAT_SCOPE} (${org}).\n${body.slice(0, TL.LIMITS.ERROR_BODY_SLICE)}`);
  }
  const data = (await response.json()) as ConnectionDataResponse;
  const user = data.authenticatedUser;
  if (!user?.id?.trim()) { throw new Error(TL.MESSAGES.CONNECTION_DATA_NO_USER); }
  if (!data.instanceId?.trim()) { throw new Error(TL.MESSAGES.CONNECTION_DATA_NO_INSTANCE); }
  const userName = user.customDisplayName?.trim() || user.providerDisplayName?.trim() || '';
  const userEmail = user.properties?.Account?.$value?.trim() ?? '';
  if (!userName) { throw new Error(TL.MESSAGES.CONNECTION_DATA_NO_NAME); }
  return {
    userId: user.id.trim(),
    userName,
    userEmail,
    instanceId: data.instanceId.trim(),
  };
}