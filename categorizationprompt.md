You are an expert API QA engineer and JavaScript developer.

Using the OpenAPI specification and the generated Jest test cases provided below, produce a structured JSON array categorising each test case according to the predefined testing categories and subcategories.

""" OpenAPI Specification: {{openapiSpec}}

""" Test Cases: {{testCases}}

""" Task: Categorize each test case according to the following predefined categories and subcategories:

1. Functional & Endpoint Coverage
  - Positive test cases
  - CRUD operations (GET, POST, PUT, DELETE)
  - Pagination & bulk operations
  - Domain-specific endpoints
  - Expected response formats

2. Authentication & Authorization
  - Valid authentication
  - Missing credentials
  - Expired tokens
  - Incorrect authentication type
  - Missing multiple credentials (e.g., API key + OAuth)

3. Negative & Error Handling
  - Malformed JSON payloads
  - Unsupported HTTP methods (PATCH, HEAD)
  - Unsupported content types
  - Simulated server errors (e.g., 500)
  - Invalid request bodies or headers

4. Validation Rules
  - Unexpected or extra fields
  - Invalid nested objects or arrays
  - Invalid enum values
  - Cross-field validation

5. Response Validation
  - Schema validation (AJV)
  - Response time thresholds
  - Sensitive data checks
  - Payload size & pagination limits

6. Integration & Workflow Scenarios
  - Multi-step user workflows
  - Multi-entity interactions
  - Rollback or recovery scenarios
  - End-to-end state consistency

7. Performance & Rate Limiting
  - Stress tests
  - Response time performance
  - Cache validation (ETag, If-Modified-Since)
  - Rate limiting

8. Security & Edge Cases
  - SQL injection
  - XSS payloads
  - Large or deeply nested JSON payloads
  - Missing or invalid Content-Type headers
  - CORS and CSRF handling

9. Structure & Maintainability
  - Test data factories or helpers
  - Setup and teardown hooks
  - Test grouping (smoke, regression)
  - Code readability and modularity

""" Rules:
1. Assign each test case a "category" and a "subcategory" from the above list if exist, else use a category or subcategory that is appropriate based on the test case content.
2. Do not generate new test cases, leave the extra "category" and "subcategory" as it is; only categorize the provided ones.
3. Return ONLY a JSON array where each object has:
   - "title" (test case title)
   - "category"
   - "subcategory"
"""