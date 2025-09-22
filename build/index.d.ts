export interface AnalyzeOptions {
    format?: 'json' | 'pretty';
}
export interface AnalyzeResult {
    specType: 'openapi' | 'unknown';
    raw: any;
    diagnostics: Array<{
        message: string;
        path?: string;
    }>;
    ast?: unknown;
    uiModel?: unknown;
}
export declare function analyzeSpec(content: string, _opts?: AnalyzeOptions): Promise<AnalyzeResult>;
export declare function getOperationsByTag(uiModel: ComprehensiveUiModel, tagName: string): OpenApiOperation[];
export declare function getOperationsByMethod(uiModel: ComprehensiveUiModel, method: keyof OpenApiPath): OpenApiOperation[];
export declare function getSchemaByName(uiModel: ComprehensiveUiModel, schemaName: string): OpenApiSchema | undefined;
export declare function getSecuritySchemeByName(uiModel: ComprehensiveUiModel, schemeName: string): OpenApiSecurityScheme | undefined;
export declare function getPathByOperationId(uiModel: ComprehensiveUiModel, operationId: string): {
    path: OpenApiPath;
    operation: OpenApiOperation;
    method: string;
} | undefined;
export declare function getAllOperationIds(uiModel: ComprehensiveUiModel): string[];
export declare function getRequiredSchemas(uiModel: ComprehensiveUiModel): OpenApiSchema[];
export declare function getDeprecatedOperations(uiModel: ComprehensiveUiModel): OpenApiOperation[];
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
export declare function getDetailedPathInfo(uiModel: ComprehensiveUiModel): DetailedPathInfo[];
export declare function getPathDetailsByPath(uiModel: ComprehensiveUiModel, pathName: string): DetailedPathInfo | undefined;
export declare function getAllPathDetails(uiModel: ComprehensiveUiModel): DetailedPathInfo[];
export { extractInfo, extractServers, extractPaths, extractSchemas, extractSecuritySchemes, extractTags, extractWebhooks, buildComprehensiveUiModel, buildSimpleUiModel, };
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
declare function extractInfo(doc: any): OpenApiInfo;
declare function extractServers(doc: any): OpenApiServer[];
declare function extractPaths(doc: any): OpenApiPath[];
declare function extractSchemas(doc: any): OpenApiSchema[];
declare function extractSecuritySchemes(doc: any): OpenApiSecurityScheme[];
declare function extractTags(doc: any): OpenApiTag[];
declare function extractWebhooks(doc: any): Record<string, OpenApiWebhook>;
declare function buildComprehensiveUiModel(doc: any): ComprehensiveUiModel | undefined;
declare function buildSimpleUiModel(doc: any): {
    title: any;
    version: any;
    paths: string[];
} | undefined;
