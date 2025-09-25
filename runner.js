const { runCLI } = require('jest');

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
  console.log(`Total: ${results.numTotalTests}`);


  return results.testResults.map(test => ({
    file: test.testFilePath,
    status: test.testResults ? (test.testResults.some(t => t.status === 'failed') ? 'failed' : 'passed') : 'unknown',
    assertionResults: test.testResults ? test.testResults.map(result => ({
      title: result.fullName,
      status: result.status,
      failureMessages: result.failureMessages || []
    })) : []
  }));
}

runTests().then(report => {
  console.log("Detailed Report:", JSON.stringify(report, null, 2));
});
