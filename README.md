# XAPI Spec Analyzer (lightweight)

CLI and API to analyze OpenAPI 3.1 specifications without relying on X-Venture internal packages. Provides comprehensive extraction of path details, parameters, responses, and more.

## Install
```bash
npm install
npm run build
```

## Run Test Cases
```bash
npm test
```

## Run Jest Runner
```bash
node runner.js
```

## CLI
```bash
xapi-analyze path/to/spec.yaml --format json
```

## API

### Basic Analysis
```ts
import { analyzeSpec } from 'xapi-new';
const res = await analyzeSpec(specString);
```

### Detailed Path Extraction
```ts
import { 
  analyzeSpec, 
  getDetailedPathInfo, 
  getPathDetailsByPath,
  getAllPathDetails 
} from 'xapi-new';

// Get all path details
const result = await analyzeSpec(specString);
const allPathDetails = getAllPathDetails(result.uiModel);

// Get specific path details
const petsPathDetails = getPathDetailsByPath(result.uiModel, '/pets');
```

## Features

### Comprehensive Path Analysis
- **Path Information**: Name, summary, description
- **Operations**: All HTTP methods (GET, POST, PUT, DELETE, etc.)
- **Parameters**: Complete parameter details including:
  - Name, location (query, header, path, cookie)
  - Required/optional status
  - Schema information (type, constraints, examples)
  - Deprecation status
- **Request Body**: Content types, schemas, required status
- **Responses**: Status codes, content types, schemas, headers
- **Security**: Authentication requirements per operation

### Utility Functions
- `getOperationsByTag()` - Get operations by tag name
- `getOperationsByMethod()` - Get operations by HTTP method
- `getSchemaByName()` - Get schema by name
- `getSecuritySchemeByName()` - Get security scheme by name
- `getPathByOperationId()` - Get path by operation ID
- `getAllOperationIds()` - Get all operation IDs
- `getRequiredSchemas()` - Get schemas with required fields
- `getDeprecatedOperations()` - Get deprecated operations

## Example Output

```typescript
// Detailed path information
{
  path: "/pets",
  operations: [
    {
      method: "GET",
      operationId: "listPets",
      summary: "List all pets",
      parameters: [
        {
          name: "limit",
          in: "query",
          required: false,
          schema: { type: "integer", minimum: 1, maximum: 100 }
        }
      ],
      responses: [
        {
          statusCode: "200",
          description: "A list of pets",
          content: {
            "application/json": {
              schema: { type: "array", items: { "$ref": "#/components/schemas/Pet" } }
            }
          }
        }
      ]
    }
  ]
}
```

## How it works
* Parses YAML or JSON with `js-yaml`
* Detects OpenAPI 3.1.x specifications by looking at `openapi` field
* Validates basic structure and required fields
* Returns comprehensive UI-friendly model with detailed path information
* Extracts all parameters, responses, and security details
* Provides utility functions for easy data access

## Examples

See `example-usage.ts` and `detailed-path-example.ts` for comprehensive usage examples.
