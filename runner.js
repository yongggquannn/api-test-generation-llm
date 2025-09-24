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
    file: test.name,
    status: test.status,
    assertionResults: test.assertionResults.map(a => ({
      title: a.title,
      status: a.status,
      failureMessages: a.failureMessages
    }))
  }));
}

runTests().then(report => {
  console.log("Detailed Report:", JSON.stringify(report, null, 2));
});
