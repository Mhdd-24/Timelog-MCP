# TimeLog MCP — Project Wiki

Complete guide for **@mhdd_24/timelog-mcp**: what it does, how it works, setup from scratch, daily usage, and maintainer workflow after npm publish.

---

## Table of contents

1. [What this project does](#1-what-this-project-does)
2. [High-level architecture](#2-high-level-architecture)
3. [How identity and URLs are resolved](#3-how-identity-and-urls-are-resolved)
4. [Complete setup for a new user](#4-complete-setup-for-a-new-user)
5. [What happens after installing the package](#5-what-happens-after-installing-the-package)
6. [Configuration reference](#6-configuration-reference)
7. [Using the MCP tools](#7-using-the-mcp-tools)
8. [Request flow (end to end)](#8-request-flow-end-to-end)
9. [Project folder structure](#9-project-folder-structure)
10. [Source code reference](#10-source-code-reference)
11. [Environment variables](#11-environment-variables)
12. [Authentication and security](#12-authentication-and-security)
13. [Local development](#13-local-development)
14. [Connecting MCP clients](#14-connecting-mcp-clients)
15. [Extending the project](#15-extending-the-project)
16. [Troubleshooting](#16-troubleshooting)
17. [Publishing and post-release](#17-publishing-and-post-release)

---

## 1. What this project does

**timelog-mcp** is a [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) server. It lets AI assistants (Cursor, Claude, Copilot, etc.) log time against **Azure DevOps work items** using natural language.

Example prompt:

> Log 2 hours of Development to work item 85352. Comment: Implemented Bookings tab.

The server exposes three tools:

| Tool | Role |
|------|------|
| `whoami` | Verify PAT and show resolved identity |
| `list_time_types` | List valid time categories from the TimeLog API |
| `log_time` | Submit a time entry |

**Important:** This MCP server does not write to Azure DevOps REST directly. It POSTs to the **TimeLog API** (Azure Function). That backend persists the entry and links it to the work item.

---

## 2. High-level architecture

```
┌──────────────────────────────────────────────────────────────────┐
│  MCP client (Cursor, Claude Desktop, VS Code, …)                 │
│  stdio JSON-RPC — tools/list, tools/call                         │
└────────────────────────────┬─────────────────────────────────────┘
                             │
                             ▼
┌──────────────────────────────────────────────────────────────────┐
│  src/index.ts                                                    │
│  McpServer + StdioServerTransport                                │
│  registerTools() → whoami | list_time_types | log_time           │
└────────────────────────────┬─────────────────────────────────────┘
                             │
          ┌──────────────────┼──────────────────┐
          ▼                  ▼                  ▼
┌─────────────────┐ ┌─────────────────┐ ┌─────────────────────────┐
│ connectionData  │ │ timetype/project│ │ POST …/timelogs/        │
│ Service (ADO)   │ │ (TimeLog API)   │ │ (TimeLog API)           │
│ PAT → user +    │ │ function key    │ │ function key + payload  │
│ instanceId      │ │ → valid types   │ │ → logsCreated UUID      │
└────────┬────────┘ └────────┬────────┘ └───────────┬─────────────┘
         │                   │                      │
         ▼                   ▼                      ▼
   dev.azure.com      boznet-timelogapi…      boznet-timelogapi…
   /connectionData     /timetype/project       /timelogs/
```

### Layer responsibilities

| Layer | Location | Purpose |
|-------|----------|---------|
| **Entry** | `src/index.ts` | Boot MCP server, validate env, register tools |
| **Config** | `src/config/timelog.config.ts` | All constants (`TL`) — URLs, messages, tool metadata |
| **Interfaces** | `src/interfaces/` | TypeScript contracts (no runtime logic) |
| **Tools** | `src/tools/` | MCP tool schemas + handlers (Zod + `server.tool`) |
| **Services** | `src/services/` | HTTP calls to ADO and TimeLog API |
| **Utils** | `src/utils/pat.ts` | PAT resolution, auth header, date helper |
| **Env** | `src/env.ts` | Read `process.env` with aliases and defaults |

---

## 3. How identity and URLs are resolved

### User identity — always from Azure DevOps

You do **not** configure `USER_ID`, `USER_NAME`, or `USER_EMAIL`.

On every tool call that needs identity:

1. Read PAT from `AZURE_DEVOPS_PAT` (or tool argument `pat`).
2. `GET https://dev.azure.com/{org}/_apis/connectionData` with Basic auth.
3. Parse response:

| Field | Source |
|-------|--------|
| `userId` | `authenticatedUser.id` |
| `userName` | `customDisplayName` or `providerDisplayName` |
| `userEmail` | `authenticatedUser.properties.Account.$value` |
| `instanceId` | `instanceId` (org-level GUID) |

These values are injected into every `log_time` payload.

### TimeLog API URL — derived from `instanceId`

The TimeLog API base URL is **not** a single hardcoded function path in config.

```
{TIMELOG_BASE_URL}/api/{instanceId}/timelogs/
{TIMELOG_BASE_URL}/api/{instanceId}/timetype/project
```

Example:

```
https://boznet-timelogapi.azurewebsites.net/api/df9cf9b6-39d6-40a5-9260-26cb67757d14/timelogs/
```

`instanceId` comes from `connectionData`, so it stays correct per org without manual URL updates.

### Time types — from TimeLog API, not hardcoded

`list_time_types` and `log_time` call:

```
GET /api/{instanceId}/timetype/project
Header: X-Functions-Key: {TIMELOG_FUNCTIONS_KEY}
```

Returns an array of `{ timeTypeId, description, disabled }`.  
`log_time` matches your input case-insensitively and submits the **canonical** `description` string from the API.

---

## 4. Complete setup for a new user

Follow these steps in order.

### Step 1 — Install Node.js

Install **Node.js 18 or later** from [nodejs.org](https://nodejs.org/).

Verify:

```bash
node --version   # v18.x or higher
```

### Step 2 — Obtain an Azure DevOps PAT

1. Open Azure DevOps → **User settings** → **Personal access tokens**.
2. Create a token with at least **Work Items (Read)** scope for your organization.
3. Copy the token — you will not see it again.

Store it securely. Never commit it to git.

### Step 3 — Obtain the TimeLog function key

Ask your team for the **Azure Functions host key** for the TimeLog API.

This becomes `TIMELOG_FUNCTIONS_KEY`. It is sent on every TimeLog request as:

```
X-Functions-Key: <key>
```

### Step 4 — Find your project GUID (optional but recommended)

In Azure DevOps:

1. Open **Project settings**.
2. Copy the **Project ID** (GUID).

Or from a work item URL / API. Example format:

```
38d669be-e401-4d21-bd0f-f096c32371b7
```

Set this as `PROJECT_ID` so you do not pass `projectId` on every log call.

### Step 5 — Install the package

**Published package (end users):**

```bash
npm install -g @mhdd_24/timelog-mcp
```

Or use without global install:

```bash
npx @mhdd_24/timelog-mcp
```

**From source (developers):**

```bash
cd timelog-mcp
npm install
npm run build
```

### Step 6 — Configure your MCP client

See [§14 Connecting MCP clients](#14-connecting-mcp-clients).

Minimum `env` block:

```json
{
  "AZURE_DEVOPS_ORG": "YourOrg",
  "AZURE_DEVOPS_PAT": "<pat>",
  "TIMELOG_FUNCTIONS_KEY": "<function-key>",
  "PROJECT_ID": "<project-guid>"
}
```

### Step 7 — Restart the MCP server

- **Cursor:** Settings → MCP → restart / toggle off-on, or restart Cursor.
- **Claude Desktop:** Quit and reopen Claude after editing config.

Check stderr for: `TimeLog MCP Server Started`

### Step 8 — Verify with `whoami`

In chat:

> Use timelog **whoami**.

Expected output:

```
Resolved user from connectionData:
- userId: ...
- userName: ...
- userEmail: ...
- instanceId: ...
```

If this fails, fix PAT and org before logging time.

### Step 9 — List time types

> Use timelog **list_time_types**.

Confirm types like `Development`, `Sprint Planning Calls`, etc. appear.

### Step 10 — Log your first entry

> Log 60 minutes of Development to work item 12345, comment: Test entry.

Confirm HTTP 201 and a `logsCreated` UUID in the response.

---

## 5. What happens after installing the package

### npm install / npx

| Step | What happens |
|------|----------------|
| Download | Package `@mhdd_24/timelog-mcp` fetched from npm registry |
| Contents | `dist/` (compiled JS), `README.md`, `package.json` |
| Bin | `timelog-mcp` → `dist/index.js` (shebang `#!/usr/bin/env node`) |
| Dependencies | `@modelcontextprotocol/sdk`, `zod`, `dotenv` installed |

The published package **includes pre-built `dist/`** — end users do not run `tsc`.

### MCP client starts the server

When Cursor (or another client) launches the server:

```
command: npx -y @mhdd_24/timelog-mcp
   or: timelog-mcp
   or: node /path/to/dist/index.js
```

1. Node executes `dist/index.js`.
2. `dotenv.config()` loads optional local `.env` (mainly for dev).
3. `validateEnv()` — **fails fast** if `TIMELOG_FUNCTIONS_KEY` is missing; warns if PAT missing.
4. `McpServer` created with name/version from `TL.SERVER`.
5. `registerTools()` wires `whoami`, `list_time_types`, `log_time`.
6. `StdioServerTransport` connects — **stdout is reserved for MCP**; logs use **stderr**.
7. Server waits for JSON-RPC messages from the client.

### When you ask the AI to log time

1. Client sends `tools/call` with `name: "log_time"` and arguments.
2. Tool handler resolves PAT → `getConnectionData()`.
3. Fetches time types → validates `timeTypeDescription`.
4. `postTimelog()` → HTTP POST to TimeLog API.
5. Result text returned to the AI → shown in chat.

---

## 6. Configuration reference

### Three ways to supply config

| Method | When to use |
|--------|-------------|
| **MCP `env` block** | Production — Cursor, Claude, etc. (recommended) |
| **`.env` file** | Local `npm run dev` / `tsx src/index.ts` |
| **Tool argument `pat`** | Override PAT per call (rare) |

Copy `.env.example` to `.env` for local development:

```bash
cp .env.example .env
# Edit .env — never commit it
```

### Config constants vs secrets

| Type | Location | Examples |
|------|----------|----------|
| **Constants** | `src/config/timelog.config.ts` (`TL`) | URLs, paths, messages, tool names |
| **Secrets** | MCP env or `.env` | PAT, function key, project GUID |

Pattern matches Angular config files like `rts-workbench-translation-keys.ts`: one exported `as const` object for non-secret values.

---

## 7. Using the MCP tools

### `whoami`

**Purpose:** Debug PAT and see resolved identity + `instanceId`.

**Parameters:**

| Name | Required | Description |
|------|----------|-------------|
| `pat` | No | Override env PAT |

**Example prompt:** *Run whoami on timelog MCP.*

---

### `list_time_types`

**Purpose:** List all enabled time categories for your org.

**Parameters:**

| Name | Required | Description |
|------|----------|-------------|
| `pat` | No | Override env PAT |

**Example prompt:** *List timelog time types.*

---

### `log_time`

**Purpose:** Create a time entry on a work item.

**Parameters:**

| Name | Required | Type | Description |
|------|----------|------|-------------|
| `minutes` | Yes | number | Duration in minutes |
| `timeTypeDescription` | Yes | string | e.g. `Development` |
| `workItemId` | Yes | number | ADO work item ID |
| `projectId` | No* | string | Project GUID |
| `comment` | No | string \| null | Work description |
| `date` | No | string | `YYYY-MM-DD`; default today |
| `pat` | No | string | Override env PAT |

\* Required if `PROJECT_ID` is not set in environment.

**Example JSON payload:**

```json
{
  "minutes": 585,
  "timeTypeDescription": "Development",
  "workItemId": 85344,
  "comment": "Implemented loader for read operation",
  "date": "2026-07-03"
}
```

**Example prompts:**

> Log 9 hours 45 minutes to 85344 — type Development, comment: Loader for read operation.

> Log 30 minutes as Sprint Planning Calls on work item 85352.

**Success response:**

```
✅ Time logged as Your Name (Development)
POST https://boznet-timelogapi.azurewebsites.net/api/.../timelogs/
HTTP 201

{
  "logsCreated": ["uuid-here"]
}
```

---

## 8. Request flow (end to end)

### `log_time` sequence

```
1. MCP client → tools/call log_time { minutes, workItemId, timeTypeDescription, ... }
2. logTimeTool.ts
   a. projectId ← args.projectId || env.PROJECT_ID
   b. getConnectionData(pat) → ResolvedUser
   c. date ← args.date || todayLocalISO()
   d. fetchTimeTypes(instanceId) → matchTimeType()
   e. postTimelog(user, payload)
3. connectionDataService → GET dev.azure.com/{org}/_apis/connectionData
4. timelogApiService → POST {base}/api/{instanceId}/timelogs/
   Headers: X-Functions-Key, x-timelog-usermakingchange, Content-Type
   Body: { minutes, timeTypeDescription, comment, date, workItemId, projectId,
           users: [{ userId, userName, userEmail }], userMakingChange }
5. TimeLog API → 201 + { logsCreated: [...] }
6. Tool returns text summary → MCP client → AI → user
```

### Type validation flow

```
User input: "development"
     ↓
matchTimeType (case-insensitive trim)
     ↓
Canonical API value: "Development"
     ↓
POST with exact description string
```

If no match → error with full list of valid types (no POST).

If type API fails → falls back to submitting the raw string (legacy safety).

---

## 9. Project folder structure

```
timelog-mcp/
├── docs/
│   └── WIKI.md                    ← This document
├── src/
│   ├── index.ts                   ← MCP bootstrap
│   ├── env.ts                     ← Environment variable loader
│   ├── config/
│   │   └── timelog.config.ts      ← TL constants (URLs, messages, tools)
│   ├── interfaces/
│   │   ├── connectionData.ts      ← ResolvedUser, ConnectionDataResponse
│   │   └── timelog.ts             ← LogTimeRequest, TimeType, etc.
│   ├── services/
│   │   ├── connectionDataService.ts
│   │   └── timelogApiService.ts
│   ├── tools/
│   │   ├── index.ts               ← registerTools()
│   │   ├── whoamiTool.ts
│   │   ├── listTimeTypesTool.ts
│   │   └── logTimeTool.ts
│   └── utils/
│       └── pat.ts
├── dist/                          ← Compiled output (published to npm)
├── .env.example
├── package.json
├── tsconfig.json
└── README.md
```

---

## 10. Source code reference

### `src/index.ts`

- Creates `McpServer` with `TL.SERVER.NAME` / `VERSION`.
- Calls `validateEnv()` then `registerTools(server)`.
- Connects `StdioServerTransport`.

### `src/config/timelog.config.ts`

Single `TL` export (`as const`) containing:

- Server metadata
- ADO and TimeLog URL parts
- HTTP header names
- Tool names and descriptions
- User-facing error messages
- Env variable key aliases

### `src/env.ts`

Reads env using `TL.ENV.*_KEYS` arrays. Applies defaults from `TL.ADO.DEFAULT_ORG` and `TL.TIMELOG.DEFAULT_BASE_URL`.

### `src/services/connectionDataService.ts`

`getConnectionData(pat, org?)` → `ResolvedUser`.

### `src/services/timelogApiService.ts`

| Function | Purpose |
|----------|---------|
| `fetchTimeTypes(instanceId)` | GET timetype list |
| `matchTimeType(input, types)` | Case-insensitive match |
| `listEnabledTypeDescriptions(types)` | Sorted display list |
| `postTimelog(user, payload)` | POST time entry |
| `isSuccessStatus(status)` | 2xx check |

### `src/tools/*.ts`

Each exports `registerXxxTool(server: McpServer)` using `server.tool(name, description, schema, handler)`.

---

## 11. Environment variables

| Variable | Aliases | Required | Default |
|----------|---------|----------|---------|
| `AZURE_DEVOPS_PAT` | `ADO_PAT`, `adoPat`, `azureDevopsPat` | Yes* | — |
| `AZURE_DEVOPS_ORG` | `ADO_ORG`, `adoOrg`, `azureDevopsOrg` | No | `RTSCargo` |
| `TIMELOG_FUNCTIONS_KEY` | `FUNCTION_KEY`, `functionKey`, `timelogFunctionsKey` | **Yes** | — |
| `PROJECT_ID` | `projectId` | No | — |
| `TIMELOG_BASE_URL` | `timelogBaseUrl` | No | `https://boznet-timelogapi.azurewebsites.net` |

\* Required unless `pat` is passed per tool call.

---

## 12. Authentication and security

### Two credentials, two purposes

| Credential | Used for | Header |
|------------|----------|--------|
| **Azure DevOps PAT** | `connectionData` only | `Authorization: Basic …` |
| **TimeLog function key** | TimeLog API calls | `X-Functions-Key` |

The PAT is **never** sent to the TimeLog API.

### Audit header

```
x-timelog-usermakingchange: {userName}
```

Taken from `connectionData`, not from tool arguments.

### Security practices

- Do not commit `.env`, PAT, or function keys.
- Prefer MCP `env` over hardcoding in source.
- Rotate PAT if exposed.
- Use minimum PAT scope (read work items / profile).

---

## 13. Local development

```bash
cd timelog-mcp
cp .env.example .env
# Fill in AZURE_DEVOPS_PAT, TIMELOG_FUNCTIONS_KEY, PROJECT_ID

npm install
npm run dev      # tsx src/index.ts — hot reload via watch if configured
# or
npm run build && npm start
```

Test by pointing Cursor `mcp.json` at `node C:/path/to/timelog-mcp/dist/index.js`.

After code changes:

```bash
npm run build
# Restart MCP server in Cursor
```

---

## 14. Connecting MCP clients

### Cursor

File: `~/.cursor/mcp.json` (Windows: `C:\Users\<you>\.cursor\mcp.json`)

```json
{
  "mcpServers": {
    "timelog": {
      "command": "npx",
      "args": ["-y", "@mhdd_24/timelog-mcp"],
      "env": {
        "AZURE_DEVOPS_ORG": "YourOrg",
        "AZURE_DEVOPS_PAT": "<pat>",
        "TIMELOG_FUNCTIONS_KEY": "<key>",
        "PROJECT_ID": "<guid>"
      }
    }
  }
}
```

### Claude Desktop

`claude_desktop_config.json` — same structure under `mcpServers`.

### VS Code Copilot (MCP)

```json
{
  "servers": {
    "timelog": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "@mhdd_24/timelog-mcp"],
      "env": { ... }
    }
  }
}
```

### Claude Code CLI

```bash
claude mcp add timelog \
  --env AZURE_DEVOPS_PAT=<pat> \
  --env AZURE_DEVOPS_ORG=YourOrg \
  --env TIMELOG_FUNCTIONS_KEY=<key> \
  --env PROJECT_ID=<guid> \
  -- npx -y @mhdd_24/timelog-mcp
```

---

## 15. Extending the project

### Add a new MCP tool

1. Add tool metadata to `TL.TOOLS` in `src/config/timelog.config.ts`.
2. Create `src/tools/myTool.ts` with `registerMyTool(server)`.
3. Register in `src/tools/index.ts`.
4. Bump `TL.SERVER.VERSION` and `package.json` version.
5. `npm run build` and test.

### Add a new constant

Put strings, URLs, and limits in `TL` — not inline in services or tools.

### Add a new interface

Put types in `src/interfaces/` — keep services and tools importing from there.

---

## 16. Troubleshooting

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| Server exits on start | Missing `TIMELOG_FUNCTIONS_KEY` | Add to MCP `env` |
| `No PAT provided` | PAT not in env | Set `AZURE_DEVOPS_PAT` |
| `connectionData failed: 401` | Invalid or expired PAT | Regenerate PAT |
| `not a valid time type` | Wrong category string | Run `list_time_types` |
| `projectId is required` | No default project | Set `PROJECT_ID` or pass `projectId` |
| MCP shows "errored" | Build out of date / bad path | `npm run build`, check `args` path |
| Old behavior after publish | Cached npx / no restart | Restart MCP; `npx` fetches latest |
| Empty email in whoami | ADO profile shape | Normal — logging still uses `userName` |

### Debug checklist

1. `whoami` — PAT and `instanceId` OK?
2. `list_time_types` — function key OK?
3. `log_time` with 1 minute on a test work item — end-to-end OK?

---

## 17. Publishing and post-release

You have published **@mhdd_24/timelog-mcp** to npm. Follow this workflow for each release.

### Pre-publish checklist

- [ ] All changes built: `npm run build`
- [ ] Version bumped in `package.json` **and** `TL.SERVER.VERSION` in `timelog.config.ts`
- [ ] README and WIKI updated
- [ ] Test locally with `node dist/index.js` + Cursor MCP
- [ ] No secrets in repo

### Publish commands

```bash
npm login                    # once, as package owner
npm run build
npm publish --access public
```

`prepack` runs `build` automatically before pack/publish.

### What users get

| Artifact | Description |
|----------|-------------|
| `dist/` | Compiled ESM JavaScript |
| `README.md` | Quick start |
| `docs/WIKI.md` | Full documentation (included in the published tarball) |
| `timelog-mcp` bin | Global CLI entry point |

Source (`src/`), `tsconfig.json`, and local `.env` files are excluded from the npm package via `.npmignore`.

### After publish — your next steps

1. **Tag the release** in git (optional): `git tag v1.3.0 && git push origin v1.3.0`
2. **Announce** version + breaking changes to your team.
3. **Users on `npx`:** get latest on next MCP restart (no action if using `npx -y`).
4. **Users on global install:** `npm update -g @mhdd_24/timelog-mcp`
5. **Users on pinned path:** pull repo, `npm run build`, restart MCP.

### Versioning guidance

| Change type | Bump |
|-------------|------|
| Bug fix, docs | PATCH — `1.3.0` → `1.3.1` |
| New tool, new env alias | MINOR — `1.3.0` → `1.4.0` |
| Removed tool, required new env | MAJOR — `1.x` → `2.0.0` |

### Consumer migration notes

When releasing breaking changes, document in README:

- Renamed env vars
- Removed tools
- New required configuration

---

## Quick reference card

```
Install:     npm install -g @mhdd_24/timelog-mcp
Configure:   AZURE_DEVOPS_PAT + TIMELOG_FUNCTIONS_KEY in MCP env
Verify:      whoami
Types:       list_time_types
Log:         log_time { minutes, workItemId, timeTypeDescription, comment?, date? }
Docs:        README.md (quick) | docs/WIKI.md (full)
```

---

*Last updated for v1.3.2 — published under @mhdd_24 scope on npm; architecture with `TL` config, interfaces, connectionData identity, and TimeLog API type resolution.*
