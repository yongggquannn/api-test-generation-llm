"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.analyzeSpec = analyzeSpec;
exports.getOperationsByTag = getOperationsByTag;
exports.getOperationsByMethod = getOperationsByMethod;
exports.getSchemaByName = getSchemaByName;
exports.getSecuritySchemeByName = getSecuritySchemeByName;
exports.getPathByOperationId = getPathByOperationId;
exports.getAllOperationIds = getAllOperationIds;
exports.getRequiredSchemas = getRequiredSchemas;
exports.getDeprecatedOperations = getDeprecatedOperations;
exports.getDetailedPathInfo = getDetailedPathInfo;
exports.getPathDetailsByPath = getPathDetailsByPath;
exports.getAllPathDetails = getAllPathDetails;
exports.extractInfo = extractInfo;
exports.extractServers = extractServers;
exports.extractPaths = extractPaths;
exports.extractSchemas = extractSchemas;
exports.extractSecuritySchemes = extractSecuritySchemes;
exports.extractTags = extractTags;
exports.extractWebhooks = extractWebhooks;
exports.buildComprehensiveUiModel = buildComprehensiveUiModel;
exports.buildSimpleUiModel = buildSimpleUiModel;
const js_yaml_1 = __importDefault(require("js-yaml"));
const ajv_1 = __importDefault(require("ajv"));
const ajv_formats_1 = __importDefault(require("ajv-formats"));
// eslint-disable-next-line @typescript-eslint/no-var-requires
const openApiSchemas = require('@apidevtools/openapi-schemas');
const openApiSchema = openApiSchemas.openapiV31;
const ajv = new ajv_1.default({ allErrors: true, strict: false, validateSchema: false });
(0, ajv_formats_1.default)(ajv);
// For now, we'll skip schema validation due to meta-schema conflicts
// ajv.addSchema(openApiSchema, 'openapi');
async function analyzeSpec(content, _opts = {}) {
    const raw = loadContent(content);
    const specType = detectSpecType(raw);
    const diagnostics = [];
    let ast;
    let uiModel;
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
    }
    else {
        diagnostics.push({ message: 'Unknown specification type. Only OpenAPI 3.1.x is supported.' });
    }
    return { specType, raw, diagnostics, ast, uiModel };
}
// Utility functions for easier access to specific parts
function getOperationsByTag(uiModel, tagName) {
    const operations = [];
    uiModel.paths.forEach(path => {
        Object.values(path).forEach(operation => {
            var _a;
            if (operation && typeof operation === 'object' && 'operationId' in operation) {
                if ((_a = operation.tags) === null || _a === void 0 ? void 0 : _a.includes(tagName)) {
                    operations.push(operation);
                }
            }
        });
    });
    return operations;
}
function getOperationsByMethod(uiModel, method) {
    const operations = [];
    uiModel.paths.forEach(path => {
        const operation = path[method];
        if (operation && typeof operation === 'object' && 'operationId' in operation) {
            operations.push(operation);
        }
    });
    return operations;
}
function getSchemaByName(uiModel, schemaName) {
    return uiModel.components.schemas.find(schema => schema.name === schemaName);
}
function getSecuritySchemeByName(uiModel, schemeName) {
    return uiModel.components.securitySchemes.find(scheme => scheme.name === schemeName);
}
function getPathByOperationId(uiModel, operationId) {
    for (const path of uiModel.paths) {
        for (const [method, operation] of Object.entries(path)) {
            if (operation && typeof operation === 'object' && 'operationId' in operation && operation.operationId === operationId) {
                return { path, operation, method };
            }
        }
    }
    return undefined;
}
function getAllOperationIds(uiModel) {
    const operationIds = [];
    uiModel.paths.forEach(path => {
        Object.values(path).forEach(operation => {
            if (operation && typeof operation === 'object' && 'operationId' in operation && operation.operationId) {
                operationIds.push(operation.operationId);
            }
        });
    });
    return operationIds;
}
function getRequiredSchemas(uiModel) {
    return uiModel.components.schemas.filter(schema => schema.required && schema.required.length > 0);
}
function getDeprecatedOperations(uiModel) {
    const operations = [];
    uiModel.paths.forEach(path => {
        Object.values(path).forEach(operation => {
            if (operation && typeof operation === 'object' && 'operationId' in operation && operation.deprecated) {
                operations.push(operation);
            }
        });
    });
    return operations;
}
function getDetailedPathInfo(uiModel) {
    return uiModel.paths.map(path => {
        const operations = [];
        // Extract all HTTP methods for this path
        const httpMethods = ['get', 'post', 'put', 'delete', 'patch', 'head', 'options', 'trace'];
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
function getPathDetailsByPath(uiModel, pathName) {
    const allPaths = getDetailedPathInfo(uiModel);
    return allPaths.find(path => path.path === pathName);
}
function getAllPathDetails(uiModel) {
    return getDetailedPathInfo(uiModel);
}
function loadContent(content) {
    const trimmed = content.trim();
    if (!trimmed)
        return {};
    if (trimmed[0] === '{' || trimmed[0] === '[') {
        return JSON.parse(content);
    }
    return js_yaml_1.default.load(content);
}
function detectSpecType(doc) {
    if (doc && typeof doc === 'object') {
        if ('openapi' in doc)
            return 'openapi';
    }
    return 'unknown';
}
function extractInfo(doc) {
    if (!(doc === null || doc === void 0 ? void 0 : doc.info))
        return {};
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
function extractServers(doc) {
    if (!(doc === null || doc === void 0 ? void 0 : doc.servers) || !Array.isArray(doc.servers))
        return [];
    return doc.servers.map((server) => ({
        url: server.url,
        description: server.description,
        variables: server.variables,
    }));
}
function extractParameters(parameters) {
    if (!Array.isArray(parameters))
        return [];
    return parameters.map((param) => ({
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
function extractOperation(operation) {
    if (!operation)
        return undefined;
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
function extractPaths(doc) {
    if (!(doc === null || doc === void 0 ? void 0 : doc.paths))
        return [];
    return Object.entries(doc.paths).map(([path, pathItem]) => ({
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
function extractSchemas(doc) {
    var _a;
    if (!((_a = doc === null || doc === void 0 ? void 0 : doc.components) === null || _a === void 0 ? void 0 : _a.schemas))
        return [];
    return Object.entries(doc.components.schemas).map(([name, schema]) => ({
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
function extractSecuritySchemes(doc) {
    var _a;
    if (!((_a = doc === null || doc === void 0 ? void 0 : doc.components) === null || _a === void 0 ? void 0 : _a.securitySchemes))
        return [];
    return Object.entries(doc.components.securitySchemes).map(([name, scheme]) => ({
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
function extractTags(doc) {
    if (!(doc === null || doc === void 0 ? void 0 : doc.tags) || !Array.isArray(doc.tags))
        return [];
    return doc.tags.map((tag) => ({
        name: tag.name,
        description: tag.description,
        externalDocs: tag.externalDocs,
    }));
}
function extractWebhooks(doc) {
    if (!(doc === null || doc === void 0 ? void 0 : doc.webhooks))
        return {};
    const webhooks = {};
    Object.entries(doc.webhooks).forEach(([name, webhook]) => {
        webhooks[name] = {
            name,
            operation: extractOperation(webhook) || {},
        };
    });
    return webhooks;
}
function calculateStatistics(doc, paths, schemas, securitySchemes, tags, webhooks) {
    const totalOperations = paths.reduce((count, path) => {
        return count + Object.values(path).filter(value => value && typeof value === 'object' && 'operationId' in value).length;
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
function buildComprehensiveUiModel(doc) {
    var _a, _b, _c, _d, _e, _f, _g;
    if (!doc || typeof doc !== 'object')
        return undefined;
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
            parameters: extractParameters(((_a = doc.components) === null || _a === void 0 ? void 0 : _a.parameters) || []),
            responses: ((_b = doc.components) === null || _b === void 0 ? void 0 : _b.responses) || {},
            examples: ((_c = doc.components) === null || _c === void 0 ? void 0 : _c.examples) || {},
            requestBodies: ((_d = doc.components) === null || _d === void 0 ? void 0 : _d.requestBodies) || {},
            headers: ((_e = doc.components) === null || _e === void 0 ? void 0 : _e.headers) || {},
            links: ((_f = doc.components) === null || _f === void 0 ? void 0 : _f.links) || {},
            callbacks: ((_g = doc.components) === null || _g === void 0 ? void 0 : _g.callbacks) || {},
        },
        security: doc.security,
        tags,
        externalDocs: doc.externalDocs,
        webhooks,
        statistics,
    };
}
// Keep the simple model for backward compatibility
function buildSimpleUiModel(doc) {
    var _a, _b;
    if (!doc || typeof doc !== 'object')
        return undefined;
    return {
        title: (_a = doc.info) === null || _a === void 0 ? void 0 : _a.title,
        version: (_b = doc.info) === null || _b === void 0 ? void 0 : _b.version,
        paths: Object.keys(doc.paths || {}),
    };
}
