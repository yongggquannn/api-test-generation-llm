# XAPI Spec Analyzer (lightweight)

CLI and API to analyze OpenAPI 3.1 specifications without relying on X-Venture internal packages. Provides comprehensive extraction of path details, parameters, responses, and more.

## Install
```bash
npm install
npm run build
```

## Running the Backend API Server

The backend API server provides LLM-powered test generation endpoints for the Angular application.

### Start the Backend Server
```bash
npm run api:server
```

The API server will start on `http://localhost:3001` (or the port specified in your `.env` file).

**Available Endpoints:**
- `GET /health` - Health check
- `GET /api/models` - List available LLM models
- `POST /api/generate-tests` - Generate Jest tests from OpenAPI spec

### Environment Setup
Create a `.env` file in the project root with your Azure OpenAI credentials:

```bash
AZURE_API_KEY=your_azure_openai_api_key
AZURE_ENDPOINT=https://your-resource.openai.azure.com
AZURE_API_VERSION=2024-02-15-preview
AZURE_DEPLOYMENT=your_deployment_name
API_PORT=3001
```

## Running the Angular Application

### Development Mode (Web Browser)
Run the Angular app in development mode with live reload:
```bash
npm run ng:serve
```
The application will be available at `http://localhost:4200/`

**For full functionality, run both servers:**
```bash
# Terminal 1 - Backend API
npm run api:server

# Terminal 2 - Frontend Angular App
npm run ng:serve
```

### Production Build (Angular Only)
Build the Angular app for production:
```bash
npm run ng:build
```
The build artifacts will be stored in the `dist/angular-app/` directory.

### Watch Mode (Development)
Build the Angular app in watch mode for continuous compilation:
```bash
npm run ng:watch
```

### Electron Desktop Application
Build and run the Angular app as an Electron desktop application:
```bash
npm run ng:start
```
This command will:
1. Build the Angular app with base href set to `./`
2. Launch the Electron desktop application

## Run Test Cases
```bash
npm test
```

## Run Jest Runner
```bash
node runner.js
```

## View sample dashboard metrics
```bash
cd dashboard
# View dashboard on localhost:8000
npx http-server -p 8000
```

## CLI
```bash
xapi-analyze path/to/spec.yaml --format json
# Generate Test Categories
node generateCategories.js <openapi-spec-file> <test-file> [output-file]
# Run Jest Runner
node runner.js <test-file> <categorization-file> [test-name-pattern]
```

## CLI Usage Example
For generateCategories example: node generateCategories.js sample-openapi.yaml llm-feature/4.1.test.js 4.1categorizedTests.json
For engine runner example:
1. Test suite: node runner.js llm-feature/4.1.test.js 4.1categorizedTests.json
2. Specific test cases: node runner.js llm-feature/4.1.test.js 4.1categorizedTests.json "should create a new pet|should get pet by ID|should update an existing pet"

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


## Procedure (Development procedure)

We are following feature-based development. To find out more, click [here](https://circleci.com/blog/trunk-vs-feature-based-dev/). Below are the steps on following feature-based development:

1. Check out a **new branch** and name it to what you intend to do, the branch
   name should follow the convention here:
   [link](https://www.conventionalcommits.org/en/v1.0.0/)

   - Category should be one of the, but not limited to, the following:

     - feat: for adding/ refactoring/ removing a feature
     - fix: for fixing a bug
     - chore: for refactoring
     - doc: for readme updates

   - Description should sum up the purpose of the branch. Should be short and
     kebab-cased

     - Example:

       git checkout -b feat/your-feature-name

   - Use one branch per fix/feature
   - Each branch should be small enough, and revertable
   - For branch names with fixes, you can include the clickup id inside, with the convention `fix/[feature-name]`. (E.g. `fix/event-page`)

2. Commit your changes as you develop

   - Please provide a git message that explains what changes have been made

   - Example:

     ```shell
     git commit -m "feat: updates button link to announcement page"
     ```

3. Before pushing, make sure your branch is updated

   - Pull from the development branch

     ```shell
     git checkout development
     git pull
     ```

   - Merge from dev

     ```shell
     git checkout feat/your-feature-name
     git merge development
     ```

4. Push the branch to the remote repo

   - If this is the first time pushing the branch do:

     ```shell
     git push --set-upstream origin YOUR_BRANCH_NAME
     ```

   - For subsequent pushes, do:

     ```shell
     git push
     ```

     or

     ```shell
     git push origin YOUR_BRANCH_NAME
     ```

5. Make a pull request (PR) once your feature is ready for review

   - Create a PR from _source_: YOUR*BRANCH_NAME to destination*: development branch

   - Resolve merge conflicts, if any


   - In the PR, add the following description for these questions:
     - What does this PR do?
     - Why are we doing this?

## Initialise Generation of Test Cases

1. Install Packages

  ```shell
  npm install
  npm run build
  ```

2. Configure Environment

  - Refer to the .env.example file for the API key templates
  - Ensure all required Azure/OpenAI credentials are set

3. Run Testgen File with Model Selection

  Navigate to the `llm-feature` directory and run:

  ```shell
  cd llm-feature
  node testgen.mjs <model>
  ```

  **Available Models:**
  - `4.1` - GPT-4.1
  - `grok` - Grok
  - `mini` - O3-Mini
  - `5` - GPT-5

  **Examples:**
  ```shell
  # Generate test cases using GPT-4.1
  node testgen.mjs 4.1

  # Generate test cases using Grok
  node testgen.mjs grok

  # Generate test cases using O3-Mini
  node testgen.mjs mini

  # Generate test cases using GPT-5
  node testgen.mjs 5
  ```

  - Test cases will be saved to `{modelname}.test.js` in the `llm-feature` directory