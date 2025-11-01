const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");
const OpenAI = require("openai");
const { BlobServiceClient } = require("@azure/storage-blob");

dotenv.config();

const client = new OpenAI({
  apiKey: process.env.GPT41_API_KEY,
  baseURL: `${process.env.GPT41_ENDPOINT}/openai/deployments/${process.env.GPT41_DEPLOYMENT}`,
  defaultQuery: { "api-version": process.env.GPT41_API_VERSION },
  defaultHeaders: { "api-key": process.env.GPT41_API_KEY }
});

// const blobServiceClient = new BlobServiceClient(
//   `${process.env.AZURE_BLOB_SAS_URL}${process.env.AZURE_BLOB_SAS_TOKEN}`
// );

// async function uploadToAzureBlob(filePath, fileName) {
//   try {
//     const containerName = process.env.AZURE_BLOB_SAS_URL.split("/").pop();
//     const containerClient = blobServiceClient.getContainerClient(containerName);

//     const folderName = "categorisationoutput"; 
//     const blobName = `${folderName}/${fileName}`;

//     const blockBlobClient = containerClient.getBlockBlobClient(blobName);
//     const fileData = fs.readFileSync(filePath);

//     await blockBlobClient.upload(fileData, fileData.length, {
//       blobHTTPHeaders: {blobContentType: "application/json"}
//     });

//     console.log(`Uploaded to Azure Blob: ${blockBlobClient.url}`);
//   } catch (error) {
//     console.error("Error uploading to Azure Blob:", error.message);
//   }
// }

const promptPath = path.resolve("./categorizationprompt.md");

const promptTemp = fs.readFileSync(promptPath, "utf-8");

async function generateCategories(openapiSpec, testCases) {
  const prompt = promptTemp.replace("{{openapiSpec}}", openapiSpec).replace("{{testCases}}", testCases);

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
  // const specPath = path.resolve("sample-openapi.yaml");
  // const testsPath = path.resolve("llm-feature/4.1.test.js");
  // const outputPath = path.resolve("4.1categorizedTests.json");
 
  const args = process.argv.slice(2);
  if (args.length < 2) {
    console.error("Usage: node generateCategories.js <openapi-spec-file> <test-file> [output-file]");
    process.exit(1);
  }

  const specPath = path.resolve(args[0]);
  const testsPath = path.resolve(args[1]);
  const outputPath = path.resolve(args[2] || "categorizedTests.json");

  if (!fs.existsSync(specPath)) {
    console.error(`OpenAPI spec file not found: ${specPath}`);
    process.exit(1);
  }

  if (!fs.existsSync(testsPath)) {
    console.error(`Test file not found: ${testsPath}`);
    process.exit(1);
  }

  const openapiSpec = fs.readFileSync(specPath, "utf8");
  const testCases = fs.readFileSync(testsPath, "utf8");

  console.log("Generating categorized test cases...");
  const categoriesJson = await generateCategories(openapiSpec, testCases);

  const outputDir = path.dirname(outputPath);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }
  
  fs.writeFileSync(outputPath, categoriesJson, "utf8");
  console.log(`Categorized test cases saved to ${outputPath}`);

  // await uploadToAzureBlob(outputPath, "categorizedTests.json");
}

main().catch(err => {
  console.error("Error generating categories:", err);
  process.exit(1);
});
