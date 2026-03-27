/**
 * Apifox 开放 API 客户端
 * 封装导入/导出接口调用
 */

const APIFOX_BASE_URL = "https://api.apifox.com";
const API_VERSION = "2024-03-28";

interface ImportOptions {
  targetEndpointFolderId?: number;
  targetSchemaFolderId?: number;
  endpointOverwriteBehavior?: "OVERWRITE_EXISTING" | "AUTO_MERGE" | "KEEP_EXISTING" | "CREATE_NEW";
  schemaOverwriteBehavior?: "OVERWRITE_EXISTING" | "AUTO_MERGE" | "KEEP_EXISTING" | "CREATE_NEW";
  updateFolderOfChangedEndpoint?: boolean;
  prependBasePath?: boolean;
  targetBranchId?: number;
  moduleId?: number;
  deleteUnmatchedResources?: boolean;
}

interface ImportCounters {
  endpointCreated: number;
  endpointUpdated: number;
  endpointFailed: number;
  endpointIgnored: number;
  schemaCreated: number;
  schemaUpdated: number;
  schemaFailed: number;
  schemaIgnored: number;
  endpointFolderCreated: number;
  endpointFolderUpdated: number;
  endpointFolderFailed: number;
  endpointFolderIgnored: number;
  schemaFolderCreated: number;
  schemaFolderUpdated: number;
  schemaFolderFailed: number;
  schemaFolderIgnored: number;
}

interface ImportError {
  message: string;
  code: string;
}

interface ImportResult {
  data: {
    counters: ImportCounters;
    errors?: ImportError[];
  };
}

export interface ExportResult {
  data: object;
}

export interface ExportOptions {
  scope?: ExportScope;
  options?: {
    includeApifoxExtensionProperties?: boolean;
    addFoldersToTags?: boolean;
  };
  oasVersion?: "2.0" | "3.0" | "3.1";
  exportFormat?: "JSON" | "YAML";
  branchId?: number;
  moduleId?: number;
}

export type ExportScope =
  | { type: "ALL"; excludedByTags?: string[] }
  | { type: "SELECTED_ENDPOINTS"; selectedEndpointIds: number[]; excludedByTags?: string[] }
  | { type: "SELECTED_TAGS"; selectedTags: string[]; excludedByTags?: string[] }
  | { type: "SELECTED_FOLDERS"; selectedFolderIds: number[]; excludedByTags?: string[] };

export interface OpenAPIDocument {
  openapi: string;
  info: { title: string; description?: string; version: string };
  tags?: Array<{ name: string }>;
  paths: Record<string, Record<string, { summary?: string; description?: string; tags?: string[]; deprecated?: boolean }>>;
  components?: object;
  servers?: Array<{ url: string }>;
}

export class ApifoxClient {
  private accessToken: string;

  constructor(accessToken: string) {
    this.accessToken = accessToken;
  }

  private getHeaders(): Record<string, string> {
    return {
      "Content-Type": "application/json",
      "X-Apifox-Api-Version": API_VERSION,
      Authorization: `Bearer ${this.accessToken}`,
    };
  }

  /**
   * 导入 OpenAPI/Swagger 格式数据到 Apifox 项目
   */
  async importOpenAPI(
    projectId: string,
    input: string,
    options?: ImportOptions
  ): Promise<ImportResult> {
    const url = `${APIFOX_BASE_URL}/v1/projects/${projectId}/import-openapi`;

    const body: { input: string; options?: ImportOptions } = { input };
    if (options) {
      body.options = options;
    }

    const response = await fetch(url, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Apifox API 错误 (${response.status}): ${text}`);
    }

    return (await response.json()) as ImportResult;
  }

  /**
   * 导出 OpenAPI/Swagger 格式数据
   */
  async exportOpenAPI(
    projectId: string,
    exportOptions?: ExportOptions
  ): Promise<OpenAPIDocument> {
    const url = `${APIFOX_BASE_URL}/v1/projects/${projectId}/export-openapi`;

    const body = {
      scope: { type: "ALL" as const },
      oasVersion: "3.0",
      exportFormat: "JSON",
      options: { addFoldersToTags: true },
      ...exportOptions,
    };

    const response = await fetch(url, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Apifox API 错误 (${response.status}): ${text}`);
    }

    return (await response.json()) as OpenAPIDocument;
  }
}
