import fs from 'fs';
import yaml from 'js-yaml';
import Ajv, { DefinedError } from 'ajv';
import addFormats from 'ajv-formats';

export interface AnalyzeOptions {
  format?: 'json' | 'pretty';
}

export interface AnalyzeResult {
  specType: 'openapi' | 'unknown';
  raw: any;
  diagnostics: Array<{ message: string; path?: string }>;
  ast?: unknown;
  uiModel?: unknown;
}

// eslint-disable-next-line @typescript-eslint/no-var-requires
const openApiSchemas = require('@apidevtools/openapi-schemas');
const openApiSchema = openApiSchemas.openapiV31;

const ajv = new Ajv({ allErrors: true, strict: false, validateSchema: false });
addFormats(ajv);
// For now, we'll skip schema validation due to meta-schema conflicts
// ajv.addSchema(openApiSchema, 'openapi');

export async function analyzeSpec(content: string, _opts: AnalyzeOptions = {}): Promise<AnalyzeResult> {
  const raw = loadContent(content);
  const specType = detectSpecType(raw);
  const diagnostics: AnalyzeResult['diagnostics'] = [];
  let ast: unknown;
  let uiModel: unknown;

  if (specType === 'openapi') {
    // Basic validation for OpenAPI specs
    if (!raw.info || !raw.info.title || !raw.info.version) {
      diagnostics.push({ message: 'Missing required info.title or info.version' });
    }
    if (!raw.paths || typeof raw.paths !== 'object') {
      diagnostics.push({ message: 'Missing or invalid paths object' });
    }
    
    // Validate OpenAPI version
    if (!raw.openapi || !raw.openapi.startsWith('3.1')) {
      diagnostics.push({ message: 'Only OpenAPI 3.1.x is supported' });
    }
    
    ast = raw; // minimal AST = raw document
    uiModel = buildComprehensiveUiModel(raw);
  } else {
    diagnostics.push({ message: 'Unknown specification type. Only OpenAPI 3.1.x is supported.' });
  }

  return { specType, raw, diagnostics, ast, uiModel };
}

// Utility functions for easier access to specific parts
export function getOperationsByTag(uiModel: ComprehensiveUiModel, tagName: string): OpenApiOperation[] {
  const operations: OpenApiOperation[] = [];
  
  uiModel.paths.forEach(path => {
    Object.values(path).forEach(operation => {
      if (operation && typeof operation === 'object' && 'operationId' in operation) {
        if (operation.tags?.includes(tagName)) {
          operations.push(operation);
        }
      }
    });
  });
  
  return operations;
}

export function getOperationsByMethod(uiModel: ComprehensiveUiModel, method: keyof OpenApiPath): OpenApiOperation[] {
  const operations: OpenApiOperation[] = [];
  
  uiModel.paths.forEach(path => {
    const operation = path[method];
    if (operation && typeof operation === 'object' && 'operationId' in operation) {
      operations.push(operation);
    }
  });
  
  return operations;
}

export function getSchemaByName(uiModel: ComprehensiveUiModel, schemaName: string): OpenApiSchema | undefined {
  return uiModel.components.schemas.find(schema => schema.name === schemaName);
}

export function getSecuritySchemeByName(uiModel: ComprehensiveUiModel, schemeName: string): OpenApiSecurityScheme | undefined {
  return uiModel.components.securitySchemes.find(scheme => scheme.name === schemeName);
}

export function getPathByOperationId(uiModel: ComprehensiveUiModel, operationId: string): { path: OpenApiPath; operation: OpenApiOperation; method: string } | undefined {
  for (const path of uiModel.paths) {
    for (const [method, operation] of Object.entries(path)) {
      if (operation && typeof operation === 'object' && 'operationId' in operation && operation.operationId === operationId) {
        return { path, operation, method };
      }
    }
  }
  return undefined;
}

export function getAllOperationIds(uiModel: ComprehensiveUiModel): string[] {
  const operationIds: string[] = [];
  
  uiModel.paths.forEach(path => {
    Object.values(path).forEach(operation => {
      if (operation && typeof operation === 'object' && 'operationId' in operation && operation.operationId) {
        operationIds.push(operation.operationId);
      }
    });
  });
  
  return operationIds;
}

export function getRequiredSchemas(uiModel: ComprehensiveUiModel): OpenApiSchema[] {
  return uiModel.components.schemas.filter(schema => schema.required && schema.required.length > 0);
}

export function getDeprecatedOperations(uiModel: ComprehensiveUiModel): OpenApiOperation[] {
  const operations: OpenApiOperation[] = [];
  
  uiModel.paths.forEach(path => {
    Object.values(path).forEach(operation => {
      if (operation && typeof operation === 'object' && 'operationId' in operation && operation.deprecated) {
        operations.push(operation);
      }
    });
  });
  
  return operations;
}

export interface DetailedPathInfo {
  path: string;
  summary?: string;
  description?: string;
  operations: Array<{
    method: string;
    operationId?: string;
    summary?: string;
    description?: string;
    tags?: string[];
    parameters: Array<{
      name: string;
      in: 'query' | 'header' | 'path' | 'cookie';
      description?: string;
      required?: boolean;
      deprecated?: boolean;
      schema?: any;
      example?: any;
    }>;
    requestBody?: {
      description?: string;
      content: Record<string, any>;
      required?: boolean;
    };
    responses: Array<{
      statusCode: string;
      description?: string;
      content?: Record<string, any>;
      headers?: Record<string, any>;
    }>;
    deprecated?: boolean;
    security?: Record<string, string[]>[];
  }>;
  servers?: OpenApiServer[];
  globalParameters?: OpenApiParameter[];
}

export function getDetailedPathInfo(uiModel: ComprehensiveUiModel): DetailedPathInfo[] {
  return uiModel.paths.map(path => {
    const operations: DetailedPathInfo['operations'] = [];
    
    // Extract all HTTP methods for this path
    const httpMethods = ['get', 'post', 'put', 'delete', 'patch', 'head', 'options', 'trace'] as const;
    
    httpMethods.forEach(method => {
      const operation = path[method];
      if (operation && typeof operation === 'object' && 'operationId' in operation) {
        operations.push({
          method: method.toUpperCase(),
          operationId: operation.operationId,
          summary: operation.summary,
          description: operation.description,
          tags: operation.tags,
          parameters: (operation.parameters || []).map(param => ({
            name: param.name,
            in: param.in,
            description: param.description,
            required: param.required,
            deprecated: param.deprecated,
            schema: param.schema,
            example: param.example,
          })),
          requestBody: operation.requestBody ? {
            description: operation.requestBody.description,
            content: operation.requestBody.content,
            required: operation.requestBody.required,
          } : undefined,
          responses: Object.entries(operation.responses || {}).map(([statusCode, response]) => ({
            statusCode,
            description: response.description,
            content: response.content,
            headers: response.headers,
          })),
          deprecated: operation.deprecated,
          security: operation.security,
        });
      }
    });
    
    return {
      path: path.path,
      summary: path.summary,
      description: path.description,
      operations,
      servers: path.servers,
      globalParameters: path.parameters,
    };
  });
}

export function getPathDetailsByPath(uiModel: ComprehensiveUiModel, pathName: string): DetailedPathInfo | undefined {
  const allPaths = getDetailedPathInfo(uiModel);
  return allPaths.find(path => path.path === pathName);
}

export function getAllPathDetails(uiModel: ComprehensiveUiModel): DetailedPathInfo[] {
  return getDetailedPathInfo(uiModel);
}

// Export individual extraction functions for direct use
export {
  extractInfo,
  extractServers,
  extractPaths,
  extractSchemas,
  extractSecuritySchemes,
  extractTags,
  extractWebhooks,
  buildComprehensiveUiModel,
  buildSimpleUiModel,
};

function loadContent(content: string): any {
  const trimmed = content.trim();
  if (!trimmed) return {};
  if (trimmed[0] === '{' || trimmed[0] === '[') {
    return JSON.parse(content);
  }
  return yaml.load(content);
}

function detectSpecType(doc: any): AnalyzeResult['specType'] {
  if (doc && typeof doc === 'object') {
    if ('openapi' in doc) return 'openapi';
  }
  return 'unknown';
}

// Comprehensive OpenAPI 3.1.0 extraction functions

export interface OpenApiInfo {
  title?: string;
  version?: string;
  description?: string;
  termsOfService?: string;
  contact?: {
    name?: string;
    url?: string;
    email?: string;
  };
  license?: {
    name?: string;
    url?: string;
    identifier?: string;
  };
  summary?: string;
}

export interface OpenApiServer {
  url: string;
  description?: string;
  variables?: Record<string, {
    enum?: string[];
    default?: string;
    description?: string;
  }>;
}

export interface OpenApiParameter {
  name: string;
  in: 'query' | 'header' | 'path' | 'cookie';
  description?: string;
  required?: boolean;
  deprecated?: boolean;
  allowEmptyValue?: boolean;
  style?: string;
  explode?: boolean;
  allowReserved?: boolean;
  schema?: any;
  example?: any;
  examples?: Record<string, any>;
}

export interface OpenApiOperation {
  operationId?: string;
  summary?: string;
  description?: string;
  tags?: string[];
  externalDocs?: {
    description?: string;
    url: string;
  };
  parameters?: OpenApiParameter[];
  requestBody?: {
    description?: string;
    content: Record<string, any>;
    required?: boolean;
  };
  responses: Record<string, {
    description?: string;
    headers?: Record<string, any>;
    content?: Record<string, any>;
    links?: Record<string, any>;
  }>;
  callbacks?: Record<string, any>;
  deprecated?: boolean;
  security?: Record<string, string[]>[];
  servers?: OpenApiServer[];
}

export interface OpenApiPath {
  path: string;
  summary?: string;
  description?: string;
  get?: OpenApiOperation;
  put?: OpenApiOperation;
  post?: OpenApiOperation;
  delete?: OpenApiOperation;
  options?: OpenApiOperation;
  head?: OpenApiOperation;
  patch?: OpenApiOperation;
  trace?: OpenApiOperation;
  servers?: OpenApiServer[];
  parameters?: OpenApiParameter[];
}

export interface OpenApiSchema {
  name: string;
  schema: any;
  required?: string[];
  properties?: Record<string, any>;
  type?: string;
  format?: string;
  description?: string;
  example?: any;
  examples?: any[];
  enum?: any[];
  default?: any;
  nullable?: boolean;
  deprecated?: boolean;
  writeOnly?: boolean;
  readOnly?: boolean;
  xml?: any;
  externalDocs?: {
    description?: string;
    url: string;
  };
}

export interface OpenApiSecurityScheme {
  name: string;
  type: 'apiKey' | 'http' | 'oauth2' | 'openIdConnect';
  description?: string;
  in?: 'query' | 'header' | 'cookie';
  scheme?: string;
  bearerFormat?: string;
  flows?: any;
  openIdConnectUrl?: string;
}

export interface OpenApiTag {
  name: string;
  description?: string;
  externalDocs?: {
    description?: string;
    url: string;
  };
}

export interface OpenApiWebhook {
  name: string;
  operation: OpenApiOperation;
}

export interface ComprehensiveUiModel {
  openapi: string;
  info: OpenApiInfo;
  servers: OpenApiServer[];
  paths: OpenApiPath[];
  components: {
    schemas: OpenApiSchema[];
    securitySchemes: OpenApiSecurityScheme[];
    parameters: OpenApiParameter[];
    responses: Record<string, any>;
    examples: Record<string, any>;
    requestBodies: Record<string, any>;
    headers: Record<string, any>;
    links: Record<string, any>;
    callbacks: Record<string, any>;
  };
  security?: Record<string, string[]>[];
  tags: OpenApiTag[];
  externalDocs?: {
    description?: string;
    url: string;
  };
  webhooks?: Record<string, OpenApiWebhook>;
  statistics: {
    totalPaths: number;
    totalOperations: number;
    totalSchemas: number;
    totalSecuritySchemes: number;
    totalTags: number;
    totalWebhooks: number;
  };
}

function extractInfo(doc: any): OpenApiInfo {
  if (!doc?.info) return {};
  
  return {
    title: doc.info.title,
    version: doc.info.version,
    description: doc.info.description,
    termsOfService: doc.info.termsOfService,
    contact: doc.info.contact ? {
      name: doc.info.contact.name,
      url: doc.info.contact.url,
      email: doc.info.contact.email,
    } : undefined,
    license: doc.info.license ? {
      name: doc.info.license.name,
      url: doc.info.license.url,
      identifier: doc.info.license.identifier,
    } : undefined,
    summary: doc.info.summary,
  };
}

function extractServers(doc: any): OpenApiServer[] {
  if (!doc?.servers || !Array.isArray(doc.servers)) return [];
  
  return doc.servers.map((server: any) => ({
    url: server.url,
    description: server.description,
    variables: server.variables,
  }));
}

function extractParameters(parameters: any[]): OpenApiParameter[] {
  if (!Array.isArray(parameters)) return [];
  
  return parameters.map((param: any) => ({
    name: param.name,
    in: param.in,
    description: param.description,
    required: param.required,
    deprecated: param.deprecated,
    allowEmptyValue: param.allowEmptyValue,
    style: param.style,
    explode: param.explode,
    allowReserved: param.allowReserved,
    schema: param.schema,
    example: param.example,
    examples: param.examples,
  }));
}

function extractOperation(operation: any): OpenApiOperation | undefined {
  if (!operation) return undefined;
  
  return {
    operationId: operation.operationId,
    summary: operation.summary,
    description: operation.description,
    tags: operation.tags,
    externalDocs: operation.externalDocs,
    parameters: extractParameters(operation.parameters || []),
    requestBody: operation.requestBody,
    responses: operation.responses || {},
    callbacks: operation.callbacks,
    deprecated: operation.deprecated,
    security: operation.security,
    servers: extractServers({ servers: operation.servers }),
  };
}

function extractPaths(doc: any): OpenApiPath[] {
  if (!doc?.paths) return [];
  
  return Object.entries(doc.paths).map(([path, pathItem]: [string, any]) => ({
    path,
    summary: pathItem.summary,
    description: pathItem.description,
    get: extractOperation(pathItem.get),
    put: extractOperation(pathItem.put),
    post: extractOperation(pathItem.post),
    delete: extractOperation(pathItem.delete),
    options: extractOperation(pathItem.options),
    head: extractOperation(pathItem.head),
    patch: extractOperation(pathItem.patch),
    trace: extractOperation(pathItem.trace),
    servers: extractServers({ servers: pathItem.servers }),
    parameters: extractParameters(pathItem.parameters || []),
  }));
}

function extractSchemas(doc: any): OpenApiSchema[] {
  if (!doc?.components?.schemas) return [];
  
  return Object.entries(doc.components.schemas).map(([name, schema]: [string, any]) => ({
    name,
    schema,
    required: schema.required,
    properties: schema.properties,
    type: schema.type,
    format: schema.format,
    description: schema.description,
    example: schema.example,
    examples: schema.examples,
    enum: schema.enum,
    default: schema.default,
    nullable: schema.nullable,
    deprecated: schema.deprecated,
    writeOnly: schema.writeOnly,
    readOnly: schema.readOnly,
    xml: schema.xml,
    externalDocs: schema.externalDocs,
  }));
}

function extractSecuritySchemes(doc: any): OpenApiSecurityScheme[] {
  if (!doc?.components?.securitySchemes) return [];
  
  return Object.entries(doc.components.securitySchemes).map(([name, scheme]: [string, any]) => ({
    name,
    type: scheme.type,
    description: scheme.description,
    in: scheme.in,
    scheme: scheme.scheme,
    bearerFormat: scheme.bearerFormat,
    flows: scheme.flows,
    openIdConnectUrl: scheme.openIdConnectUrl,
  }));
}

function extractTags(doc: any): OpenApiTag[] {
  if (!doc?.tags || !Array.isArray(doc.tags)) return [];
  
  return doc.tags.map((tag: any) => ({
    name: tag.name,
    description: tag.description,
    externalDocs: tag.externalDocs,
  }));
}

function extractWebhooks(doc: any): Record<string, OpenApiWebhook> {
  if (!doc?.webhooks) return {};
  
  const webhooks: Record<string, OpenApiWebhook> = {};
  Object.entries(doc.webhooks).forEach(([name, webhook]: [string, any]) => {
    webhooks[name] = {
      name,
      operation: extractOperation(webhook) || {} as OpenApiOperation,
    };
  });
  return webhooks;
}

function calculateStatistics(doc: any, paths: OpenApiPath[], schemas: OpenApiSchema[], securitySchemes: OpenApiSecurityScheme[], tags: OpenApiTag[], webhooks: Record<string, OpenApiWebhook>): ComprehensiveUiModel['statistics'] {
  const totalOperations = paths.reduce((count, path) => {
    return count + Object.values(path).filter(value => 
      value && typeof value === 'object' && 'operationId' in value
    ).length;
  }, 0);
  
  return {
    totalPaths: paths.length,
    totalOperations,
    totalSchemas: schemas.length,
    totalSecuritySchemes: securitySchemes.length,
    totalTags: tags.length,
    totalWebhooks: Object.keys(webhooks).length,
  };
}

function buildComprehensiveUiModel(doc: any): ComprehensiveUiModel | undefined {
  if (!doc || typeof doc !== 'object') return undefined;
  
  const info = extractInfo(doc);
  const servers = extractServers(doc);
  const paths = extractPaths(doc);
  const schemas = extractSchemas(doc);
  const securitySchemes = extractSecuritySchemes(doc);
  const tags = extractTags(doc);
  const webhooks = extractWebhooks(doc);
  const statistics = calculateStatistics(doc, paths, schemas, securitySchemes, tags, webhooks);
  
  return {
    openapi: doc.openapi || '3.1.0',
    info,
    servers,
    paths,
    components: {
      schemas,
      securitySchemes,
      parameters: extractParameters(doc.components?.parameters || []),
      responses: doc.components?.responses || {},
      examples: doc.components?.examples || {},
      requestBodies: doc.components?.requestBodies || {},
      headers: doc.components?.headers || {},
      links: doc.components?.links || {},
      callbacks: doc.components?.callbacks || {},
    },
    security: doc.security,
    tags,
    externalDocs: doc.externalDocs,
    webhooks,
    statistics,
  };
}

// Keep the simple model for backward compatibility
function buildSimpleUiModel(doc: any) {
  if (!doc || typeof doc !== 'object') return undefined;
  return {
    title: doc.info?.title,
    version: doc.info?.version,
    paths: Object.keys(doc.paths || {}),
  };
}
