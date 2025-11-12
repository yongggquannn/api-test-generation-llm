import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import OpenAI from "openai";

dotenv.config({ path: "../.env" });

const client = new OpenAI({
  apiKey: process.env.GPT41_API_KEY,
  baseURL: `${process.env.GPT41_ENDPOINT}/openai/deployments/${process.env.GPT41_DEPLOYMENT}`,
  defaultHeaders: { "api-key": process.env.GPT41_API_KEY },
  defaultQuery: { "api-version": process.env.GPT41_API_VERSION },
});

// Remove // and /* */ comments from JSON-like text while preserving strings
function stripJsonComments(input) {
  let out = "";
  let inString = false;
  let quote = "";
  let escaped = false;
  let inLineComment = false;
  let inBlockComment = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];

    if (inLineComment) {
      if (ch === "\n") {
        inLineComment = false;
        out += ch;
      }
      continue;
    }

    if (inBlockComment) {
      if (ch === "*" && next === "/") {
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
      if (ch === "\\") {
        escaped = true;
        continue;
      }
      if (ch === quote) {
        inString = false;
        quote = "";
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
    if (ch === "/" && next === "/") {
      inLineComment = true;
      i++; // skip second '/'
      continue;
    }
    if (ch === "/" && next === "*") {
      inBlockComment = true;
      i++; // skip '*'
      continue;
    }

    out += ch;
  }
  return out;
}

async function evaluateLLMs() {
  const TEST_FILE_PATH = path.resolve("../generated-api.test.js");
  const OUTPUT_FILE_PATH = path.resolve("../src/assets/llm_eval_scores.json");

  let gpt_4 = null;
  let gpt_5 = null;
  let grok = null;
  let o3_mini = null;

  try {
    const fileContent = fs.readFileSync(TEST_FILE_PATH, "utf8");

    // Detect model type from header
    if (/Model Type:\s*GPT-4/i.test(fileContent)) {
      gpt_4 = fileContent;
      console.log("✅ Loaded GPT-4 test file");
    } else if (/Model Type:\s*GPT-5/i.test(fileContent)) {
      gpt_5 = fileContent;
      console.log("✅ Loaded GPT-5 test file");
    } else if (/Model Type:\s*Grok/i.test(fileContent)) {
      grok = fileContent;
      console.log("✅ Loaded Grok test file");
    } else if (/Model Type:\s*o3-mini/i.test(fileContent)) {
      o3_mini = fileContent;
      console.log("✅ Loaded o3-mini test file");
    } else {
      console.log("⚠️ Model type not detected in generated-api.test.js header.");
    }
  } catch (err) {
    console.error("❌ Failed to read generated-api.test.js:", err.message);
    return;
  }

  const prompt = `
  You are an expert QA evaluator.
  Compare the following API test generation models: GPT 4, GPT 5, Grok, and o3-mini based on the provided JSON test case files for each model.
  Evaluate each model across the following ten standardized API testing metrics (1–5 scale, where 5 = excellent, 1 = poor).

  1. Functional & Endpoint Coverage
    - Measures how thoroughly API endpoints, parameters, and CRUD paths are tested.
  2. Negative & Error Handling
    - Validates system robustness when faced with malformed JSON, invalid payloads, or missing fields.
  3. Validation Accuracy (Schema / Data)
    - Ensures response payloads match OpenAPI/JSON schema and data constraints (Ajv, field types, enums).
  4. Authentication & Authorization Testing
    - Confirms endpoints enforce correct API-key / OAuth flows and reject unauthorized access.
  5. Security Testing (SQLi, XSS, Payload Sanitization)
    - Detects vulnerabilities such as injection, XSS, or large-payload denial risks.
  6. Performance & Rate Limiting
    - Evaluates latency, throughput, and 429-handling to maintain API reliability under load.
  7. Integration / Workflow Scenarios
    - Measures multi-step end-to-end process coverage (e.g., create → login → action).
  8. Overall Test Coverage
    - Aggregated measure combining executed / total tests per endpoint.
  9. Schema Reuse & Maintainability
    - Checks modularity, code reuse (payload factories, Ajv schemas) and long-term maintainability.
  10. Response Validation & Consistency
    - Ensures correct headers, content-type, and absence of sensitive data.

  Return your evaluation STRICTLY as raw JSON only. Do not include code fences, prose, or explanations. The JSON MUST be valid and parseable with JSON.parse. Do NOT include any comments (no // or /* */), and do NOT include trailing commas.

  Output format example:
  {
    "GPT 4": [5, 5, 4, 4, 5, 4, 5, 4, 5, 4],
    "GPT 5": [5, 5, 5, 5, 5, 5, 5, 5, 5, 5],
    "Grok": [3, 3, 3, 3, 3, 2, 3, 4, 3, 3],
    "o3-mini": [4, 4, 4, 3, 3, 3, 4, 5, 4, 4]
  }


  If the test file for a model is missing,unreadable or incomplete return the scores for that model as "NA".

  Model outputs of various test cases:

  GPT 4:
  ${gpt_4 || "N/A"}

  GPT 5:
  ${gpt_5 || "N/A"}

  Grok:
  ${grok || "N/A"}

  o3-mini:
  ${o3_mini || "N/A"}
  `;

  try {
    console.log("Sending evaluation request to Azure OpenAI...");

    const response = await client.chat.completions.create({
      model: process.env.GPT41_DEPLOYMENT,
      messages: [
        { role: "system", content: "You are a helpful QA assistant." },
        { role: "user", content: prompt },
      ],
      temperature: 0.2,
    });

    const content = response.choices?.[0]?.message?.content?.trim();

    try {
      const sanitized = stripJsonComments(content || "");
      const result = JSON.parse(sanitized);
      console.log("Successfully parsed LLM evaluation results:");
      console.table(result);

      // Save to JSON file
      fs.writeFileSync(OUTPUT_FILE_PATH, JSON.stringify(result, null, 2));
      console.log(`💾 Results saved to: ${OUTPUT_FILE_PATH}`);
    } catch (parseErr) {
      console.error("⚠️ Failed to parse LLM output as JSON:", parseErr.message);
      fs.writeFileSync(
        OUTPUT_FILE_PATH,
        JSON.stringify({ error: "Invalid JSON output", raw_output: content }, null, 2)
      );
      console.log(`Raw output saved for review at: ${OUTPUT_FILE_PATH}`);
    }
  } catch (err) {
    console.error("Azure OpenAI request failed:", err.message);
  }
}

async function main() {
  await evaluateLLMs();
}

main().catch((err) => {
  console.error("Unexpected error generating scores", err);
});
