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
  const specPath = path.resolve("sample-openapi.yaml");
  // const testsPath = path.resolve("llm-feature/api.test.js");
  const testsPath = path.resolve("llm-feature/4.1.test.js");
  // const testsPath = path.resolve("llm-feature/5.test.js");
  // const testsPath = path.resolve("llm-feature/grok.test.js");
  // const testsPath = path.resolve("llm-feature/mini.test.js");
  // const outputPath = path.resolve("categorizedTests.json");
  const outputPath = path.resolve("4.1categorizedTests.json");
  // const outputPath = path.resolve("5categorizedTests.json");
  // const outputPath = path.resolve("grokcategorizedTests.json");
  // const outputPath = path.resolve("minicategorizedTests.json");

  const openapiSpec = fs.readFileSync(specPath, "utf8");
  const testCases = fs.readFileSync(testsPath, "utf8");

  console.log("Generating categorized test cases...");
  const categoriesJson = await generateCategories(openapiSpec, testCases);

  fs.writeFileSync(outputPath, categoriesJson, "utf8");
  console.log(`Categorized test cases saved to ${outputPath}`);

  // await uploadToAzureBlob(outputPath, "categorizedTests.json");
}

main().catch(err => {
  console.error("Error generating categories:", err);
});
