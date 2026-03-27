# apifox-importer-mcp

MCP Server，将 OpenAPI 数据导入到 Apifox 项目，并支持查看项目中已有的接口。配合 AI 自动解析 PHP Controller（Laravel / ThinkPHP / Hyperf）生成 OpenAPI 并同步到 Apifox。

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

### HTTP SSE 方式（服务器部署，团队共享）

启动服务：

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

将 OpenAPI/Swagger 格式的 JSON 数据导入到 Apifox 项目中。

参数：
- `projectId` - Apifox 项目 ID（可选，已通过环境变量传入则无需填写）
- `openapi` - OpenAPI 3.0 或 Swagger 2.0 格式的 JSON 字符串
- `endpointOverwriteBehavior` - 接口覆盖策略：`OVERWRITE_EXISTING` / `AUTO_MERGE`（默认）/ `KEEP_EXISTING` / `CREATE_NEW`
- `schemaOverwriteBehavior` - 数据模型覆盖策略（同上）
- `targetEndpointFolderId` - 目标接口目录 ID（可选，默认根目录）
- `targetSchemaFolderId` - 目标数据模型目录 ID（可选，默认根目录）

### export_openapi

从 Apifox 项目导出完整的 OpenAPI 格式接口文档。

参数：
- `projectId` - Apifox 项目 ID（可选）

### list_endpoints

列出 Apifox 项目中的所有接口清单，支持按标签和关键词过滤。

参数：
- `projectId` - Apifox 项目 ID（可选）
- `tag` - 按标签过滤（可选）
- `keyword` - 按路径或描述关键词搜索（可选）

输出示例：

```
找到 5 个接口：

[GET]   /pet/{petId}                             查询宠物详情  [宠物]
[DELETE] /pet/{petId}                             删除宠物信息  [宠物]
[POST]  /pet                                     新建宠物信息  [宠物]
[PUT]   /pet                                     修改宠物信息  [宠物]
[GET]   /pet/findByStatus                        根据状态查找宠物列表  [宠物]
```

## 典型使用场景

1. 在 IDE 中打开 PHP Controller 文件
2. 对 AI 说："把这个 Controller 的接口导入到 Apifox"
3. AI 自动读取 PHP 代码 → 生成 OpenAPI JSON → 调用 `import_openapi` 完成导入

也可以先用 `list_endpoints` 查看项目中已有的接口，避免重复导入。

## License

MIT
