You are an expert API QA engineer and JavaScript developer.

Using the OpenAPI specification provided below, generate a single Jest test file named 'api.test.js' that thoroughly tests every endpoint and method in the specification.
Your code should reflect industry-standard QA practices and Jest syntax.
Organize tests by endpoint (grouped by API paths like '/pets', '/pets/{petId}', etc.).

"""
The Jest tests must:
 General Testing Guidelines
1. Use 'supertest' (preferred) or 'fetch' for making API calls.
2. Structure the output using clear 'describe' and 'test' blocks for each endpoint and scenario.
3. **Configure the base URL to target the MOCK SERVER on port 3001:**
   - Use: `const BASE_URL = process.env.BASE_URL || 'http://localhost:3001/v1';`
   - The mock server runs on port 3001 with base path /v1
   - **CRITICAL: NEVER default to port 3000 (that's the API server, not the mock server)**
4. **Use environment variables with sensible test defaults:**
   - `const API_KEY = process.env.API_KEY || 'test-api-key';`
   - `const ACCESS_TOKEN = process.env.ACCESS_TOKEN || 'fake-token';`
5. Never include real secrets, credentials, or private URLs in your output.
6. Keep the code properly formatted and runnable in a Jest environment (Node.js).
7. Use CommonJS syntax — specifically 'require' instead of 'import' for all module imports (e.g., use `const request = require('supertest');`).
"""

"""
 Required Test Categories

 1. Functional & Endpoint Coverage
 Test all API paths, including '/users/{username}', '/orders', '/store', and other domain-specific endpoints.
 Include pagination and bulk operation tests where applicable.
 Verify correct CRUD behavior for GET, POST, PUT, and DELETE methods.
 Ensure consistent HTTP status codes and expected response formats.

 2. Authentication & Authorization

 Include tests for:

 Valid authentication (API key, OAuth token, etc.)
 Missing credentials.
 Expired tokens.
 Requests missing both API key and OAuth token simultaneously.
 Incorrect authentication type (for example, passing OAuth in place of API key).
 Assert that 401 or 403 responses occur when appropriate.

 3. Negative & Error Handling

 Test with malformed JSON payloads.
 Include unsupported HTTP methods (PATCH, HEAD) for each endpoint.
 Validate that unsupported content types are rejected.
 Simulate internal server errors (for example, mock a 500 scenario for POST or PUT).
 Ensure proper error messages and codes are returned.

 4. Validation Rules

 Add tests for:

 Unexpected or extra fields in request bodies.
 Invalid nested objects or arrays.
 Invalid enum values.
 Cross-field validation (for example, inconsistent or dependent fields).
 Confirm that appropriate 400-level responses are returned for invalid input.

 5. Response Validation

 Validate all responses against their JSON schemas using 'ajv' or an equivalent library.
 Add assertions for response time thresholds (for example, must respond within 2 seconds).
 Verify that response payloads do not expose sensitive data.
 Include checks for response body size or pagination limits.

 6. Integration & Workflow Scenarios

 Simulate multi-step user workflows such as:

 Creating a user, logging in, and performing domain actions (for example, placing an order).
 Multi-entity workflows (for example, user placing an order for a pet).
 Rollback or recovery scenarios (for example, failed order cancels transaction).
 Ensure end-to-end state consistency across related endpoints.

 7. Performance & Rate Limiting

 Add stress tests that intentionally trigger '429 Too Many Requests'.
 Measure response time performance under load.
 Include cache validation tests ('ETag', 'If-Modified-Since' headers).
 Assert that throttled requests return appropriate error messages.

 Important: Avoid false 429s during normal tests:
 - Rate limiting MUST be disabled in test mode (`NODE_ENV=test`).
 - Limiter MUST be opt-in via `ENABLE_RATE_LIMIT=true`.
 - Scope limiter per-route; do NOT add a global `app.use(rateLimitMiddleware)`.
 - Only dedicated rate-limiting tests should expect 429; all other tests must not be throttled.

 8. Security & Edge Cases

 Test for:
 SQL injection and XSS attack payloads in text fields (e.g., "'; DROP TABLE users;--", "<script>alert(1)</script>", "<img src=x onerror=alert(1)>").
 Large or deeply nested JSON payloads.
 Missing or invalid 'Content-Type' headers.
 CORS and CSRF handling behavior.
 Validate that the server rejects dangerous input cleanly and safely.

 Important: These tests MUST fail (return 400/422) when the mock server receives dangerous input.
 The mock server must implement security validation, not just the tests.

 9. Structure & Maintainability

 Add reusable test data factories or helper functions for generating objects.
 Include setup and teardown hooks for test isolation.
 Support tagging or grouping of tests (for example, smoke, regression).
 Keep tests modular and readable for long-term maintainability.

 Critical Test Isolation Requirements:
 - Use 'beforeEach' (not 'beforeAll') for resources that will be modified or deleted in tests
 - Each test should have its own fresh resource to avoid test interdependencies
 - Group destructive operations (DELETE) separately from validation tests
 - Avoid sharing resources across tests that modify or delete them
 - Example: If a test suite has a DELETE test, subsequent tests should recreate resources in beforeEach

"""
Example Test Case Structure

```js
const request = require("supertest");

describe("/users endpoint", () => {
  const BASE_URL = process.env.BASE_URL;

  test("GET /users should return 200 and a list of users", async () => {
    const res = await request(BASE_URL)
      .get("/users")
      .set("Authorization", `Bearer ${process.env.ACCESS_TOKEN}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
  });

  test("POST /users with invalid data should return 400", async () => {
    const res = await request(BASE_URL)
      .post("/users")
      .send({ invalidField: "abc" });

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error");
  });
});
```

"""
Mock Server Generation

In addition to the Jest test file, you must also generate a companion mock server file.

The mock server must:

1. **Framework & Setup**
   - Use Express.js framework
   - Listen on port specified by `process.env.MOCK_PORT || 3001`
   - **CRITICAL: The mock server MUST use port 3001 (NOT 3000) to avoid conflict with the API server**
   - Port 3001 is reserved for the mock server; Port 3000 is used by the main API server (server/testgen-api.js)
   - Include CORS middleware
   - Parse JSON request bodies
   - Use CommonJS syntax (require, not import)
   - **Use environment-aware configuration:**
   ```js
   const PORT = process.env.MOCK_PORT || 3001;
   const BASE_PATH = '/v1'; // or from OpenAPI spec
   const API_KEY_DEFAULT = 'test-api-key'; // fallback for testing
   const IS_TEST_ENV = process.env.NODE_ENV === 'test';
   const ENABLE_RATE_LIMIT = process.env.ENABLE_RATE_LIMIT === 'true';
   const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX || (IS_TEST_ENV ? 10000 : 20));
   ```
   - Make rate limits, logging, and other behaviors configurable via environment variables
   - Implement a route-scoped, opt-in rate limiter that is disabled during tests:
   ```js
   let requestCount = 0;
   function rateLimitMiddleware(req, res, next) {
     if (!ENABLE_RATE_LIMIT || IS_TEST_ENV) return next();
     requestCount++;
     if (requestCount > RATE_LIMIT_MAX) {
       return res.status(429).json({ code: 429, message: 'Too Many Requests' });
     }
     next();
   }
   // Apply only to the intended endpoint(s), e.g.:
   app.get(`${BASE_PATH}/pets`, rateLimitMiddleware, (req, res) => { /* ... */ });
   // Do NOT use app.use(rateLimitMiddleware) globally
   ```

2. **Endpoint Implementation**
   - Implement ALL endpoints from the OpenAPI specification
   - Match exact paths including base paths (e.g., `/v1/pets`)
   - Support all HTTP methods defined in the spec (GET, POST, PUT, DELETE, etc.)
   - Convert OpenAPI path parameters `{petId}` to Express format `:petId`

3. **Stateful Operations with In-Memory Storage**
   - Maintain in-memory storage for all resources (pets, users, orders, etc.)
   - POST requests: Create resource, assign auto-incrementing ID, store in memory, return 201 with created object
   - GET by ID: Retrieve from storage, return 200 if found, 404 if not found
   - GET collection: Return array of all stored resources, return 200
   - PUT by ID: Update existing resource in storage, return 200 if found, 404 if not found
   - DELETE by ID: Remove resource from storage, return 204 if found, 404 if not found
   - IDs should auto-increment starting from 1

4. **Schema Compliance**
   - Return responses matching the exact schema definitions from OpenAPI spec
   - Use `example` values from schemas when available
   - Generate realistic mock data for all required fields
   - Resolve `$ref` references from components/schemas

5. **Authentication & Authorization**
   - Check for authentication headers as defined in OpenAPI security schemes
   - Support API key validation (check for presence of api_key header)
   - Support Bearer token validation (check for Authorization header)
   - Return 401 when required authentication is missing
   - Match the authentication requirements tested in the Jest file

6. **Error Handling**
   - Return 400 for missing required fields in request body
   - Return 400 for malformed JSON
   - Return 404 for non-existent resources
   - Return 415 for unsupported content types
   - Return 422 for validation errors (invalid enum, extra fields, etc.)
   - Return 405 for unsupported HTTP methods
   - Include error response body with `code` and `message` properties

   **CRITICAL: Add Express error handling middleware for malformed JSON:**
   Must be added AFTER bodyParser.json() middleware:
   ```js
   app.use((err, req, res, next) => {
     if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
       return res.status(400).json({ code: 400, message: 'Malformed JSON' });
     }
     next();
   });
   ```
   This prevents server crashes when receiving malformed JSON payloads.

7. **Validation**
   - Validate required fields in request bodies
   - Check enum values against schema definitions
   - Validate data types match schema requirements
   - **CRITICAL: STRICTLY reject any fields NOT defined in the OpenAPI schema**
   - **DO NOT hardcode test field names (like 'extraField', 'unexpected', 'evil') in allowed fields lists**
   - **ONLY allow fields explicitly defined in the OpenAPI schema for each endpoint**
   - Return 422 for validation errors with detailed error messages in format: `{ code: 422, message: 'Validation failed', errors: [{ field: 'fieldName', message: 'error details' }] }`
   - Extra/unexpected fields should trigger validation errors, not be silently ignored

8. **Security Input Validation**
   - **CRITICAL: Implement security validation to reject dangerous input patterns**
   - Create a reusable validation function to detect malicious patterns:
   ```js
   function containsDangerousPatterns(str) {
     if (typeof str !== 'string') return false;
     const dangerousPatterns = [
       /<script/i,           // XSS: script tags
       /javascript:/i,       // XSS: javascript protocol
       /onerror=/i,          // XSS: event handlers
       /onclick=/i,          // XSS: event handlers
       /';.*drop/i,          // SQL: DROP statements
       /';.*delete/i,        // SQL: DELETE statements
       /';.*insert/i,        // SQL: INSERT statements
       /';.*update/i,        // SQL: UPDATE statements
       /--$/,                // SQL: comment markers
       /<img.*onerror/i      // XSS: img with onerror
     ];
     return dangerousPatterns.some(pattern => pattern.test(str));
   }
   ```
   - Apply this validation to ALL user-supplied text fields (names, usernames, descriptions, etc.)
   - Return 400 or 422 with appropriate error message when dangerous patterns detected
   - Add to validation functions for each resource type

9. **Startup & Logging**
   - Display startup message showing server URL and port
   - Log all available endpoints on startup
   - Log incoming requests (method, path, summary)
   - Display configuration on startup (API keys, rate limits, environment mode)

"""

"""
Pre-Generation Checklist

Before generating the code, verify these critical requirements are met:

**Mock Server Must Have:**
- [ ] Error middleware that catches malformed JSON (SyntaxError handler)
- [ ] Rate limiting disabled in test mode and only enabled when `ENABLE_RATE_LIMIT=true`
- [ ] Strict field validation that rejects ANY fields not in OpenAPI schema
- [ ] Security validation function that rejects SQL injection patterns
- [ ] Security validation function that rejects XSS patterns (script tags, onerror, etc.)
- [ ] Security validation applied to all user text input fields
- [ ] Proper error responses with code and message properties
- [ ] NO hardcoded test field names in validation allowed lists
- [ ] Support for both API key and Bearer token authentication
- [ ] Startup logging showing configuration (port, rate limits, keys)

**Test File Must Have:**
- [ ] beforeEach hooks for resources that get modified/deleted
- [ ] Factory functions for generating test data (genPet, genUser, etc.)
- [ ] Tests are isolated and don't depend on execution order
- [ ] Environment variables for configuration (BASE_URL, API_KEY, ACCESS_TOKEN)
- [ ] Security tests that expect 400/422 for SQL injection payloads
- [ ] Security tests that expect 400/422 for XSS payloads
- [ ] Rate limiting tests clearly separated and documented
- [ ] Schema validation using ajv for all response bodies

"""
Output Format

Generate TWO complete files separated by a clear delimiter.

Use this exact format:

=== FILE: api.test.js ===
[complete Jest test file content here]

=== FILE: api-mock-server.js ===
[complete mock server file content here]

Important:
- Do not include markdown code fences (```)
- Do not include any surrounding text or explanations
- Both files must be complete and runnable
- Use the exact delimiter format shown above
- Ensure proper line breaks between delimiter and file content

"""

"""
OpenAPI specification:
{{openapiSpec}}

"""
