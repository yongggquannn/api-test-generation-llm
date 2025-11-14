const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const OpenAI = require('openai').default;
const { BlobServiceClient } = require('@azure/storage-blob');
const { runCLI } = require('jest');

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
  const promptPath = path.join(__dirname, '..', 'src', 'prompts', 'prompt.md');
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

// Remove // and /* */ comments from JSON-like text while preserving strings
function stripJsonComments(input) {
  let out = '';
  let inString = false;
  let quote = '';
  let escaped = false;
  let inLineComment = false;
  let inBlockComment = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];

    if (inLineComment) {
      if (ch === '\n') {
        inLineComment = false;
        out += ch;
      }
      continue;
    }

    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++; // skip closing '/'
      }
      continue;
    }

    if (inString) {
      out += ch;
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        escaped = true;
        continue;
      }
      if (ch === quote) {
        inString = false;
        quote = '';
      }
      continue;
    }

    // Not in string or comment
    if (ch === '"' || ch === "'") {
      inString = true;
      quote = ch;
      out += ch;
      continue;
    }
    if (ch === '/' && next === '/') {
      inLineComment = true;
      i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i++;
      continue;
    }

    out += ch;
  }
  return out;
}

// Evaluate generated test files using Azure OpenAI
async function evaluateLLMModels(modelFileName) {
  // Detect model type from filename (case-insensitive)
  let gpt_4 = null;
  let gpt_5 = null;
  let grok = null;
  let o3_mini = null;
  let detectedModelName = null;
  let detectedModelContent = null;

  const filePath = path.resolve(`./${modelFileName}`);

  try {
    const fileContent = fs.readFileSync(filePath, "utf8");

    // Assign based on filename
    if (/gpt[-_]?4/i.test(modelFileName)) {
      gpt_4 = fileContent;
      detectedModelName = "GPT 4";
      detectedModelContent = fileContent;
      console.log("✅ Detected model from filename: GPT-4");
    } else if (/gpt[-_]?5/i.test(modelFileName)) {
      gpt_5 = fileContent;
      detectedModelName = "GPT 5";
      detectedModelContent = fileContent;
      console.log("✅ Detected model from filename: GPT-5");
    } else if (/grok/i.test(modelFileName)) {
      grok = fileContent;
      detectedModelName = "Grok";
      detectedModelContent = fileContent;
      console.log("✅ Detected model from filename: Grok");
    } else if (/o3[-_]?mini/i.test(modelFileName)) {
      o3_mini = fileContent;
      detectedModelName = "o3-mini";
      detectedModelContent = fileContent;
      console.log("✅ Detected model from filename: o3-mini");
    } else {
      console.log("⚠️ Could not detect model type from filename");
    }
  } catch (err) {
    console.error("❌ Failed to read test file:", err.message);
    throw new Error("Missing or unreadable test file");
  }

  // Initialize Azure client
  const client = new OpenAI({
    apiKey: process.env.GPT41_API_KEY,
    baseURL: `${process.env.GPT41_ENDPOINT}/openai/deployments/${process.env.GPT41_DEPLOYMENT}`,
    defaultHeaders: { "api-key": process.env.GPT41_API_KEY },
    defaultQuery: { "api-version": process.env.GPT41_API_VERSION },
  });

  // Build the evaluation prompt for ONLY the detected model
  let prompt;
  if (detectedModelName && detectedModelContent) {
    prompt = `
You are an expert QA evaluator.
Evaluate the following API test generation output produced by the model "${detectedModelName}".
Score the model across the ten standardized API testing metrics below (1–5 scale, 5 = excellent, 1 = poor):

1. Functional & Endpoint Coverage
2. Negative & Error Handling
3. Validation Accuracy (Schema / Data)
4. Authentication & Authorization Testing
5. Security Testing (SQLi, XSS, Payload Sanitization)
6. Performance & Rate Limiting
7. Integration / Workflow Scenarios
8. Overall Test Coverage
9. Schema Reuse & Maintainability
10. Response Validation & Consistency

Return STRICTLY raw JSON only, valid for JSON.parse, with no code fences, comments, or trailing commas.
Output format:
{
  "${detectedModelName}": [scores]
}

Model output to evaluate for ${detectedModelName}:
${detectedModelContent}
`;
  } else {
    // Fallback: evaluate the single available file without a known model name
    const fallbackName = "Detected Model";
    const fallbackContent = gpt_4 || gpt_5 || grok || o3_mini || "";
    prompt = `
You are an expert QA evaluator.
Evaluate this single API test generation output and score across ten metrics (1–5 scale).
Return JSON only in the form { "${fallbackName}": [scores] }.

Output:
${fallbackContent}
`;
  }


  console.log("🧠 Evaluating LLM-generated tests...");

  const response = await client.chat.completions.create({
    model: process.env.GPT41_DEPLOYMENT,
    messages: [
      { role: "system", content: "You are a helpful QA evaluator." },
      { role: "user", content: prompt },
    ],
    temperature: 0.2,
  });

  const content = response.choices?.[0]?.message?.content?.trim();

  try {
    const sanitized = stripJsonComments(content || '');
    const result = JSON.parse(sanitized);
    console.log(`✅ Evaluation complete`);
    return result;
  } catch (err) {
    console.error("⚠️ Failed to parse LLM output:", err.message);
    return { error: "Invalid LLM output", raw_output: content };
  }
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

    // Automatically save test file to generated-tests/ folder
    let testFilePath = null;
    try {
      const safeModelName = config.name.replace(/\s+/g, '-').toLowerCase();
      const testFileName = `generated-api-${safeModelName}.test.js`;
      testFilePath = path.join(__dirname, '..', 'generated-tests', testFileName);

      // Ensure generated-tests directory exists
      const testDir = path.join(__dirname, '..', 'generated-tests');
      if (!fs.existsSync(testDir)) {
        fs.mkdirSync(testDir, { recursive: true });
      }

      // Write test file to disk
      fs.writeFileSync(testFilePath, files.testFile, 'utf8');
      console.log(`✅ Test file saved to ${testFilePath}`);
    } catch (error) {
      console.error('⚠️  Failed to save test file:', error.message);
      // Continue anyway - don't fail the entire request
    }

    // Log parsing result
    if (files.mockServerFile) {
      console.log('✅ Successfully parsed both test file and mock server file');

      // Automatically save and start the mock server
      try {
        const mockServerPath = path.join(__dirname, '..', 'mock-servers', 'generated-mock-server.js');
        fs.writeFileSync(mockServerPath, files.mockServerFile, 'utf8');
        console.log(`✅ Mock server file saved to ${mockServerPath}`);

        // Auto-start the mock server if not already running
        if (!mockServerProcess) {
          const mockPort = process.env.MOCK_PORT || 3001;
          mockServerProcess = spawn('node', [mockServerPath], {
            cwd: path.join(__dirname, '..'),
            stdio: 'pipe',
            env: { ...process.env, MOCK_PORT: mockPort, NODE_ENV: 'test' }
          });

          mockServerProcess.stdout.on('data', (data) => {
            console.log('Mock server:', data.toString());
          });

          mockServerProcess.stderr.on('data', (data) => {
            console.error('Mock server error:', data.toString());
          });

          mockServerProcess.on('close', (code) => {
            console.log(`Mock server process exited with code ${code}`);
            mockServerProcess = null;
          });

          console.log(`✅ Mock server automatically started on port ${mockPort}`);
        } else {
          console.log('ℹ️  Mock server already running');
        }
      } catch (error) {
        console.error('⚠️  Failed to auto-start mock server:', error.message);
        // Continue anyway - don't fail the entire request
      }
    } else {
      console.warn('⚠️  Only test file was generated (no mock server found in response)');
    }

    res.json({
      success: true,
      testFile: files.testFile,
      mockServerFile: files.mockServerFile,
      model: config.name,
      filePath: testFilePath ? `generated-tests/${path.basename(testFilePath)}` : null
    });

  } catch (error) {
    console.error('Error generating tests:', error);
    res.status(500).json({
      error: 'Failed to generate tests',
      message: error.message
    });
  }
});

// Save test file to disk
app.post('/api/save-test-file', async (req, res) => {
  try {
    const { testFile, modelId } = req.body;

    if (!testFile) {
      return res.status(400).json({ error: 'Test file content is required' });
    }

    // Use provided filename or default
    const config = modelConfigs[modelId];
    console.log(`model id: ${config.name}`);
    const safeModelName = config.name.replace(/\s+/g, '-').toLowerCase();
    const testFileName = `generated-api-${safeModelName}.test.js`;
    const testFilePath = path.join(__dirname, '..', 'generated-tests', testFileName);

    // Ensure generated-tests directory exists
    const testDir = path.join(__dirname, '..', 'generated-tests');
    if (!fs.existsSync(testDir)) {
      fs.mkdirSync(testDir, { recursive: true });
    }

    // Write test file to disk
    fs.writeFileSync(testFilePath, testFile, 'utf8');
    console.log(`Test file saved to ${testFilePath}`);

    res.json({
      success: true,
      filePath: `generated-tests/${testFileName}`, // Return relative path for Jest
      absolutePath: testFilePath,
    });

  } catch (error) {
    console.error('Error saving test file:', error);
    res.status(500).json({
      error: 'Failed to save test file',
      message: error.message
    });
  }
});

// Run LLM evaluation manually (for dashboard)
app.post('/api/evaluate-llm', async (req, res) => {
  try {
    const { fileName } = req.body;
    if (!fileName) {
      return res.status(400).json({ error: 'fileName is required' });
    }

    console.log(`🧠 Running manual LLM evaluation for ${fileName}...`);
    const results = await evaluateLLMModels(fileName);

    res.json({ success: true,fileName, evaluation: results });
  } catch (error) {
    console.error('Error in LLM evaluation:', error);
    res.status(500).json({
      error: 'Failed to evaluate LLM models',
      message: error.message
    });
  }
});





// Store mock server process
let mockServerProcess = null;

// Categorize test cases
app.post('/api/categorize-tests', async (req, res) => {
  try {
    const { openapiSpec, testCases } = req.body;

    if (!openapiSpec || !testCases) {
      return res.status(400).json({ error: 'OpenAPI spec and test cases are required' });
    }

    console.log('Categorizing test cases...');

    // Read categorization prompt
    const promptPath = path.join(__dirname, '..', 'src', 'prompts', 'categorizationprompt.md');
    let promptTemplate;

    try {
      promptTemplate = fs.readFileSync(promptPath, 'utf8');
    } catch (error) {
      console.error(`Error reading categorization prompt: ${error.message}`);
      return res.status(500).json({ error: 'Failed to load categorization prompt' });
    }

    // Use GPT-4.1 for categorization (default)
    const config = modelConfigs['gpt-4.1'];
    if (!validateModelConfig('gpt-4.1')) {
      return res.status(500).json({ error: 'GPT-4.1 model not configured' });
    }

    const client = config.initClient();

    const prompt = promptTemplate
      .replace('{{openapiSpec}}', typeof openapiSpec === 'object' ? JSON.stringify(openapiSpec, null, 2) : openapiSpec)
      .replace('{{testCases}}', testCases);

    const response = await client.chat.completions.create({
      model: config.deployment,
      messages: [
        { role: "system", content: "You are a helpful QA assistant." },
        { role: "user", content: prompt }
      ],
      temperature: 0.3
    });

    const categoriesJson = response.choices[0].message.content;

    res.json({
      success: true,
      categories: JSON.parse(categoriesJson)
    });

  } catch (error) {
    console.error('Error categorizing tests:', error);
    res.status(500).json({
      error: 'Failed to categorize tests',
      message: error.message
    });
  }
});

// Run tests
app.post('/api/run-tests', async (req, res) => {
  try {
    const { testFilePath, categorization, testNamePattern } = req.body;

    if (!testFilePath) {
      return res.status(400).json({ error: 'Test file path is required' });
    }

    console.log(`Running tests from: ${testFilePath}`);

    const projectRoot = path.join(__dirname, '..');
    const fullTestPath = path.join(projectRoot, testFilePath);

    if (!fs.existsSync(fullTestPath)) {
      return res.status(404).json({ error: 'Test file not found' });
    }

    // Function to clean ANSI codes
    function stripAnsi(str) {
      if (typeof str !== "string") return str;
      let cleanstr = str.replace(/\u001b\[.*?m/g, "");
      cleanstr = cleanstr.replace(/\n/g, " ").replace(/\s+/g, " ").trim();
      return cleanstr;
    }

    function cleanedTestTitle(fullName) {
      const parts = fullName.split(" - ");
      let cleanTitle = parts.length > 1 ? parts.slice(-1)[0] : fullName;
      cleanTitle = cleanTitle.trim();
      const shouldIndex = cleanTitle.indexOf("should");
      if (shouldIndex !== -1) cleanTitle = cleanTitle.slice(shouldIndex);
      return cleanTitle;
    }

    const testCategoryMap = {};
    if (categorization && Array.isArray(categorization)) {
      categorization.forEach((test) => {
        const cleanedTitle = cleanedTestTitle(test.title);
        testCategoryMap[cleanedTitle] = {
          category: test.category,
          subcategory: test.subcategory
        };
      });
    }

    function categorizeCase(testFullName) {
      const cleanedName = cleanedTestTitle(testFullName);
      const matches = Object.keys(testCategoryMap).filter(test => cleanedName.includes(test));
      if (matches.length > 0) {
        const bestMatchTitle = matches.reduce((a, b) => a.length > b.length ? a : b);
        return testCategoryMap[bestMatchTitle];
      }
      return { category: "Uncategorized", subcategory: "General" };
    }

    // Configure environment variables to point tests at mock server
    process.env.BASE_URL = process.env.BASE_URL || 'http://localhost:3001/v1';
    process.env.API_KEY = process.env.API_KEY || 'test-api-key';
    process.env.ACCESS_TOKEN = process.env.ACCESS_TOKEN || 'fake-token';
    process.env.MOCK_PORT = process.env.MOCK_PORT || '3001';

    console.log(`Tests will target mock server at: ${process.env.BASE_URL}`);

    const jestConfig = {
      rootDir: projectRoot,
      testMatch: [`<rootDir>/${testFilePath}`],
      verbose: true,
      coverage: false,
      runInBand: true,
      useStderr: false
    };

    if (testNamePattern) {
      jestConfig.testNamePattern = testNamePattern;
      console.log("Using testNamePattern:", testNamePattern);
    }

    const startTime = Date.now();
    const { results } = await runCLI(jestConfig, [projectRoot]);
    const endTime = Date.now();
    const totalTime = endTime - startTime;

    console.log("Test run complete!");

    const categorizedSummary = {};
    let totalTestTime = 0;
    let testCount = 0;

    results.testResults.forEach(testFile => {
      testFile.testResults.forEach(result => {
        const { category, subcategory } = categorizeCase(result.fullName);
        if (!categorizedSummary[category]) categorizedSummary[category] = {};
        if (!categorizedSummary[category][subcategory]) {
          categorizedSummary[category][subcategory] = { passed: 0, failed: 0, skipped: 0, tests: [] };
        }

        const entry = categorizedSummary[category][subcategory];
        let failureMessages = null;

        if (result.status === 'failed' && result.failureMessages.length > 0) {
          failureMessages = result.failureMessages.map(stripAnsi);
        }

        const testTime = result.duration || 0;
        totalTestTime += testTime;
        testCount++;

        entry.tests.push({
          title: result.fullName,
          status: result.status,
          duration: testTime,
          failureMessages: failureMessages || []
        });

        if (result.status === "passed") entry.passed++;
        else if (result.status === "failed") entry.failed++;
        else if (result.status === "pending") entry.skipped++;
      });
    });

    const averageTimePerTest = testCount > 0 ? totalTestTime / testCount : 0;

    const report = {
      summary: {
        totalTests: results.numTotalTests,
        passed: results.numPassedTests,
        failed: results.numFailedTests,
        skipped: results.numPendingTests,
        totalExecutionTime: totalTime,
        totalTestTime: totalTestTime,
        averageTimePerTest: averageTimePerTest,
      },
      categories: categorizedSummary
    };

    // Save report to disk in test-reports/ folder
    const testFileName = path.basename(testFilePath, path.extname(testFilePath));
    const reportFileName = `${testFileName}.report.json`;
    const outputPath = path.join(projectRoot, 'test-reports', reportFileName);
    const outputDir = path.dirname(outputPath);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
    fs.writeFileSync(outputPath, JSON.stringify(report, null, 2));
    console.log(`Report saved to ${outputPath}`);

    res.json({
      success: true,
      report,
      reportPath: `test-reports/${reportFileName}`
    });

  } catch (error) {
    console.error('Error running tests:', error);
    res.status(500).json({
      error: 'Failed to run tests',
      message: error.message
    });
  }
});

// Get test report from file
app.get('/api/test-report/:reportFileName', (req, res) => {
  try {
    const { reportFileName } = req.params;
    const projectRoot = path.join(__dirname, '..');

    // Handle both cases: with or without 'test-reports/' prefix
    let reportPath;
    if (reportFileName.startsWith('test-reports/')) {
      reportPath = path.join(projectRoot, reportFileName);
    } else {
      reportPath = path.join(projectRoot, 'test-reports', reportFileName);
    }

    if (!fs.existsSync(reportPath)) {
      return res.status(404).json({
        error: 'Test report not found',
        message: `Report file ${reportFileName} does not exist`
      });
    }

    const reportData = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
    res.json({
      success: true,
      report: reportData
    });
  } catch (error) {
    console.error('Error reading test report:', error);
    res.status(500).json({
      error: 'Failed to read test report',
      message: error.message
    });
  }
});

// List available test reports
app.get('/api/test-reports', (req, res) => {
  try {
    const projectRoot = path.join(__dirname, '..');
    const reportsDir = path.join(projectRoot, 'test-reports');

    // Ensure test-reports directory exists
    if (!fs.existsSync(reportsDir)) {
      fs.mkdirSync(reportsDir, { recursive: true });
    }

    const files = fs.readdirSync(reportsDir);
    const reportFiles = files
      .filter(file => file.endsWith('report.json') || file.endsWith('.json'))
      .map(file => ({
        fileName: file,
        path: `test-reports/${file}`,
        lastModified: fs.statSync(path.join(reportsDir, file)).mtime
      }))
      .sort((a, b) => b.lastModified - a.lastModified);

    res.json({
      success: true,
      reports: reportFiles
    });
  } catch (error) {
    console.error('Error listing test reports:', error);
    res.status(500).json({
      error: 'Failed to list test reports',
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
