#!/usr/bin/env node

/**
 * Apifox Importer MCP Server
 * 将 OpenAPI 数据导入到 Apifox 项目
 *
 * 环境变量：
 *   APIFOX_ACCESS_TOKEN - Apifox 访问令牌（必填）
 *   APIFOX_PROJECT_ID   - Apifox 项目 ID（可选，也可在工具参数中传入）
 *   TRANSPORT            - 传输模式: stdio（默认）或 sse
 *   PORT                 - SSE 模式端口（默认 3000）
 *   HOST                 - SSE 模式监听地址（默认 0.0.0.0）
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { z } from "zod";
import { createServer, IncomingMessage, ServerResponse } from "node:http";
import { ApifoxClient } from "./apifox-client.js";

// stdio 模式下从环境变量读取
const globalToken = process.env.APIFOX_ACCESS_TOKEN;
const globalProjectId = process.env.APIFOX_PROJECT_ID;
const transport = process.env.TRANSPORT || "stdio";

// SSE 模式: 每个 session 绑定自己的 client 和 projectId
const sessionClients = new Map<string, ApifoxClient>();
const sessionProjects = new Map<string, string>();

function getClient(sessionId?: string): ApifoxClient | undefined {
  if (sessionId && sessionClients.has(sessionId)) {
    return sessionClients.get(sessionId);
  }
  if (globalToken) {
    return new ApifoxClient(globalToken);
  }
  return undefined;
}

function getProjectId(sessionId?: string, paramProjectId?: string): string | undefined {
  return paramProjectId
    || (sessionId ? sessionProjects.get(sessionId) : undefined)
    || globalProjectId;
}

function createMcpServer(): McpServer {
  const server = new McpServer({
    name: "apifox-importer-mcp",
    version: "1.0.0",
  });

  // 工具 1: 导入 OpenAPI 数据到 Apifox
  server.tool(
    "import_openapi",
    `将 OpenAPI/Swagger 格式的 JSON 数据导入到 Apifox 项目中。

使用场景：AI 解析 PHP Controller 代码后生成 OpenAPI JSON，然后通过此工具导入到 Apifox。

参数说明：
- projectId: Apifox 项目 ID（可选，如已通过环境变量或 URL 传入则无需填写）
- openapi: OpenAPI 3.0 或 Swagger 2.0 格式的 JSON 字符串
- endpointOverwriteBehavior: 接口覆盖策略（默认 AUTO_MERGE）
- schemaOverwriteBehavior: 数据模型覆盖策略（默认 AUTO_MERGE）
- targetEndpointFolderId: 目标接口目录 ID（可选，默认根目录）
- targetSchemaFolderId: 目标数据模型目录 ID（可选，默认根目录）`,
    {
      projectId: z.string().optional().describe("Apifox 项目 ID（可选）"),
      openapi: z.string().describe("OpenAPI 3.0/Swagger 2.0 格式的 JSON 字符串"),
      endpointOverwriteBehavior: z
        .enum(["OVERWRITE_EXISTING", "AUTO_MERGE", "KEEP_EXISTING", "CREATE_NEW"])
        .default("AUTO_MERGE")
        .describe("接口覆盖策略"),
      schemaOverwriteBehavior: z
        .enum(["OVERWRITE_EXISTING", "AUTO_MERGE", "KEEP_EXISTING", "CREATE_NEW"])
        .default("AUTO_MERGE")
        .describe("数据模型覆盖策略"),
      targetEndpointFolderId: z.number().optional().describe("目标接口目录 ID"),
      targetSchemaFolderId: z.number().optional().describe("目标数据模型目录 ID"),
    },
    async (params, extra) => {
      const client = getClient(extra.sessionId);
      if (!client) {
        return {
          content: [{ type: "text" as const, text: "错误: 缺少 APIFOX_ACCESS_TOKEN" }],
          isError: true,
        };
      }

      const projectId = getProjectId(extra.sessionId, params.projectId);
      if (!projectId) {
        return {
          content: [{ type: "text" as const, text: "错误: 缺少 projectId，请通过环境变量 APIFOX_PROJECT_ID 或参数传入" }],
          isError: true,
        };
      }

      try {
        try {
          JSON.parse(params.openapi);
        } catch {
          return {
            content: [{ type: "text" as const, text: "错误: openapi 参数不是合法的 JSON 字符串" }],
            isError: true,
          };
        }

        const result = await client.importOpenAPI(projectId, params.openapi, {
          endpointOverwriteBehavior: params.endpointOverwriteBehavior,
          schemaOverwriteBehavior: params.schemaOverwriteBehavior,
          targetEndpointFolderId: params.targetEndpointFolderId,
          targetSchemaFolderId: params.targetSchemaFolderId,
        });

        const c = result.data.counters;
        const errors = result.data.errors;

        let summary = `✅ 导入完成\n\n`;
        summary += `接口: 新增 ${c.endpointCreated}, 更新 ${c.endpointUpdated}, 失败 ${c.endpointFailed}, 忽略 ${c.endpointIgnored}\n`;
        summary += `数据模型: 新增 ${c.schemaCreated}, 更新 ${c.schemaUpdated}, 失败 ${c.schemaFailed}, 忽略 ${c.schemaIgnored}\n`;
        summary += `接口目录: 新增 ${c.endpointFolderCreated}, 更新 ${c.endpointFolderUpdated}\n`;
        summary += `模型目录: 新增 ${c.schemaFolderCreated}, 更新 ${c.schemaFolderUpdated}\n`;

        if (errors && errors.length > 0) {
          summary += `\n⚠️ 错误信息:\n`;
          for (const err of errors) {
            summary += `- [${err.code}] ${err.message}\n`;
          }
        }

        return { content: [{ type: "text" as const, text: summary }] };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return {
          content: [{ type: "text" as const, text: `导入失败: ${message}` }],
          isError: true,
        };
      }
    }
  );

  // 工具 2: 导出 Apifox 项目的 OpenAPI 数据
  server.tool(
    "export_openapi",
    `从 Apifox 项目导出 OpenAPI 格式的接口文档。用于查看已有接口或对比。

参数说明：
- projectId: Apifox 项目 ID（可选）`,
    {
      projectId: z.string().optional().describe("Apifox 项目 ID（可选）"),
    },
    async (params, extra) => {
      const client = getClient(extra.sessionId);
      if (!client) {
        return {
          content: [{ type: "text" as const, text: "错误: 缺少 APIFOX_ACCESS_TOKEN" }],
          isError: true,
        };
      }

      const projectId = getProjectId(extra.sessionId, params.projectId);
      if (!projectId) {
        return {
          content: [{ type: "text" as const, text: "错误: 缺少 projectId" }],
          isError: true,
        };
      }

      try {
        const result = await client.exportOpenAPI(projectId);
        return {
          content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return {
          content: [{ type: "text" as const, text: `导出失败: ${message}` }],
          isError: true,
        };
      }
    }
  );

  // 工具 3: 列出项目下所有接口
  server.tool(
    "list_endpoints",
    `列出 Apifox 项目中的所有接口清单。

使用场景：查看项目中已有哪些接口，用于了解现有接口、避免重复导入、或查找特定接口。

参数说明：
- projectId: Apifox 项目 ID（可选）
- tag: 按标签过滤（可选）
- keyword: 按路径或描述关键词搜索（可选）`,
    {
      projectId: z.string().optional().describe("Apifox 项目 ID（可选）"),
      tag: z.string().optional().describe("按标签过滤"),
      keyword: z.string().optional().describe("按路径或描述关键词搜索"),
    },
    async (params, extra) => {
      const client = getClient(extra.sessionId);
      if (!client) {
        return {
          content: [{ type: "text" as const, text: "错误: 缺少 APIFOX_ACCESS_TOKEN" }],
          isError: true,
        };
      }

      const projectId = getProjectId(extra.sessionId, params.projectId);
      if (!projectId) {
        return {
          content: [{ type: "text" as const, text: "错误: 缺少 projectId" }],
          isError: true,
        };
      }

      try {
        const doc = await client.exportOpenAPI(projectId, {
          scope: { type: "ALL" },
          options: { addFoldersToTags: true },
          oasVersion: "3.0",
          exportFormat: "JSON",
        });

        const endpoints: Array<{ method: string; path: string; summary: string; tags: string[]; deprecated: boolean }> = [];

        for (const [path, methods] of Object.entries(doc.paths || {})) {
          for (const [method, detail] of Object.entries(methods)) {
            if (["get", "post", "put", "delete", "patch", "head", "options"].includes(method)) {
              endpoints.push({
                method: method.toUpperCase(),
                path,
                summary: detail.summary || detail.description || "",
                tags: detail.tags || [],
                deprecated: detail.deprecated || false,
              });
            }
          }
        }

        // 过滤
        let filtered = endpoints;
        if (params.tag) {
          const tagLower = params.tag.toLowerCase();
          filtered = filtered.filter(e => e.tags.some(t => t.toLowerCase().includes(tagLower)));
        }
        if (params.keyword) {
          const kw = params.keyword.toLowerCase();
          filtered = filtered.filter(e =>
            e.path.toLowerCase().includes(kw) || e.summary.toLowerCase().includes(kw)
          );
        }

        if (filtered.length === 0) {
          return { content: [{ type: "text" as const, text: "未找到匹配的接口" }] };
        }

        // 格式化输出
        const methodPad = 7;
        let output = `找到 ${filtered.length} 个接口：\n\n`;
        for (const ep of filtered) {
          const m = `[${ep.method}]`.padEnd(methodPad + 2);
          const tags = ep.tags.length > 0 ? `  [${ep.tags.join(", ")}]` : "";
          const dep = ep.deprecated ? " ⚠️已废弃" : "";
          output += `${m} ${ep.path.padEnd(40)} ${ep.summary}${tags}${dep}\n`;
        }

        return { content: [{ type: "text" as const, text: output }] };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return {
          content: [{ type: "text" as const, text: `查询失败: ${message}` }],
          isError: true,
        };
      }
    }
  );

  return server;
}

// ========== 启动逻辑 ==========

async function startStdio() {
  if (!globalToken) {
    console.error("错误: 请设置环境变量 APIFOX_ACCESS_TOKEN");
    process.exit(1);
  }
  const server = createMcpServer();
  const stdioTransport = new StdioServerTransport();
  await server.connect(stdioTransport);
  console.error("Apifox Importer MCP Server 已启动 (stdio 模式)");
}

async function startSSE() {
  const PORT = parseInt(process.env.PORT || "3000", 10);
  const HOST = process.env.HOST || "0.0.0.0";
  const transports = new Map<string, SSEServerTransport>();

  const httpServer = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url || "/", `http://localhost:${PORT}`);

    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    // SSE 连接: /sse?token=xxx&projectId=xxx
    if (url.pathname === "/sse" && req.method === "GET") {
      const token = url.searchParams.get("token") || globalToken;
      if (!token) {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "缺少 token" }));
        return;
      }

      const projectId = url.searchParams.get("projectId") || globalProjectId;
      const mcpServer = createMcpServer();
      const sseTransport = new SSEServerTransport("/messages", res);
      transports.set(sseTransport.sessionId, sseTransport);
      sessionClients.set(sseTransport.sessionId, new ApifoxClient(token));
      if (projectId) {
        sessionProjects.set(sseTransport.sessionId, projectId);
      }

      res.on("close", () => {
        transports.delete(sseTransport.sessionId);
        sessionClients.delete(sseTransport.sessionId);
        sessionProjects.delete(sseTransport.sessionId);
      });

      await mcpServer.connect(sseTransport);
      return;
    }

    // 消息端点
    if (url.pathname === "/messages" && req.method === "POST") {
      const sessionId = url.searchParams.get("sessionId");
      if (!sessionId || !transports.has(sessionId)) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "无效的 sessionId" }));
        return;
      }
      await transports.get(sessionId)!.handlePostMessage(req, res);
      return;
    }

    // 健康检查
    if (url.pathname === "/" || url.pathname === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "ok", name: "apifox-importer-mcp", version: "1.0.0" }));
      return;
    }

    res.writeHead(404);
    res.end("Not Found");
  });

  httpServer.listen(PORT, HOST, () => {
    console.log(`Apifox Importer MCP Server 已启动: http://${HOST}:${PORT}`);
    console.log(`SSE 端点: http://${HOST}:${PORT}/sse?token=xxx&projectId=xxx`);
  });
}

// 根据 TRANSPORT 环境变量选择模式
if (transport === "sse") {
  startSSE().catch((e) => { console.error("启动失败:", e); process.exit(1); });
} else {
  startStdio().catch((e) => { console.error("启动失败:", e); process.exit(1); });
}
