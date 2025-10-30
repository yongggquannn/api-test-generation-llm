const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const OpenAI = require('openai').default;
const { BlobServiceClient } = require('@azure/storage-blob');

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.API_PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Initialize Azure Blob Storage client
const blobServiceClient = new BlobServiceClient(
  `${process.env.AZURE_BLOB_URL}${process.env.AZURE_BLOB_TOKEN}`
);

// Validate model configuration
function validateModelConfig(modelId) {
  const requiredVars = {
    'gpt-4.1': ['GPT41_API_KEY', 'GPT41_ENDPOINT', 'GPT41_DEPLOYMENT', 'GPT41_API_VERSION'],
    'gpt-5': ['GPT5_API_KEY', 'GPT5_ENDPOINT', 'GPT5_DEPLOYMENT', 'GPT5_API_VERSION'],
    'grok': ['GROK_API_KEY', 'GROK_ENDPOINT', 'GROK_DEPLOYMENT'],
    'o3-mini': ['MINI_API_KEY', 'MINI_ENDPOINT', 'MINI_DEPLOYMENT', 'MINI_API_VERSION']
  };

  const missing = requiredVars[modelId].filter(v => !process.env[v]);
  return missing.length === 0;
}

// Model configurations with model-specific environment variables
const modelConfigs = {
  // TODO: Figure out why gpt 4.1 is not working
  'gpt-4.1': {
    name: 'GPT-4.1',
    deployment: process.env.GPT41_DEPLOYMENT,
    initClient: () => new OpenAI({
        apiKey: process.env.GPT41_API_KEY,
        baseURL: `${process.env.GPT41_ENDPOINT}/openai/deployments/${process.env.MINI_DEPLOYMENT}`,
        defaultQuery: { "api-version": process.env.GPT41_API_VERSION },
        defaultHeaders: { "api-key": process.env.GPT41_API_KEY }
    })

  },
  'grok': {
    name: 'Grok',
    temperature: 0.3,
    deployment: process.env.GROK_DEPLOYMENT,
    initClient: () => new OpenAI({
      apiKey: process.env.GROK_API_KEY,
      baseURL: process.env.GROK_ENDPOINT
    })
  },
  'o3-mini': {
    name: 'O3-Mini',
    deployment: process.env.MINI_DEPLOYMENT,
    initClient: () => new OpenAI({
      apiKey: process.env.MINI_API_KEY,
      baseURL: `${process.env.MINI_ENDPOINT}/openai/deployments/${process.env.MINI_DEPLOYMENT}`,
      defaultQuery: { "api-version": process.env.MINI_API_VERSION },
      defaultHeaders: { "api-key": process.env.MINI_API_KEY }
    })
  },
  'gpt-5': {
    name: 'GPT-5',
    temperature: 0.3,
    deployment: process.env.GPT5_DEPLOYMENT,
    initClient: () => new OpenAI({
      apiKey: process.env.GPT5_API_KEY,
      baseURL: `${process.env.GPT5_ENDPOINT}/openai/deployments/${process.env.GPT5_DEPLOYMENT}`,
      defaultQuery: { "api-version": process.env.GPT5_API_VERSION },
      defaultHeaders: { "api-key": process.env.GPT5_API_KEY }
    })
  }
};

// Function to upload to Azure Blob Storage
async function uploadToAzureBlob(content, fileName) {
  try {
    const containerName = process.env.AZURE_BLOB_URL.split("/").pop();
    const containerClient = blobServiceClient.getContainerClient(containerName);

    const folderName = "testcases";
    const blobName = `${folderName}/${fileName}`;

    const blockBlobClient = containerClient.getBlockBlobClient(blobName);
    const buffer = Buffer.from(content, 'utf-8');

    await blockBlobClient.upload(buffer, buffer.length, {
      blobHTTPHeaders: { blobContentType: "text/javascript" }
    });

    return blockBlobClient.url;
  } catch (error) {
    console.error("Error uploading to Azure Blob:", error.message);
    throw error;
  }
}

// Function to generate Jest tests
async function generateJestTests(openapiSpec, client, config) {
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
    model: config.deployment,
    messages: [
      { role: "system", content: "You are a helpful QA assistant." },
      { role: "user", content: prompt }
    ]
  };

  // Only add temperature if it's defined
  if (config.temperature !== undefined) {
    requestOptions.temperature = config.temperature;
  }

  const response = await client.chat.completions.create(requestOptions);
  return response.choices[0].message.content;
}

// API Routes

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'Test Generation API is running' });
});

// Get available models (only return properly configured models)
app.get('/api/models', (req, res) => {
  const models = Object.keys(modelConfigs)
    .filter(key => validateModelConfig(key))
    .map(key => ({
      id: key,
      name: modelConfigs[key].name,
      temperature: modelConfigs[key].temperature
    }));

  res.json({ models });
});

// Generate test file
app.post('/api/generate-tests', async (req, res) => {
  try {
    const { openapiSpec, modelId, uploadToBlob = false } = req.body;

    // Validate request
    if (!openapiSpec) {
      return res.status(400).json({ error: 'OpenAPI specification is required' });
    }

    if (!modelId || !modelConfigs[modelId]) {
      return res.status(400).json({ error: 'Invalid or missing model ID' });
    }

    const config = modelConfigs[modelId];
    console.log(`Generating tests using model: ${config.name}`);

    // Initialize the appropriate client
    const client = config.initClient();

    // Convert openapiSpec to string if it's an object
    const specText = typeof openapiSpec === 'object'
      ? JSON.stringify(openapiSpec, null, 2)
      : openapiSpec;

    // Generate tests
    let jestTests = await generateJestTests(specText, client, config);

    // Remove markdown code fences if present
    jestTests = jestTests.replace(/^```(?:javascript|js)?\s*\n?/, '').replace(/\n?```\s*$/, '');

    // Upload to Azure Blob if requested
    let blobUrl = null;
    if (uploadToBlob) {
      const fileName = `api-${Date.now()}.test.js`;
      blobUrl = await uploadToAzureBlob(jestTests, fileName);
      console.log(`Uploaded to Azure Blob: ${blobUrl}`);
    }

    res.json({
      success: true,
      testFile: jestTests,
      model: config.name,
      blobUrl
    });

  } catch (error) {
    console.error('Error generating tests:', error);
    res.status(500).json({
      error: 'Failed to generate tests',
      message: error.message
    });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`✅ Test Generation API server running on http://localhost:${PORT}`);
  console.log(`${'='.repeat(60)}\n`);

  // Check and display which models are available
  const availableModels = Object.entries(modelConfigs)
    .filter(([id, config]) => validateModelConfig(id))
    .map(([id, config]) => ({ id, name: config.name }));

  const unavailableModels = Object.entries(modelConfigs)
    .filter(([id, config]) => !validateModelConfig(id))
    .map(([id, config]) => ({ id, name: config.name }));

  if (availableModels.length > 0) {
    console.log('✅ Available models:');
    availableModels.forEach(m => console.log(`   - ${m.name} (${m.id})`));
  }

  if (unavailableModels.length > 0) {
    console.log('\n⚠️  Unavailable models (missing configuration):');
    unavailableModels.forEach(m => console.log(`   - ${m.name} (${m.id})`));
  }

  console.log(`\n${'='.repeat(60)}\n`);
});

module.exports = app;
