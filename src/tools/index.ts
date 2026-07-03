import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { registerListTimeTypesTool } from './listTimeTypesTool.js';
import { registerLogTimeTool } from './logTimeTool.js';
import { registerWhoamiTool } from './whoamiTool.js';

export function registerTools(server: McpServer): void {
  registerWhoamiTool(server);
  registerListTimeTypesTool(server);
  registerLogTimeTool(server);
}