"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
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
var js_yaml_1 = require("js-yaml");
var ajv_1 = require("ajv");
var ajv_formats_1 = require("ajv-formats");
// eslint-disable-next-line @typescript-eslint/no-var-requires
var openApiSchemas = require('@apidevtools/openapi-schemas');
var openApiSchema = openApiSchemas.openapiV31;
var ajv = new ajv_1.default({ allErrors: true, strict: false, validateSchema: false });
(0, ajv_formats_1.default)(ajv);
// For now, we'll skip schema validation due to meta-schema conflicts
// ajv.addSchema(openApiSchema, 'openapi');
function analyzeSpec(content_1) {
    return __awaiter(this, arguments, void 0, function (content, _opts) {
        var raw, specType, diagnostics, ast, uiModel;
        if (_opts === void 0) { _opts = {}; }
        return __generator(this, function (_a) {
            raw = loadContent(content);
            specType = detectSpecType(raw);
            diagnostics = [];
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
            return [2 /*return*/, { specType: specType, raw: raw, diagnostics: diagnostics, ast: ast, uiModel: uiModel }];
        });
    });
}
// Utility functions for easier access to specific parts
function getOperationsByTag(uiModel, tagName) {
    var operations = [];
    uiModel.paths.forEach(function (path) {
        Object.values(path).forEach(function (operation) {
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
    var operations = [];
    uiModel.paths.forEach(function (path) {
        var operation = path[method];
        if (operation && typeof operation === 'object' && 'operationId' in operation) {
            operations.push(operation);
        }
    });
    return operations;
}
function getSchemaByName(uiModel, schemaName) {
    return uiModel.components.schemas.find(function (schema) { return schema.name === schemaName; });
}
function getSecuritySchemeByName(uiModel, schemeName) {
    return uiModel.components.securitySchemes.find(function (scheme) { return scheme.name === schemeName; });
}
function getPathByOperationId(uiModel, operationId) {
    for (var _i = 0, _a = uiModel.paths; _i < _a.length; _i++) {
        var path = _a[_i];
        for (var _b = 0, _c = Object.entries(path); _b < _c.length; _b++) {
            var _d = _c[_b], method = _d[0], operation = _d[1];
            if (operation && typeof operation === 'object' && 'operationId' in operation && operation.operationId === operationId) {
                return { path: path, operation: operation, method: method };
            }
        }
    }
    return undefined;
}
function getAllOperationIds(uiModel) {
    var operationIds = [];
    uiModel.paths.forEach(function (path) {
        Object.values(path).forEach(function (operation) {
            if (operation && typeof operation === 'object' && 'operationId' in operation && operation.operationId) {
                operationIds.push(operation.operationId);
            }
        });
    });
    return operationIds;
}
function getRequiredSchemas(uiModel) {
    return uiModel.components.schemas.filter(function (schema) { return schema.required && schema.required.length > 0; });
}
function getDeprecatedOperations(uiModel) {
    var operations = [];
    uiModel.paths.forEach(function (path) {
        Object.values(path).forEach(function (operation) {
            if (operation && typeof operation === 'object' && 'operationId' in operation && operation.deprecated) {
                operations.push(operation);
            }
        });
    });
    return operations;
}
function getDetailedPathInfo(uiModel) {
    return uiModel.paths.map(function (path) {
        var operations = [];
        // Extract all HTTP methods for this path
        var httpMethods = ['get', 'post', 'put', 'delete', 'patch', 'head', 'options', 'trace'];
        httpMethods.forEach(function (method) {
            var operation = path[method];
            if (operation && typeof operation === 'object' && 'operationId' in operation) {
                operations.push({
                    method: method.toUpperCase(),
                    operationId: operation.operationId,
                    summary: operation.summary,
                    description: operation.description,
                    tags: operation.tags,
                    parameters: (operation.parameters || []).map(function (param) { return ({
                        name: param.name,
                        in: param.in,
                        description: param.description,
                        required: param.required,
                        deprecated: param.deprecated,
                        schema: param.schema,
                        example: param.example,
                    }); }),
                    requestBody: operation.requestBody ? {
                        description: operation.requestBody.description,
                        content: operation.requestBody.content,
                        required: operation.requestBody.required,
                    } : undefined,
                    responses: Object.entries(operation.responses || {}).map(function (_a) {
                        var statusCode = _a[0], response = _a[1];
                        return ({
                            statusCode: statusCode,
                            description: response.description,
                            content: response.content,
                            headers: response.headers,
                        });
                    }),
                    deprecated: operation.deprecated,
                    security: operation.security,
                });
            }
        });
        return {
            path: path.path,
            summary: path.summary,
            description: path.description,
            operations: operations,
            servers: path.servers,
            globalParameters: path.parameters,
        };
    });
}
function getPathDetailsByPath(uiModel, pathName) {
    var allPaths = getDetailedPathInfo(uiModel);
    return allPaths.find(function (path) { return path.path === pathName; });
}
function getAllPathDetails(uiModel) {
    return getDetailedPathInfo(uiModel);
}
function loadContent(content) {
    var trimmed = content.trim();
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
    return doc.servers.map(function (server) { return ({
        url: server.url,
        description: server.description,
        variables: server.variables,
    }); });
}
function extractParameters(parameters) {
    if (!Array.isArray(parameters))
        return [];
    return parameters.map(function (param) { return ({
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
    }); });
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
    return Object.entries(doc.paths).map(function (_a) {
        var path = _a[0], pathItem = _a[1];
        return ({
            path: path,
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
        });
    });
}
function extractSchemas(doc) {
    var _a;
    if (!((_a = doc === null || doc === void 0 ? void 0 : doc.components) === null || _a === void 0 ? void 0 : _a.schemas))
        return [];
    return Object.entries(doc.components.schemas).map(function (_a) {
        var name = _a[0], schema = _a[1];
        return ({
            name: name,
            schema: schema,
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
        });
    });
}
function extractSecuritySchemes(doc) {
    var _a;
    if (!((_a = doc === null || doc === void 0 ? void 0 : doc.components) === null || _a === void 0 ? void 0 : _a.securitySchemes))
        return [];
    return Object.entries(doc.components.securitySchemes).map(function (_a) {
        var name = _a[0], scheme = _a[1];
        return ({
            name: name,
            type: scheme.type,
            description: scheme.description,
            in: scheme.in,
            scheme: scheme.scheme,
            bearerFormat: scheme.bearerFormat,
            flows: scheme.flows,
            openIdConnectUrl: scheme.openIdConnectUrl,
        });
    });
}
function extractTags(doc) {
    if (!(doc === null || doc === void 0 ? void 0 : doc.tags) || !Array.isArray(doc.tags))
        return [];
    return doc.tags.map(function (tag) { return ({
        name: tag.name,
        description: tag.description,
        externalDocs: tag.externalDocs,
    }); });
}
function extractWebhooks(doc) {
    if (!(doc === null || doc === void 0 ? void 0 : doc.webhooks))
        return {};
    var webhooks = {};
    Object.entries(doc.webhooks).forEach(function (_a) {
        var name = _a[0], webhook = _a[1];
        webhooks[name] = {
            name: name,
            operation: extractOperation(webhook) || {},
        };
    });
    return webhooks;
}
function calculateStatistics(doc, paths, schemas, securitySchemes, tags, webhooks) {
    var totalOperations = paths.reduce(function (count, path) {
        return count + Object.values(path).filter(function (value) {
            return value && typeof value === 'object' && 'operationId' in value;
        }).length;
    }, 0);
    return {
        totalPaths: paths.length,
        totalOperations: totalOperations,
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
    var info = extractInfo(doc);
    var servers = extractServers(doc);
    var paths = extractPaths(doc);
    var schemas = extractSchemas(doc);
    var securitySchemes = extractSecuritySchemes(doc);
    var tags = extractTags(doc);
    var webhooks = extractWebhooks(doc);
    var statistics = calculateStatistics(doc, paths, schemas, securitySchemes, tags, webhooks);
    return {
        openapi: doc.openapi || '3.1.0',
        info: info,
        servers: servers,
        paths: paths,
        components: {
            schemas: schemas,
            securitySchemes: securitySchemes,
            parameters: extractParameters(((_a = doc.components) === null || _a === void 0 ? void 0 : _a.parameters) || []),
            responses: ((_b = doc.components) === null || _b === void 0 ? void 0 : _b.responses) || {},
            examples: ((_c = doc.components) === null || _c === void 0 ? void 0 : _c.examples) || {},
            requestBodies: ((_d = doc.components) === null || _d === void 0 ? void 0 : _d.requestBodies) || {},
            headers: ((_e = doc.components) === null || _e === void 0 ? void 0 : _e.headers) || {},
            links: ((_f = doc.components) === null || _f === void 0 ? void 0 : _f.links) || {},
            callbacks: ((_g = doc.components) === null || _g === void 0 ? void 0 : _g.callbacks) || {},
        },
        security: doc.security,
        tags: tags,
        externalDocs: doc.externalDocs,
        webhooks: webhooks,
        statistics: statistics,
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
