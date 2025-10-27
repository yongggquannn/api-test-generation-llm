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


// Initialize OpenAI client for gpt 5
const chatClient = new OpenAI({
  apiKey: process.env.CHAT_OPENAI_KEY,
  baseURL : `${process.env.CHAT_OPENAI_ENDPOINT}/openai/deployments/${process.env.CHAT_OPENAI_DEPLOYMENT}`,
  defaultQuery : { "api-version": process.env.CHAT_OPENAI_API_VERSION },
  defaultHeaders : { "api-key": process.env.CHAT_OPENAI_KEY }
});



const promptPath = path.resolve("./prompt.md");

const promptTemp = fs.readFileSync(promptPath, "utf-8");


async function generateJestTests(openapiSpec) {

  const prompt = promptTemp.replace("{{openapiSpec}}", openapiSpec);

  const response = await chatClient.chat.completions.create({
    model: process.env.CHAT_OPENAI_DEPLOYMENT,
    messages: [
      { role: "system", content: "You are a helpful QA assistant." },
      { role: "user", content: prompt }
    ],
    temperature: 0.3
  });

  return response.choices[0].message.content;
}

async function main() {
  const specPath = path.resolve("../sample-openapi.yaml");   // Input OpenAPI spec
  const outputPath = path.resolve("5.test.js"); // Output Jest test file

  const specText = fs.readFileSync(specPath, "utf-8");

  console.log("Generating Jest test file..");
  const jestTests = await generateJestTests(specText);

  fs.writeFileSync(outputPath, jestTests, "utf-8");
  console.log(`\n Jest tests saved to ${outputPath}`);

 // await uploadToAzureBlob(outputPath, "api.test.js")
}

main().catch(err => {
  console.error("Error generating Jest tests:", err);
});
