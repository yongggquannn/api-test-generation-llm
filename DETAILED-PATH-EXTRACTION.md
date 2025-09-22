# Detailed Path Extraction Guide

This guide explains how to use the comprehensive path extraction features in the XAPI Spec Analyzer.

## Overview

The detailed path extraction functionality provides comprehensive information about OpenAPI 3.1.0 paths, including operations, parameters, responses, and security details.

## Core Functions

### `getDetailedPathInfo(uiModel)`
Returns detailed information for all paths in the specification.

```typescript
import { analyzeSpec, getDetailedPathInfo } from './src/index';

const result = await analyzeSpec(specContent);
const allPathDetails = getDetailedPathInfo(result.uiModel);

console.log(`Total paths: ${allPathDetails.length}`);
allPathDetails.forEach(path => {
  console.log(`Path: ${path.path}`);
  console.log(`Operations: ${path.operations.length}`);
});
```

### `getPathDetailsByPath(uiModel, pathName)`
Returns detailed information for a specific path.

```typescript
import { analyzeSpec, getPathDetailsByPath } from './src/index';

const result = await analyzeSpec(specContent);
const petsPath = getPathDetailsByPath(result.uiModel, '/pets');

if (petsPath) {
  console.log(`Path: ${petsPath.path}`);
  console.log(`Summary: ${petsPath.summary}`);
  console.log(`Operations: ${petsPath.operations.length}`);
}
```

### `getAllPathDetails(uiModel)`
Alias for `getDetailedPathInfo()` for convenience.

## Data Structure

### DetailedPathInfo Interface

```typescript
interface DetailedPathInfo {
  path: string;                    // Path name (e.g., "/pets")
  summary?: string;               // Path summary
  description?: string;           // Path description
  operations: Array<{             // Array of operations
    method: string;               // HTTP method (GET, POST, etc.)
    operationId?: string;         // Operation ID
    summary?: string;             // Operation summary
    description?: string;         // Operation description
    tags?: string[];              // Operation tags
    parameters: Array<{           // Operation parameters
      name: string;               // Parameter name
      in: 'query' | 'header' | 'path' | 'cookie';
      description?: string;       // Parameter description
      required?: boolean;         // Required status
      deprecated?: boolean;       // Deprecation status
      schema?: any;               // Parameter schema
      example?: any;              // Parameter example
    }>;
    requestBody?: {               // Request body details
      description?: string;       // Request body description
      content: Record<string, any>; // Content types and schemas
      required?: boolean;         // Required status
    };
    responses: Array<{            // Response details
      statusCode: string;         // HTTP status code
      description?: string;       // Response description
      content?: Record<string, any>; // Content types and schemas
      headers?: Record<string, any>; // Response headers
    }>;
    deprecated?: boolean;         // Operation deprecation status
    security?: Record<string, string[]>[]; // Security requirements
  }>;
  servers?: OpenApiServer[];      // Path-specific servers
  globalParameters?: OpenApiParameter[]; // Global parameters
}
```

## Usage Examples

### Basic Path Information

```typescript
import { analyzeSpec, getAllPathDetails } from './src/index';

const result = await analyzeSpec(specContent);
const allPaths = getAllPathDetails(result.uiModel);

// Display all paths
allPaths.forEach((pathInfo, index) => {
  console.log(`${index + 1}. ${pathInfo.path}`);
  console.log(`   Summary: ${pathInfo.summary || 'N/A'}`);
  console.log(`   Operations: ${pathInfo.operations.length}`);
});
```

### Operation Details

```typescript
const petsPath = getPathDetailsByPath(result.uiModel, '/pets');

if (petsPath) {
  petsPath.operations.forEach(operation => {
    console.log(`${operation.method} ${operation.operationId}`);
    console.log(`  Summary: ${operation.summary}`);
    console.log(`  Description: ${operation.description}`);
    console.log(`  Tags: ${operation.tags?.join(', ') || 'N/A'}`);
    console.log(`  Deprecated: ${operation.deprecated ? 'Yes' : 'No'}`);
  });
}
```

### Parameter Analysis

```typescript
petsPath.operations.forEach(operation => {
  console.log(`\n${operation.method} ${operation.operationId} Parameters:`);
  
  if (operation.parameters.length > 0) {
    operation.parameters.forEach(param => {
      console.log(`  • ${param.name} (${param.in})`);
      console.log(`    Required: ${param.required ? 'Yes' : 'No'}`);
      console.log(`    Description: ${param.description || 'N/A'}`);
      console.log(`    Deprecated: ${param.deprecated ? 'Yes' : 'No'}`);
      
      if (param.schema) {
        console.log(`    Type: ${param.schema.type || 'N/A'}`);
        if (param.schema.enum) {
          console.log(`    Allowed Values: ${param.schema.enum.join(', ')}`);
        }
        if (param.schema.minimum !== undefined) {
          console.log(`    Minimum: ${param.schema.minimum}`);
        }
        if (param.schema.maximum !== undefined) {
          console.log(`    Maximum: ${param.schema.maximum}`);
        }
      }
      
      if (param.example) {
        console.log(`    Example: ${JSON.stringify(param.example)}`);
      }
    });
  } else {
    console.log('  No parameters');
  }
});
```

### Response Analysis

```typescript
petsPath.operations.forEach(operation => {
  console.log(`\n${operation.method} ${operation.operationId} Responses:`);
  
  if (operation.responses.length > 0) {
    operation.responses.forEach(response => {
      console.log(`  • ${response.statusCode}: ${response.description || 'N/A'}`);
      
      if (response.content) {
        Object.entries(response.content).forEach(([contentType, content]) => {
          console.log(`    Content-Type: ${contentType}`);
          if (content.schema) {
            console.log(`    Schema: ${JSON.stringify(content.schema, null, 2)}`);
          }
          if (content.example) {
            console.log(`    Example: ${JSON.stringify(content.example, null, 2)}`);
          }
        });
      }
      
      if (response.headers) {
        console.log(`    Headers: ${Object.keys(response.headers).join(', ')}`);
      }
    });
  } else {
    console.log('  No responses defined');
  }
});
```

### Request Body Analysis

```typescript
petsPath.operations.forEach(operation => {
  if (operation.requestBody) {
    console.log(`\n${operation.method} ${operation.operationId} Request Body:`);
    console.log(`  Description: ${operation.requestBody.description || 'N/A'}`);
    console.log(`  Required: ${operation.requestBody.required ? 'Yes' : 'No'}`);
    console.log(`  Content Types: ${Object.keys(operation.requestBody.content).join(', ')}`);
    
    Object.entries(operation.requestBody.content).forEach(([contentType, content]) => {
      console.log(`  ${contentType}:`);
      if (content.schema) {
        console.log(`    Schema: ${JSON.stringify(content.schema, null, 2)}`);
      }
      if (content.example) {
        console.log(`    Example: ${JSON.stringify(content.example, null, 2)}`);
      }
    });
  }
});
```

### Security Analysis

```typescript
petsPath.operations.forEach(operation => {
  if (operation.security && operation.security.length > 0) {
    console.log(`\n${operation.method} ${operation.operationId} Security:`);
    operation.security.forEach(security => {
      Object.entries(security).forEach(([scheme, scopes]) => {
        console.log(`  ${scheme}: ${scopes.join(', ')}`);
      });
    });
  }
});
```

## Integration with Other Functions

The detailed path extraction works seamlessly with other utility functions:

```typescript
import { 
  analyzeSpec, 
  getAllPathDetails,
  getOperationsByTag,
  getOperationsByMethod 
} from './src/index';

const result = await analyzeSpec(specContent);
const uiModel = result.uiModel;

// Get all path details
const allPaths = getAllPathDetails(uiModel);

// Get operations by tag
const petOperations = getOperationsByTag(uiModel, 'pets');

// Get operations by method
const getOperations = getOperationsByMethod(uiModel, 'get');

// Combine with detailed path info
const petsPath = getPathDetailsByPath(uiModel, '/pets');
const petOperationsInPath = petsPath?.operations.filter(op => 
  petOperations.some(taggedOp => taggedOp.operationId === op.operationId)
);
```

## Error Handling

Always check if the UI model exists before using detailed path functions:

```typescript
const result = await analyzeSpec(specContent);

if (!result.uiModel) {
  console.error('Failed to build UI model');
  return;
}

const allPaths = getAllPathDetails(result.uiModel);
```

## Performance Considerations

- The detailed path extraction processes all paths and operations
- For large specifications, consider using `getPathDetailsByPath()` for specific paths
- The extraction is synchronous and should be fast for typical API specifications

## Complete Example

See `detailed-path-example.ts` for a comprehensive example that demonstrates all the features described in this guide.
