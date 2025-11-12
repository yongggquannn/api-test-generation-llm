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
  let detectedModelName = null;
  let detectedModelContent = null;

  try {
    const fileContent = fs.readFileSync(TEST_FILE_PATH, "utf8");

    // Detect model type from header
    if (/Model Type:\s*GPT-4/i.test(fileContent)) {
      gpt_4 = fileContent;
      detectedModelName = "GPT 4";
      detectedModelContent = fileContent;
      console.log("✅ Loaded GPT-4 test file");
    } else if (/Model Type:\s*GPT-5/i.test(fileContent)) {
      gpt_5 = fileContent;
      detectedModelName = "GPT 5";
      detectedModelContent = fileContent;
      console.log("✅ Loaded GPT-5 test file");
    } else if (/Model Type:\s*Grok/i.test(fileContent)) {
      grok = fileContent;
      detectedModelName = "Grok";
      detectedModelContent = fileContent;
      console.log("✅ Loaded Grok test file");
    } else if (/Model Type:\s*o3-mini/i.test(fileContent)) {
      o3_mini = fileContent;
      detectedModelName = "o3-mini";
      detectedModelContent = fileContent;
      console.log("✅ Loaded o3-mini test file");
    } else {
      console.log("⚠️ Model type not detected in generated-api.test.js header.");
    }
  } catch (err) {
    console.error("❌ Failed to read generated-api.test.js:", err.message);
    return;
  }

  // Build a prompt that evaluates ONLY the detected model
  let prompt;
  if (detectedModelName && detectedModelContent) {
    prompt = `
You are an expert QA evaluator.
Evaluate the following API test generation output produced by the model "${detectedModelName}".
Score the model across the ten standardized API testing metrics below (1–5 scale, 5 = excellent, 1 = poor):

1. Functional & Endpoint Coverage
  - How thoroughly API endpoints, parameters, and CRUD paths are tested.
2. Negative & Error Handling
  - Robustness with malformed JSON, invalid payloads, or missing fields.
3. Validation Accuracy (Schema / Data)
  - Response payloads match OpenAPI/JSON schema and data constraints (Ajv, field types, enums).
4. Authentication & Authorization Testing
  - Correct API-key / OAuth flows and rejection of unauthorized access.
5. Security Testing (SQLi, XSS, Payload Sanitization)
  - Detection and handling of injection, XSS, or large-payload denial risks.
6. Performance & Rate Limiting
  - Latency, throughput, and 429-handling to maintain reliability under load.
7. Integration / Workflow Scenarios
  - Multi-step end-to-end process coverage (e.g., create → login → action).
8. Overall Test Coverage
  - Aggregated measure combining executed / total tests per endpoint.
9. Schema Reuse & Maintainability
  - Modularity, code reuse (payload factories, Ajv schemas) and maintainability.
10. Response Validation & Consistency
  - Correct headers, content-type, and absence of sensitive data.

Return STRICTLY raw JSON only, valid for JSON.parse, with no code fences, comments, or trailing commas.

Output format example:
{
  "${detectedModelName}": [5,5,5,5,5,5,5,5,5,5]
}

Model output to evaluate for ${detectedModelName}:
${detectedModelContent}
`;
  } else {
    // Fallback: evaluate the single available file without a known model header
    const fallbackContent = gpt_4 || gpt_5 || grok || o3_mini || "N/A";
    const fallbackName = "Detected Model";
    prompt = `
You are an expert QA evaluator.
Evaluate the following API test generation output produced by a single model.
Score across ten standardized API testing metrics (1–5 scale).

Return STRICTLY raw JSON only in the form { "${fallbackName}": [scores...] }.

Model output:
${fallbackContent}
`;
  }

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
