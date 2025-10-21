import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import OpenAI, { AzureOpenAI } from "openai";
import { BlobServiceClient } from "@azure/storage-blob";


// Load environment variables
dotenv.config({ path: "../.env"});

const blobServiceClient = new BlobServiceClient(
  `${process.env.AZURE_BLOB_URL}${process.env.AZURE_BLOB_TOKEN}`
);

async function uploadToAzureBlob(filePath, fileName) {
  try {
    const containerName = process.env.AZURE_BLOB_URL.split("/").pop();
    const containerClient = blobServiceClient.getContainerClient(containerName);

    const folderName = "testcases"; 
    const blobName = `${folderName}/${fileName}`;

    const blockBlobClient = containerClient.getBlockBlobClient(blobName);
    const fileData = fs.readFileSync(filePath);

    await blockBlobClient.upload(fileData, fileData.length, {
      blobHTTPHeaders: {blobContentType: "application/json"}
    });

    console.log(`Uploaded to Azure Blob: ${blockBlobClient.url}`);
  } catch (error) {
    console.error("Error uploading to Azure Blob:", error.message);
  }
}


// Initialize OpenAI client for gpt 5
const chatClient = new OpenAI({
  apiKey: process.env.CHAT_OPENAI_KEY,
  baseURL : `${process.env.CHAT_OPENAI_ENDPOINT}/openai/deployments/${process.env.CHAT_OPENAI_DEPLOYMENT}`,
  defaultQuery : { "api-version": process.env.CHAT_OPENAI_API_VERSION },
  defaultHeaders : { "api-key": process.env.CHAT_OPENAI_KEY }
});



async function generateJestTests(openapiSpec) {
  const prompt = `
You are an expert API QA engineer and JavaScript developer.

Using the OpenAPI specification provided below, generate a single Jest test file named 'api.test.js' that thoroughly tests every endpoint and method in the specification.

The Jest tests must:
 General Testing Guidelines
1. Use 'supertest' (preferred) or 'fetch' for making API calls.
2. Structure the output using clear 'describe' and 'test' blocks for each endpoint and scenario.
3. Use placeholders for configuration and secrets such as 'process.env.BASE_URL', 'process.env.API_KEY', or 'process.env.ACCESS_TOKEN'.
4. Never include real secrets, credentials, or private URLs in your output.
5. Keep the code properly formatted and runnable in a Jest environment (Node.js).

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

 Summary Metrics

After generating the Jest test file, provide a short summary section as commented lines at the bottom of the file, containing:

 Total number of endpoints covered.
 Total number of tests generated.
 Number of tests per category (Functional, Validation, Security, etc.).
 Average number of test cases per endpoint.
 Any endpoints skipped (if applicable).

Example summary format:

In javascript:

=== Test Coverage Summary ===
Endpoints covered: 24
Total tests generated: 136
Functional: 40 | Validation: 28 | Security: 16 | Integration: 12 | Performance: 8
Average tests per endpoint: 5.6
Skipped endpoints: None

Output Format

Output only the Jest test file content, without any surrounding text, markdown formatting, or quotation marks.
Ensure the file can be directly saved and executed as 'api.test.js'.


OpenAPI specification:
${openapiSpec}
`;

  const response = await chatClient.chat.completions.create({
    model: process.env.CHAT_OPENAI_DEPLOYMENT,
    messages: [
      { role: "system", content: "You are a helpful QA assistant." },
      { role: "user", content: prompt }
    ],
    temperature: 0.3
  });

  return response.choices[0].message.content;
}

async function main() {
  const specPath = path.resolve("../sample-openapi.yaml");   // Input OpenAPI spec
  const outputPath = path.resolve("5.test.js"); // Output Jest test file

  const specText = fs.readFileSync(specPath, "utf-8");

  console.log("Generating Jest test file..");
  const jestTests = await generateJestTests(specText);

  fs.writeFileSync(outputPath, jestTests, "utf-8");
  console.log(`\n Jest tests saved to ${outputPath}`);

 // await uploadToAzureBlob(outputPath, "api.test.js")
}

main().catch(err => {
  console.error("Error generating Jest tests:", err);
});
