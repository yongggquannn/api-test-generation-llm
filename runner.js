const { runCLI } = require('jest');
const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");
const { BlobServiceClient } = require("@azure/storage-blob");
//note: uninstall uuid and install uuid@8

dotenv.config();

// const categorizationFilePath = path.join(__dirname, "4.1categorizedTests.json");

async function runTests(testFile, categorizationFilePath, testNamePattern = undefined) {
  const projectRoot = __dirname;
  const startTime = Date.now(); // Record start time

  // Add error handling for reading the categorization file
  let categorization = [];
  try {
    if (fs.existsSync(categorizationFilePath)) {
      const categorizationContent = fs.readFileSync(categorizationFilePath, "utf-8");
      categorization = JSON.parse(categorizationContent);
      if (!Array.isArray(categorization)) {
        console.warn("Categorization file does not contain an array, using empty array instead");
        categorization = [];
      }
    } else {
      console.warn("Categorization file not found, using empty categorization");
    }
  } catch (error) {
    console.warn("Error reading or parsing categorization file, using empty categorization:", error.message);
    categorization = [];
  }

  // *Azure Blob Storage setup*
  // let blobUrl = process.env.AZURE_BLOB_SAS_URL;
  // if (blobUrl.endsWith("/")) blobUrl = blobUrl.slice(0, -1);

  // let sasToken = process.env.AZURE_BLOB_SAS_TOKEN;
  // if (!sasToken.startsWith("?")) sasToken = "?" + sasToken;

  // const blobServiceClient = new BlobServiceClient(`${blobUrl}${sasToken}`);

  // async function downloadJsonFromAzure(blobName) {
  //   const containerName = blobUrl.split("/").pop();
  //   const containerClient = blobServiceClient.getContainerClient(containerName);
  //   const blockBlobClient = containerClient.getBlockBlobClient(blobName);

  //   const downloadResponse = await blockBlobClient.download(0);
  //   const downloaded = await streamToString(downloadResponse.readableStreamBody);
  //   return JSON.parse(downloaded);
  // }

  // async function streamToString(readableStream) {
  //   return new Promise((resolve, reject) => {
  //     const chunks = [];
  //     readableStream.on("data", (data) => chunks.push(data.toString()));
  //     readableStream.on("end", () => resolve(chunks.join("")));
  //     readableStream.on("error", reject);
  //   });
  // }

  // async function uploadToAzureBlob(filePath, fileName) {
  //   try {
  //     const containerName = process.env.AZURE_BLOB_SAS_URL.split("/").pop();
  //     const containerClient = blobServiceClient.getContainerClient(containerName);

  //     const folderName = "engineoutput"; 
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

  // console.log("Downloading categorizedTests.json from Azure Blob");
  // const categorization = await downloadJsonFromAzure("categorisationoutput/categorizedTests.json");

  const testCategoryMap = {};
  categorization.forEach((test) => {
    const cleanedTitle = cleanedTestTitle(test.title);
    testCategoryMap[cleanedTitle] = {
      category: test.category,
      subcategory: test.subcategory
    };
  });

  function categorizeCase(testFullName) {
    const cleanedName = cleanedTestTitle(testFullName);
    const matches = Object.keys(testCategoryMap).filter(test => cleanedName.includes(test));
    if (matches.length > 0) {
      const bestMatchTitle = matches.reduce((a, b) => a.length > b.length ? a : b);
      // const bestMatchTitle = matches.reduce((a, b) => a.title.length > b.title.length ? a : b);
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
    // testMatch: ["<rootDir>/llm-feature/4.1.test.js"],
    testMatch: [`<rootDir>/${testFile}`],
    verbose: true,
    coverage: false,
    runInBand: true,
    useStderr: false
  };

   if (testNamePattern) {
    jestConfig.testNamePattern = testNamePattern; // Use Jest's testNamePattern
    console.log("Using testNamePattern:", testNamePattern);
  }

  console.log("Running tests with config:", JSON.stringify(jestConfig, null, 2));

  const { results } = await runCLI(jestConfig, [projectRoot]);
  const endTime = Date.now(); // Record end time
  const totalTime = endTime - startTime; // Total execution time in milliseconds


  console.log("Test run complete!");
  console.log(`Passed: ${results.numPassedTests}`);
  console.log(`Failed: ${results.numFailedTests}`);
  console.log(`Skipped: ${results.numPendingTests}`);
  console.log(`Total: ${results.numTotalTests}`);
  console.log(`Total execution time: ${totalTime} ms`);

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

      // const cleanedTitle = cleanedTestTitle(result.fullName);

      // Calculate individual test duration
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

  // Calculate average time per test
  const averageTimePerTest = testCount > 0 ? totalTestTime / testCount : 0;

  // Create report with timing information
  const reportWithTiming = {
    summary: {
      totalTests: results.numTotalTests,
      passed: results.numPassedTests,
      failed: results.numFailedTests,
      skipped: results.numPendingTests,
      totalTestTime: totalTestTime, // Total time for all tests
      averageTimePerTest: averageTimePerTest, // Average time per test
    },
    categories: categorizedSummary
  };

  // const outputPath = path.join(projectRoot, "4.1testreport.json");
  // fs.writeFileSync(outputPath, JSON.stringify(reportWithTiming, null, 2));
  // console.log(`Report saved to ${outputPath}`);
  // Generate output path based on test file name
  const testFileName = path.basename(testFile, path.extname(testFile));
  const outputPath = path.join(projectRoot, `${testFileName}report.json`);

  // Ensure the output directory exists
  const outputDir = path.dirname(outputPath);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  fs.writeFileSync(outputPath, JSON.stringify(reportWithTiming, null, 2));
  console.log(`Report saved to ${outputPath}`);

  // console.log("Uploading test report to Azure Blob engineoutput folder");
  // await uploadToAzureBlob(outputPath, "testreport.json");
  
  console.log("\n=== PERFORMANCE STATISTICS ===");
  console.log(`Total time taken to run all test cases: ${totalTestTime} ms`);
  console.log(`Average time taken per test case: ${averageTimePerTest.toFixed(2)} ms`);
  console.log(`Total number of test cases executed: ${testCount}`);

  return reportWithTiming;
}

// const args = process.argv.slice(2); // Remove 'node' and script name
// let testNamePattern = undefined; // Default to run all tests in the file

// if (args.length > 0) {
//   // Assume the first argument is the testNamePattern (regex)
//   testNamePattern = args[0];
//   console.log("Running tests matching pattern:", testNamePattern);
// } else {
//   console.log("Running full test suite in default file.");
// }

// Get command line arguments
const args = process.argv.slice(2);
if (args.length < 2) {
  console.error("Usage: node runner.js <test-file> <categorization-file> [test-name-pattern]");
  process.exit(1);
}

const testFile = args[0];
const categorizationFile = args[1];
const testNamePattern = args[2] || undefined; // Optional pattern for selected tests

console.log(`Running tests from: ${testFile}`);
console.log(`Using categorization from: ${categorizationFile}`);
const categorizationFilePath = path.join(__dirname, categorizationFile);

runTests(testFile, categorizationFilePath, testNamePattern).then(report => {
  console.log("Detailed Report:", JSON.stringify(report, null, 2));
})
.catch(err => {
  console.error("Error running tests:", err);
  process.exit(1);
});
