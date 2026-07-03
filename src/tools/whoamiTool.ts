import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { TL } from '../config/timelog.config.js';
import { getConnectionData } from '../services/connectionDataService.js';
import { requirePat } from '../utils/pat.js';

export function registerWhoamiTool(server: McpServer): void {
  const cfg = TL.TOOLS.WHOAMI;
  server.tool(
    cfg.NAME,
    cfg.DESCRIPTION,
    { pat: z.string().optional().describe(cfg.PAT_DESCRIPTION) },
    async ({ pat }) => {
      try {
        const user = await getConnectionData(requirePat(pat));
        return {
          content: [{
            type: 'text',
            text: `${cfg.RESOLVED_HEADER}\n` +
              `- ${cfg.LABELS.USER_ID}: ${user.userId}\n` +
              `- ${cfg.LABELS.USER_NAME}: ${user.userName}\n` +
              `- ${cfg.LABELS.USER_EMAIL}: ${user.userEmail || TL.LIMITS.MISSING_EMAIL}\n` +
              `- ${cfg.LABELS.INSTANCE_ID}: ${user.instanceId}`,
          }],
        };
      } catch (error) {
        return {
          isError: true,
          content: [{
            type: 'text',
            text: `${TL.MESSAGES.GENERIC_ERROR_PREFIX} ${error instanceof Error ? error.message : cfg.FAILURE}`,
          }],
        };
      }
    }
  );
}