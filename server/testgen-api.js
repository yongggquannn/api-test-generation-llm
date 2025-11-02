const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const fs = require('fs');
const path = require('path');
const OpenAI = require('openai').default;
const { BlobServiceClient } = require('@azure/storage-blob');

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.API_PORT || 3000;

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
  'gpt-4.1': {
    name: 'GPT-4.1',
    deployment: process.env.GPT41_DEPLOYMENT,
    initClient: () => new OpenAI({
      apiKey: process.env.GPT41_API_KEY,
      baseURL: `${process.env.GPT41_ENDPOINT}/openai/deployments/${process.env.GPT41_DEPLOYMENT}`,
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

// Function to parse multi-file LLM response
function parseMultiFileResponse(llmOutput) {
  const files = {
    testFile: null,
    mockServerFile: null
  };

  // Define file delimiters
  const testFileDelimiter = '=== FILE: api.test.js ===';
  const mockServerDelimiter = '=== FILE: api-mock-server.js ===';

  // Remove markdown code fences if present
  let cleanedOutput = llmOutput.replace(/^```(?:javascript|js)?\s*\n?/, '').replace(/\n?```\s*$/, '');

  // Check if output contains both file delimiters
  const hasTestDelimiter = cleanedOutput.includes(testFileDelimiter);
  const hasMockDelimiter = cleanedOutput.includes(mockServerDelimiter);

  if (hasTestDelimiter && hasMockDelimiter) {
    // Split by delimiters
    const testStart = cleanedOutput.indexOf(testFileDelimiter) + testFileDelimiter.length;
    const mockStart = cleanedOutput.indexOf(mockServerDelimiter);
    const mockContentStart = mockStart + mockServerDelimiter.length;

    files.testFile = cleanedOutput.substring(testStart, mockStart).trim();
    files.mockServerFile = cleanedOutput.substring(mockContentStart).trim();
  } else {
    // Fallback: treat entire output as test file only
    console.warn('Warning: LLM output does not contain expected file delimiters. Returning as single test file.');
    files.testFile = cleanedOutput;
    files.mockServerFile = null;
  }

  return files;
}

// Function to generate Jest tests
async function generateJestTests(openapiSpec, client, config) {
  // Read prompt from external file
  const promptPath = path.join(__dirname, '..', 'llm-feature', 'prompt.md');
  let promptTemplate;

  try {
    promptTemplate = fs.readFileSync(promptPath, 'utf8');
  } catch (error) {
    console.error(`Error reading prompt file: ${error.message}`);
    throw new Error(`Failed to load prompt template from ${promptPath}`);
  }

  // Replace placeholder with actual OpenAPI spec
  const prompt = promptTemplate.replace('{{openapiSpec}}', openapiSpec);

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
    const { openapiSpec, modelId } = req.body;

    // Validate request
    if (!openapiSpec) {
      return res.status(400).json({ error: 'OpenAPI specification is required' });
    }

    if (!modelId || !modelConfigs[modelId]) {
      return res.status(400).json({ error: 'Invalid or missing model ID' });
    }

    const config = modelConfigs[modelId];
    console.log(`Generating tests and mock server using model: ${config.name}`);

    // Initialize the appropriate client
    const client = config.initClient();

    // Convert openapiSpec to string if it's an object
    const specText = typeof openapiSpec === 'object'
      ? JSON.stringify(openapiSpec, null, 2)
      : openapiSpec;

    // Generate tests and mock server
    const llmOutput = await generateJestTests(specText, client, config);

    // Parse the multi-file response
    const files = parseMultiFileResponse(llmOutput);

    // Log parsing result
    if (files.mockServerFile) {
      console.log('✅ Successfully parsed both test file and mock server file');
    } else {
      console.warn('⚠️  Only test file was generated (no mock server found in response)');
    }

    res.json({
      success: true,
      testFile: files.testFile,
      mockServerFile: files.mockServerFile,
      model: config.name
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
