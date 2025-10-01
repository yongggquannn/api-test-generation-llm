# Testing OpenAPI 3.1 Analyzer

This document provides comprehensive examples of how to test the OpenAPI 3.1 Analyzer with various OpenAPI 3.1.0 specifications.

## Quick Start

1. Build the project:
   ```bash
   npm run build
   ```

2. Run the test examples:
   ```bash
   # On Linux/Mac
   bash test-examples.sh
   
   # On Windows
   .\test-examples.bat
   ```

## Sample Files Provided

### Valid Specifications

#### 1. `sample-openapi.yaml` - Comprehensive OpenAPI 3.1.0 YAML
- **Features demonstrated:**
  - Complete Pet Store API with CRUD operations
  - Multiple HTTP methods (GET, POST, PUT, DELETE)
  - Path parameters and query parameters
  - Request bodies and response schemas
  - Security schemes (API Key and OAuth2)
  - Comprehensive component schemas
  - Examples and descriptions
  - Multiple servers and tags

- **Test command:**
  ```bash
  node build/cli.js sample-openapi.yaml --format pretty
  ```

- **Expected output:**
  ```
  Spec type: openapi
  Diagnostics count: 0
  UI model keys: [ 'title', 'version', 'paths' ]
  ```

#### 2. `sample-openapi.json` - OpenAPI 3.1.0 JSON Format
- **Features demonstrated:**
  - Same API structure as YAML but in JSON format
  - Tests JSON parsing capabilities
  - Simplified version for clarity

- **Test command:**
  ```bash
  node build/cli.js sample-openapi.json --format pretty
  ```


### Invalid Specifications

#### 3. `invalid-openapi.yaml` - Invalid OpenAPI for Error Testing
- **Issues included:**
  - Missing required `info.title` field
  - Missing required `paths` object
  - Tests validation error handling

- **Test command:**
  ```bash
  node build/cli.js invalid-openapi.yaml --format pretty
  ```

- **Expected output:**
  ```
  Spec type: openapi
  Diagnostics count: 2
  - Missing required info.title or info.version
  - Missing or invalid paths object
  UI model keys: [ 'title', 'version', 'paths' ]
  ```

## Output Formats

### Pretty Format (Default)
The pretty format provides human-readable output:
```bash
node build/cli.js sample-openapi.yaml --format pretty
```

### JSON Format
The JSON format provides complete structured output:
```bash
node build/cli.js sample-openapi.yaml --format json
```

This includes:
- Full specification content in `raw` field
- Detected specification type
- Validation diagnostics array
- AST (Abstract Syntax Tree) representation
- UI-friendly model with title, version, and paths

## Testing Different Scenarios

### 1. Valid OpenAPI 3.1.0 YAML
```bash
node build/cli.js sample-openapi.yaml --format pretty
```

### 2. Valid OpenAPI 3.1.0 JSON
```bash
node build/cli.js sample-openapi.json --format pretty
```

### 3. Invalid OpenAPI (Error Handling)
```bash
node build/cli.js invalid-openapi.yaml --format pretty
```

### 4. Non-existent File (Error Handling)
```bash
node build/cli.js non-existent-file.yaml --format pretty
```

Expected output:
```
File not found: /path/to/non-existent-file.yaml
```

### 5. No Arguments (Usage Display)
```bash
node build/cli.js
```

Expected output:
```
Usage: xapi-analyze <spec-file> [--format json|pretty]
```

## API Usage Examples

### Basic Analysis
```typescript
import { analyzeSpec } from './build/index.js';
import fs from 'fs';

// Analyze a specification file
const content = fs.readFileSync('sample-openapi.yaml', 'utf8');
const result = await analyzeSpec(content);

console.log('Spec type:', result.specType);
console.log('Diagnostics:', result.diagnostics);
console.log('UI Model:', result.uiModel);
```

### Detailed Path Extraction
```typescript
import { 
  analyzeSpec, 
  getDetailedPathInfo, 
  getPathDetailsByPath,
  getAllPathDetails 
} from './build/index.js';
import fs from 'fs';

// Analyze and get detailed path information
const content = fs.readFileSync('sample-openapi.yaml', 'utf8');
const result = await analyzeSpec(content);

// Get all path details
const allPathDetails = getAllPathDetails(result.uiModel);
console.log('Total paths:', allPathDetails.length);

// Get specific path details
const petsPathDetails = getPathDetailsByPath(result.uiModel, '/pets');
if (petsPathDetails) {
  console.log('Pets path operations:', petsPathDetails.operations.length);
  petsPathDetails.operations.forEach(op => {
    console.log(`${op.method} ${op.operationId}: ${op.summary}`);
    console.log(`  Parameters: ${op.parameters.length}`);
    console.log(`  Responses: ${op.responses.length}`);
  });
}
```

### Advanced Path Analysis
```typescript
import { 
  analyzeSpec,
  getOperationsByTag,
  getOperationsByMethod,
  getSchemaByName,
  getDeprecatedOperations
} from './build/index.js';

const result = await analyzeSpec(content);
const uiModel = result.uiModel;

// Get operations by tag
const petOperations = getOperationsByTag(uiModel, 'pets');
console.log('Pet operations:', petOperations.length);

// Get operations by method
const getOperations = getOperationsByMethod(uiModel, 'get');
console.log('GET operations:', getOperations.length);

// Get schema details
const petSchema = getSchemaByName(uiModel, 'Pet');
if (petSchema) {
  console.log('Pet schema required fields:', petSchema.required);
}

// Get deprecated operations
const deprecatedOps = getDeprecatedOperations(uiModel);
console.log('Deprecated operations:', deprecatedOps.length);
```

## Key Features Tested

### OpenAPI 3.1.0 Support
- ✅ YAML and JSON parsing
- ✅ Specification type detection
- ✅ Basic validation (info.title, info.version, paths, openapi version)
- ✅ UI model generation (title, version, paths list)
- ✅ Error handling and diagnostics
- ✅ OpenAPI 3.1.x version validation

### Detailed Path Extraction
- ✅ Comprehensive path information extraction
- ✅ Operation details (method, operationId, summary, description)
- ✅ Parameter extraction (name, location, required, schema, examples)
- ✅ Request body details (content types, schemas, required status)
- ✅ Response details (status codes, content types, schemas, headers)
- ✅ Security information per operation
- ✅ Deprecation status tracking
- ✅ Global and operation-specific parameters

### Utility Functions
- ✅ `getOperationsByTag()` - Filter operations by tag
- ✅ `getOperationsByMethod()` - Filter operations by HTTP method
- ✅ `getSchemaByName()` - Get schema by name
- ✅ `getSecuritySchemeByName()` - Get security scheme by name
- ✅ `getPathByOperationId()` - Find path by operation ID
- ✅ `getAllOperationIds()` - Get all operation IDs
- ✅ `getRequiredSchemas()` - Get schemas with required fields
- ✅ `getDeprecatedOperations()` - Get deprecated operations
- ✅ `getDetailedPathInfo()` - Get comprehensive path details
- ✅ `getPathDetailsByPath()` - Get specific path details

### General Features
- ✅ Multiple output formats (pretty, json)
- ✅ File existence validation
- ✅ Usage instructions
- ✅ Error handling and reporting

## Troubleshooting

If you encounter issues:

1. **Build the project first:**
   ```bash
   npm run build
   ```

2. **Check file paths:**
   Ensure the specification files exist in the current directory.

3. **Verify Node.js version:**
   This project requires Node.js with ES modules support.

4. **Check dependencies:**
   ```bash
   npm install
   ```

## Testing Detailed Path Extraction

### Run Detailed Path Examples
```bash
# Run the comprehensive detailed path example
npx ts-node detailed-path-example.ts

# Run the updated main example with path details
npx ts-node example-usage.ts
```

### Expected Output for Detailed Path Extraction
The detailed path extraction should show:
- Complete path information with operations
- Detailed parameter information (name, location, type, constraints)
- Request body details (content types, schemas)
- Response details (status codes, content types, schemas)
- Security requirements per operation
- Deprecation status

### Test Specific Path Details
```bash
# Test specific path extraction
node -e "
import('./build/index.js').then(async ({ analyzeSpec, getPathDetailsByPath }) => {
  const fs = await import('fs');
  const content = fs.readFileSync('sample-openapi.yaml', 'utf8');
  const result = await analyzeSpec(content);
  const petsPath = getPathDetailsByPath(result.uiModel, '/pets');
  console.log('Pets path operations:', petsPath?.operations.length || 0);
});
"
```

## Advanced Testing

For more comprehensive testing, you can:

1. **Create your own specification files** and test them
2. **Modify the sample files** to test different scenarios
3. **Use the programmatic API** in your own applications
4. **Test with various OpenAPI 3.1.0 features**
5. **Test detailed path extraction** with complex API specifications
6. **Validate parameter and response extraction** accuracy

The analyzer is designed to be lightweight and focused on OpenAPI 3.1.x specifications without requiring X-Venture internal packages, while providing comprehensive path detail extraction capabilities.
