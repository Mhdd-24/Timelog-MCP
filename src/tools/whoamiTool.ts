import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

import { TL } from '../config/timelog.config.js';
import { getConnectionData } from '../services/connectionDataService.js';
import { requirePat } from '../utils/pat.js';
import { toolError, toolText } from '../utils/toolResponse.js';

export function registerWhoamiTool(server: McpServer): void {
  const cfg = TL.TOOLS.WHOAMI;
  server.tool(
    cfg.NAME,
    cfg.DESCRIPTION,
    { pat: z.string().optional().describe(cfg.PAT_DESCRIPTION) },
    async ({ pat }) => {
      try {
        const user = await getConnectionData(requirePat(pat));
        return toolText(
          `${cfg.RESOLVED_HEADER}\n` +
            `- ${cfg.LABELS.USER_ID}: ${user.userId}\n` +
            `- ${cfg.LABELS.USER_NAME}: ${user.userName}\n` +
            `- ${cfg.LABELS.USER_EMAIL}: ${user.userEmail || TL.LIMITS.MISSING_EMAIL}\n` +
            `- ${cfg.LABELS.INSTANCE_ID}: ${user.instanceId}`,
        );
      } catch (error) {
        return toolError(error, cfg.FAILURE);
      }
    },
  );
}
