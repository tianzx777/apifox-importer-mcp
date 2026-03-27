# apifox-importer-mcp

MCP Server，将 OpenAPI 数据导入到 Apifox 项目。配合 AI 自动解析 PHP Controller（Laravel / ThinkPHP / Hyperf）生成 OpenAPI 并同步到 Apifox。

## 使用方式

### npx 方式（推荐）

在 IDE 的 MCP 配置中添加：

```json
{
  "mcpServers": {
    "apifox-importer": {
      "command": "npx",
      "args": ["-y", "apifox-importer-mcp@latest"],
      "env": {
        "APIFOX_ACCESS_TOKEN": "你的访问令牌",
        "APIFOX_PROJECT_ID": "你的项目ID"
      }
    }
  }
}
```

Windows 用户如果 npx 不生效，改为：

```json
{
  "mcpServers": {
    "apifox-importer": {
      "command": "cmd",
      "args": ["/c", "npx", "-y", "apifox-importer-mcp@latest"],
      "env": {
        "APIFOX_ACCESS_TOKEN": "你的访问令牌",
        "APIFOX_PROJECT_ID": "你的项目ID"
      }
    }
  }
}
```

### HTTP SSE 方式（服务器部署）

```bash
TRANSPORT=sse PORT=3000 node node_modules/apifox-importer-mcp/dist/index.js
```

MCP 配置：

```json
{
  "mcpServers": {
    "apifox-importer": {
      "url": "http://服务器IP:3000/sse?token=访问令牌&projectId=项目ID"
    }
  }
}
```

## 环境变量

| 变量 | 必填 | 说明 |
|---|---|---|
| APIFOX_ACCESS_TOKEN | 是 | Apifox 访问令牌 |
| APIFOX_PROJECT_ID | 否 | 默认项目 ID，也可在工具参数中传入 |
| TRANSPORT | 否 | 传输模式：stdio（默认）或 sse |
| PORT | 否 | SSE 模式端口，默认 3000 |
| HOST | 否 | SSE 模式监听地址，默认 0.0.0.0 |

## 提供的工具

### import_openapi

将 OpenAPI JSON 导入到 Apifox 项目。

### export_openapi

从 Apifox 项目导出 OpenAPI 接口文档。

## License

MIT
