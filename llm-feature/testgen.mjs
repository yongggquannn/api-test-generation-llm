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

// TODO: To integrate into their blob storage after building E2E MVP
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

// Model configurations
const modelConfigs = {
  '4.1': {
    name: 'GPT-4.1',
    outputFile: '4.1.test.js',
    temperature: 0.3,
    initClient: () => new AzureOpenAI({
      apiKey: process.env.AZURE_API_KEY,
      apiVersion: process.env.AZURE_API_VERSION,
      azureEndpoint: process.env.AZURE_ENDPOINT
    })
  },
  'grok': {
    name: 'Grok',
    outputFile: 'grok.test.js',
    temperature: 0.3,
    initClient: () => new OpenAI({
      apiKey: process.env.AZURE_API_KEY,
      baseURL: process.env.AZURE_ENDPOINT
    })
  },
  'mini': {
    name: 'O3-Mini',
    outputFile: 'mini.test.js',
    temperature: 0.3,
    initClient: () => new OpenAI({
      apiKey: process.env.AZURE_API_KEY,
      baseURL: `${process.env.AZURE_ENDPOINT}/openai/deployments/${process.env.AZURE_DEPLOYMENT}`,
      defaultQuery: { "api-version": process.env.AZURE_API_VERSION },
      defaultHeaders: { "api-key": process.env.AZURE_API_KEY }
    })
  },
  '5': {
    name: 'GPT-5',
    outputFile: '5.test.js',
    temperature: 0.3,
    initClient: () => new OpenAI({
      apiKey: process.env.AZURE_API_KEY,
      baseURL: `${process.env.AZURE_ENDPOINT}/openai/deployments/${process.env.AZURE_DEPLOYMENT}`,
      defaultQuery: { "api-version": process.env.AZURE_API_VERSION },
      defaultHeaders: { "api-key": process.env.AZURE_API_KEY }
    })
  }
};

async function generateJestTests(openapiSpec, client, temperature) {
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

  const requestOptions = {
    model: process.env.AZURE_DEPLOYMENT,
    messages: [
      { role: "system", content: "You are a helpful QA assistant." },
      { role: "user", content: prompt }
    ]
  };

  // Only add temperature if it's defined
  if (temperature !== undefined) {
    requestOptions.temperature = temperature;
  }

  const response = await client.chat.completions.create(requestOptions);
  return response.choices[0].message.content;
}

async function main() {
  // Selecting model based on args
  const args = process.argv.slice(2);
  let selectedModel = args[0];

  // If no argument provided, show usage
  if (!selectedModel) {
    console.log("Usage: node testgen.js <model>");
    console.log("\nAvailable models:");
    Object.keys(modelConfigs).forEach(key => {
      console.log(`  ${key} - ${modelConfigs[key].name}`);
    });
    process.exit(1);
  }

  // Remove -- prefix if present
  selectedModel = selectedModel.replace(/^--/, '');

  // Validate model selection
  if (!modelConfigs[selectedModel]) {
    console.error(`Error: Unknown model '${selectedModel}'`);
    console.log("\nAvailable models:");
    Object.keys(modelConfigs).forEach(key => {
      console.log(`  ${key} - ${modelConfigs[key].name}`);
    });
    process.exit(1);
  }

  const config = modelConfigs[selectedModel];
  const specPath = path.resolve("../sample-openapi.yaml");
  const outputPath = path.resolve(config.outputFile);

  console.log(`\nUsing model: ${config.name}`);
  console.log(`Output file: ${config.outputFile}\n`);

  // Initialize the appropriate client
  const client = config.initClient();

  // Read OpenAPI spec
  const specText = fs.readFileSync(specPath, "utf-8");

  console.log("Generating Jest test file..");
  let jestTests = await generateJestTests(specText, client, config.temperature);

  // Remove markdown code fences
  jestTests = jestTests.replace(/^```(?:javascript|js)?\s*\n?/, '').replace(/\n?```\s*$/, '');

  fs.writeFileSync(outputPath, jestTests, "utf-8");
  console.log(`\nJest tests saved to ${outputPath}`);
  // Uncomment to upload to Azure Blob
  // await uploadToAzureBlob(outputPath, "api.test.js");
}

main().catch(err => {
  console.error("Error generating Jest tests:", err);
});
