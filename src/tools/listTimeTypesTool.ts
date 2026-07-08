import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

import { TL } from '../config/timelog.config.js';
import { getConnectionData } from '../services/connectionDataService.js';
import { fetchTimeTypes, listEnabledTypeDescriptions } from '../services/timelogApiService.js';
import { requirePat } from '../utils/pat.js';
import { toolError, toolText } from '../utils/toolResponse.js';

export function registerListTimeTypesTool(server: McpServer): void {
  const cfg = TL.TOOLS.LIST_TIME_TYPES;
  server.tool(
    cfg.NAME,
    cfg.DESCRIPTION,
    { pat: z.string().optional().describe(cfg.PAT_DESCRIPTION) },
    async ({ pat }) => {
      try {
        const user = await getConnectionData(requirePat(pat));
        const types = await fetchTimeTypes(user.instanceId);
        const enabled = listEnabledTypeDescriptions(types);
        return toolText(
          `${enabled.length} ${cfg.COUNT_PREFIX}\n` +
            enabled.map((description) => `${cfg.BULLET_PREFIX}${description}`).join('\n'),
        );
      } catch (error) {
        return toolError(error, cfg.FAILURE);
      }
    },
  );
}
