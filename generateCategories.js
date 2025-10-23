const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");
const OpenAI = require("openai");
const { BlobServiceClient } = require("@azure/storage-blob");

dotenv.config();

const client = new OpenAI({
  apiKey: process.env.AZURE_OPENAI_KEY,
  baseURL: `${process.env.AZURE_OPENAI_ENDPOINT}/openai/deployments/${process.env.AZURE_OPENAI_DEPLOYMENT}`,
  defaultQuery: { "api-version": process.env.AZURE_OPENAI_API_VERSION },
  defaultHeaders: { "api-key": process.env.AZURE_OPENAI_KEY }
});

const blobServiceClient = new BlobServiceClient(
  `${process.env.AZURE_BLOB_SAS_URL}${process.env.AZURE_BLOB_SAS_TOKEN}`
);

async function uploadToAzureBlob(filePath, fileName) {
  try {
    const containerName = process.env.AZURE_BLOB_SAS_URL.split("/").pop();
    const containerClient = blobServiceClient.getContainerClient(containerName);

    const folderName = "categorisationoutput"; 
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

async function generateCategories(openapiSpec, testCases) {
  const prompt = `
You are an expert API QA engineer and JavaScript developer.

Using the OpenAPI specification and the generated Jest test cases provided below, produce a structured JSON array categorising each test case according to the predefined testing categories and subcategories.

Inputs:
OpenAPI Specification:
${openapiSpec}

Test Cases:
${testCases}

Task:
Categorize each test case according to the following predefined categories and subcategories:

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

Rules:
1. Assign each test case a "category" and a "subcategory" from the above list if exist, else use a category or subcategory that is appropriate based on the test case content.
2. Do not generate new test cases, leave the extra "category" and "subcategory" as it is; only categorize the provided ones.
3. Return ONLY a JSON array where each object has:
   - "title" (test case title)
   - "category"
   - "subcategory"
`;

  const response = await client.chat.completions.create({
    model: process.env.AZURE_OPENAI_DEPLOYMENT,
    messages: [
      { role: "system", content: "You are a helpful QA assistant." },
      { role: "user", content: prompt }
    ],
    temperature: 0.3
  });

  return response.choices[0].message.content;
}

async function main() {
  const specPath = path.resolve("sample-openapi.yaml");
  const testsPath = path.resolve("llm-feature/api.test.js");
  const outputPath = path.resolve("categorizedTests.json");

  const openapiSpec = fs.readFileSync(specPath, "utf8");
  const testCases = fs.readFileSync(testsPath, "utf8");

  console.log("Generating categorized test cases...");
  const categoriesJson = await generateCategories(openapiSpec, testCases);

  fs.writeFileSync(outputPath, categoriesJson, "utf8");
  console.log(`Categorized test cases saved to ${outputPath}`);

  await uploadToAzureBlob(outputPath, "categorizedTests.json");
}

main().catch(err => {
  console.error("Error generating categories:", err);
});
