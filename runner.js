const { runCLI } = require('jest');
const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");
const { BlobServiceClient } = require("@azure/storage-blob");
//note: uninstall uuid and install uuid@8

dotenv.config();

// const categorizationFilePath = path.join(__dirname, "categorizedTests.json");
// const categorization = JSON.parse(fs.readFileSync(categorizationFilePath, "utf-8"));

let blobUrl = process.env.AZURE_BLOB_SAS_URL;
if (blobUrl.endsWith("/")) blobUrl = blobUrl.slice(0, -1);

let sasToken = process.env.AZURE_BLOB_SAS_TOKEN;
if (!sasToken.startsWith("?")) sasToken = "?" + sasToken;

const blobServiceClient = new BlobServiceClient(`${blobUrl}${sasToken}`);

async function downloadJsonFromAzure(blobName) {
  const containerName = blobUrl.split("/").pop();
  const containerClient = blobServiceClient.getContainerClient(containerName);
  const blockBlobClient = containerClient.getBlockBlobClient(blobName);

  const downloadResponse = await blockBlobClient.download(0);
  const downloaded = await streamToString(downloadResponse.readableStreamBody);
  return JSON.parse(downloaded);
}

async function streamToString(readableStream) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    readableStream.on("data", (data) => chunks.push(data.toString()));
    readableStream.on("end", () => resolve(chunks.join("")));
    readableStream.on("error", reject);
  });
}

async function uploadToAzureBlob(filePath, fileName) {
  try {
    const containerName = process.env.AZURE_BLOB_SAS_URL.split("/").pop();
    const containerClient = blobServiceClient.getContainerClient(containerName);

    const folderName = "engineoutput"; 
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

function stripAnsi(str) {
  if (typeof str !== "string") return str;
  let cleanstr = str.replace(/\u001b\[.*?m/g, "");
  cleanstr = cleanstr.replace(/\n/g, " ").replace(/\s+/g, " ").trim();
  return cleanstr;
}

async function runTests() {
  const projectRoot = __dirname;

  console.log("Downloading categorizedTests.json from Azure Blob");
  const categorization = await downloadJsonFromAzure("categorisationoutput/categorizedTests.json");

  const testCategoryMap = {};
  categorization.forEach((test) => {
    testCategoryMap[test.title] = {
      category: test.category,
      subcategory: test.subcategory
    };
  });

  function categorizeCase(testFullName) {
    const matches = Object.keys(testCategoryMap).filter(test => testFullName.includes(test.title));
    if (matches.length > 0) {
      const bestMatchTitle = matches.reduce((a, b) => a.title.length > b.title.length ? a : b);
      return testCategoryMap[bestMatchTitle];
    }
    return { category: "Uncategorized", subcategory: "General" };
  }

  const jestConfig = {
    rootDir: projectRoot,
    testMatch: ["<rootDir>/llm-feature/api.test.js"],
    verbose: true,
    coverage: false,
    runInBand: true
  };

  const { results } = await runCLI(jestConfig, [projectRoot]);

  console.log("Test run complete!");
  console.log(`Passed: ${results.numPassedTests}`);
  console.log(`Failed: ${results.numFailedTests}`);
  console.log(`Skipped: ${results.numPendingTests}`);
  console.log(`Total: ${results.numTotalTests}`);

  const categorizedSummary = {};

  results.testResults.forEach(testFile => {
    testFile.testResults.forEach(result => {
      const { category, subcategory } = categorizeCase(result.fullName);
      if (!categorizedSummary[category]) categorizedSummary[category] = {};
      if (!categorizedSummary[category][subcategory]) {
        categorizedSummary[category][subcategory] = { passed: 0, failed: 0, skipped: 0, tests: [] };
      }

      const entry = categorizedSummary[category][subcategory];
      let  expectedResponseBody = null;
      let actualResponseBody = null;
      let failureMessages = null;
      if (result.status === 'failed' && result.failureMessages.length > 0) {
        failureMessages = result.failureMessages.map(stripAnsi);
        const failure = failureMessages[0];
        const matchExpected = failure.match(/Expected:\s*(.*)/);
        const matchReceived = failure.match(/Received:\s*(.*)/);
        if (matchExpected) expectedResponseBody = matchExpected[1].trim().replace(/^"|"$/g, "");
        if (matchReceived) actualResponseBody = matchReceived[1].trim().replace(/^"|"$/g, "");
      }
      if (result.status === 'pending') {
        expectedResponseBody = 'skipped';
        actualResponseBody = 'skipped';
      }

      entry.tests.push({
        title: result.fullName,
        status: result.status,
        failureMessages: result.failureMessages || []
      });

      if (result.status === "passed") entry.passed++;
      else if (result.status === "failed") entry.failed++;
      else if (result.status === "pending") entry.skipped++;
    });
  });

  const outputPath = path.join(projectRoot, "testreport.json");
  fs.writeFileSync(outputPath, JSON.stringify(categorizedSummary, null, 2));
  console.log(`Report saved to ${outputPath}`);

  console.log("Uploading test report to Azure Blob engineoutput folder");
  await uploadToAzureBlob(outputPath, "testreport.json");

  return categorizedSummary;
}


//   return results.testResults.map(test => ({
//     file: test.testFilePath,
//     status: test.testResults ? (test.testResults.some(t => t.status === 'failed') ? 'failed' : 'passed') : 'unknown',
//     assertionResults: test.testResults ? test.testResults.map(result => ({
//       title: result.fullName,
//       status: result.status,
//       failureMessages: result.failureMessages || []
//     })) : []
//   }));
// }

runTests().then(report => {
  console.log("Detailed Report:", JSON.stringify(report, null, 2));
});
