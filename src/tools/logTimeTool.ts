import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

import { TL } from '../config/timelog.config.js';
import { env } from '../env.js';
import { getConnectionData } from '../services/connectionDataService.js';
import {
  fetchTimeTypes,
  isSuccessStatus,
  listEnabledTypeDescriptions,
  matchTimeType,
  postTimelog,
} from '../services/timelogApiService.js';
import { requirePat, todayLocalISO } from '../utils/pat.js';
import { toolError, toolText } from '../utils/toolResponse.js';

export function registerLogTimeTool(server: McpServer): void {
  const cfg = TL.TOOLS.LOG_TIME;
  server.tool(
    cfg.NAME,
    cfg.DESCRIPTION,
    {
      pat: z.string().optional().describe(cfg.PAT_DESCRIPTION),
      minutes: z.number().int().positive().describe(cfg.MINUTES_DESCRIPTION),
      timeTypeDescription: z.string().min(1).describe(cfg.TIME_TYPE_DESCRIPTION),
      comment: z.string().nullable().optional().describe(cfg.COMMENT_DESCRIPTION),
      workItemId: z.number().int().positive().describe(cfg.WORK_ITEM_DESCRIPTION),
      projectId: z.string().min(1).optional().describe(cfg.PROJECT_DESCRIPTION),
      date: z.string().regex(TL.DATE.PATTERN, TL.DATE.PATTERN_MESSAGE).optional().describe(cfg.DATE_DESCRIPTION),
    },
    async (args) => {
      try {
        const projectId = args.projectId?.trim() || env.PROJECT_ID.trim();
        if (!projectId) {
          throw new Error(TL.MESSAGES.PROJECT_ID_REQUIRED);
        }

        const user = await getConnectionData(requirePat(args.pat));
        const date = args.date ?? todayLocalISO();
        let timeTypeDescription = args.timeTypeDescription;
        let typeLookupNote = '';

        try {
          const types = await fetchTimeTypes(user.instanceId);
          const matched = matchTimeType(args.timeTypeDescription, types);
          if (!matched) {
            const options = listEnabledTypeDescriptions(types).join(', ');
            return toolText(
              `"${args.timeTypeDescription}" ${cfg.INVALID_TYPE_PREFIX}\n\n${cfg.VALID_TYPES_LABEL} ${options}`,
              true,
            );
          }
          timeTypeDescription = matched;
        } catch (typeError) {
          const detail = typeError instanceof Error ? typeError.message : 'unknown error';
          typeLookupNote = `\nNote: time-type validation skipped (${detail}). Submitted value as given.`;
        }

        const result = await postTimelog(user, {
          minutes: args.minutes,
          timeTypeDescription,
          comment: args.comment ?? null,
          date,
          workItemId: args.workItemId,
          projectId,
        });

        const ok = isSuccessStatus(result.status);
        const body =
          result.data
            ? JSON.stringify(result.data, null, 2)
            : result.body.slice(0, TL.LIMITS.RESPONSE_BODY_SLICE) || TL.LIMITS.EMPTY_BODY;

        return toolText(
          `${ok ? cfg.SUCCESS : cfg.FAILURE} as ${user.userName} (${timeTypeDescription})\n` +
            `POST ${result.url}\n` +
            `HTTP ${result.status}${typeLookupNote}\n\n` +
            body,
          !ok,
        );
      } catch (error) {
        return toolError(error, cfg.TOOL_FAILURE);
      }
    },
  );
}
