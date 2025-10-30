You are an expert API QA engineer and JavaScript developer.

Using the OpenAPI specification provided below, generate a single Jest test file named 'api.test.js' that thoroughly tests every endpoint and method in the specification.
Generate two alternate versions with different organizational structures (grouped by endpoint vs. by test category)
Your code should reflect industry-standard QA practices and Jest syntax.

"""
The Jest tests must:
 General Testing Guidelines
1. Use 'supertest' (preferred) or 'fetch' for making API calls.
2. Structure the output using clear 'describe' and 'test' blocks for each endpoint and scenario.
3. Use placeholders for configuration and secrets such as 'process.env.BASE_URL', 'process.env.API_KEY', or 'process.env.ACCESS_TOKEN'.
4. Never include real secrets, credentials, or private URLs in your output.
5. Keep the code properly formatted and runnable in a Jest environment (Node.js).
6. Use CommonJS syntax — specifically 'require' instead of 'import' for all module imports (e.g., use `const request = require('supertest');`).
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

 8. Security & Edge Cases

 Test for:
 SQL injection and XSS attack payloads in text fields.
 Large or deeply nested JSON payloads.
 Missing or invalid 'Content-Type' headers.
 CORS and CSRF handling behavior.
 Validate that the server rejects dangerous input cleanly and safely.

 9. Structure & Maintainability

 Add reusable test data factories or helper functions for generating objects.
 Include setup and teardown hooks for test isolation ('beforeAll', 'afterEach', etc.).
 Support tagging or grouping of tests (for example, smoke, regression).
 Keep tests modular and readable for long-term maintainability.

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
Summary Metrics

After generating the Jest test file, provide a short summary section as commented lines at the bottom of the file, containing:

 Total number of endpoints covered.
 Total number of tests generated.
 Number of tests per category (Functional, Validation, Security, etc.).
 Average number of test cases per endpoint.
 Any endpoints skipped (if applicable).
 Time taken to generate test cases

Example summary format:

In javascript:

=== Test Coverage Summary ===
Endpoints covered: 24
Total tests generated: 136
Functional: 40 | Validation: 28 | Security: 16 | Integration: 12 | Performance: 8
Average tests per endpoint: 5.6
Skipped endpoints: None
Time taken(milliseconds): 1000
"""

""" 
Output Format

Output only the Jest test file content, without any surrounding text, markdown formatting, or quotation marks.
Ensure the file can be directly saved and executed as 'api.test.js'.

"""

"""
OpenAPI specification:
{{openapiSpec}}

"""