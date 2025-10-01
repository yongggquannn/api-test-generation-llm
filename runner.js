const { runCLI } = require('jest');
const fs = require("fs");
const path = require("path");

function categorizeCase(title) {
  const lower = title.toLowerCase();

  if (
    lower.includes("auth") ||
    lower.includes("unauthorized") ||
    lower.includes("forbidden") ||
    lower.includes("xss") ||
    lower.includes("sql") ||
    lower.includes("injection") ||
    lower.includes("bola")
  ) {
    return { category: "Security Tests", subcategory: "Authentication & Authorization" };
  } else if (
    lower.includes("error") ||
    lower.includes("not found") ||
    lower.includes("bad request") ||
    lower.includes("404") ||
    lower.includes("400") ||
    lower.includes("401") ||
    lower.includes("403") ||
    lower.includes("deprecated") ||
    lower.includes("json:api") ||
    lower.includes("graphql")
  ) {
    return { category: "Usability & Standards Tests", subcategory: "Error handling / Standards compliance" };
  } else if (
    lower.includes("schema") ||
    lower.includes("field") ||
    lower.includes("type") ||
    lower.includes("validation") ||
    lower.includes("state transition") ||
    lower.includes("accuracy")
  ) {
    return { category: "Data Validation Tests", subcategory: "Schema / Accuracy / State" };
  } else {
    if (lower.includes("happy path") || lower.includes("positive")) {
      return { category: "Functional Tests", subcategory: "Positive" };
    } else if (lower.includes("fail") || lower.includes("invalid") || lower.includes("error")) {
      return { category: "Functional Tests", subcategory: "Negative" };
    } else if (lower.includes("edge")) {
      return { category: "Functional Tests", subcategory: "Edge Cases" };
    } else if (
      lower.includes("create") ||
      lower.includes("update") ||
      lower.includes("delete") ||
      lower.includes("crud")
    ) {
      return { category: "Functional Tests", subcategory: "CRUD operations" };
    } else if (
      lower.includes("loan") ||
      lower.includes("payment") ||
      lower.includes("business")
    ) {
      return { category: "Functional Tests", subcategory: "Business logic validation" };
    }
  }

  return { category: "Uncategorized", subcategory: "Unspecified" };
}

async function runTests() {
  const projectRoot = __dirname;

  const jestConfig = {
    rootDir: projectRoot,
    testMatch: ["<rootDir>/tests/api.test.js"],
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
