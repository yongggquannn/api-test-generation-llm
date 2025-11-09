import express from "express";
import dotenv from "dotenv";
import AzureOpenAI from "openai";
import bodyParser from "body-parser";

dotenv.config({ path: "../.env"});

const app = express();
app.use(bodyParser.json());

// Initialize Azure OpenAI client
const client = new AzureOpenAI({
  endpoint: process.env.GPT41_ENDPOINT,
  apiKey: process.env.GPT41_API_KEY,
  apiVersion: process.env.GPT41_API_VERSION
});


// Insert logic for input of test case generated files from each model from Xapi platform storage


app.get("/evaluate-llm-models", async (req, res) => {
  const prompt = `
You are an expert QA evaluator.
Compare the following API test generation models: GPT 4, GPT 5, Grok, and o3-mini based on the provided JSON test case files for each model.
Evaluate each model across the following ten standardized API testing metrics (1–5 scale, where 5 = excellent, 1 = poor):

'''
1. Functional & Endpoint Coverage
   Measures how comprehensively the test suite covers all API endpoints, CRUD operations, query parameters, and workflows.
   Higher scores indicate broader endpoint testing and inclusion of multiple test categories (functional, integration, negative, etc.).

2. Negative & Error Handling
   Evaluates how well the tests handle malformed requests, invalid payloads, missing fields, or unsupported methods.
   High scores indicate diverse invalid-input scenarios and proper assertions for expected error codes (400/404/422).

3. Validation Accuracy (Schema / Data)
   Measures the extent and correctness of JSON schema validation, data type checks, enum enforcement, and use of validation libraries (e.g., Ajv).
   High scores indicate consistent use of schema validation and field-level assertions across endpoints.

4. Authentication & Authorization Testing
   Assesses whether the suite tests valid/invalid credentials, missing API keys, token types, and access control logic.
   Higher scores show both positive and negative authentication coverage with accurate expected status codes (401/403).

5. Security Testing (SQLi, XSS, Payload Sanitization)
   Evaluates how well the test suite anticipates and tests against common API vulnerabilities such as SQL injection, XSS, or overly large payloads.
   High scores indicate realistic attack simulation and verification of correct defensive responses (400/422/413).

6. Performance & Rate Limiting
   Measures whether the suite assesses response time, throughput, and rate-limiting behavior (e.g., HTTP 429).
   Higher scores show timing benchmarks, stress loops, or assertions on response duration.

7. Integration / Workflow Scenarios
   Evaluates the presence of end-to-end (E2E) sequences that chain multiple endpoints (e.g., create user → login → create pet → delete pet).
   Higher scores indicate logical test flows that verify state transitions and data consistency across endpoints.

8. Schema Reuse & Maintainability
   Measures the modularity of the code — including reusable factories, helper functions, and centralized schema definitions.
   High scores reflect low redundancy, clean setup/teardown, and consistent structure for scaling or reuse.

9. Response Validation & Consistency
   Examines whether responses are validated for headers, content types, sensitive-field exclusion, and general response integrity.
   High scores indicate checks for response conformity and data security in returned objects.

10. Overall Test Coverage
    Quantifies the overall completeness of the test suite — considering number of endpoints tested, total test count, and distribution across categories.
    High scores reflect high coverage ratios, minimal skipped endpoints, and well-balanced test diversity.
'''

Return your evaluation strictly in JSON format as follows:
{
  "GPT 4": [scores],
  "Grok": [scores],
  "GPT 5": [scores],
  "o3-mini": [scores]
}

If the test file for a model is missing, unreadable, or incomplete, return the scores for that model as "NA".

'''
Model outputs of various test cases:
{{GPT_4.1}}
{{GPT_5}}
{{Grok}}
{{o3-mini}}
'''
`;

  try {
    const response = await client.chat.completions.create({
      model: process.env.GPT41_DEPLOYMENT,
      messages: [
        { role: "system", content: "You are a helpful QA assistant." },
        { role: "user", content: prompt }
      ],
      temperature: 0.2
    });

    const content = response.choices?.[0]?.message?.content?.trim();

    try {
      const result = JSON.parse(content);
      res.json(result);
    } catch (parseErr) {
      res.status(200).json({
        error: "Failed to parse LLM output",
        raw_output: content
      });
    }
  } catch (err) {
    console.error("Azure OpenAI request failed:", err);
    res.status(500).json({ error: "LLM evaluation failed", details: err.message });
  }
});

// Default port configuration
const PORT = process.env.PORT || 8000;
app.listen(PORT, () => {
  console.log(`LLM Validator running on http://localhost:${PORT}`);
});
