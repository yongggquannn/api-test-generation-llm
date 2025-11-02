import { Injectable } from '@angular/core';

export interface TestCase {
  id: number;
  description: string;
  category: string;
  endpoint: string;
  method: string;
  expectedStatus?: number;
  type: 'test' | 'describe';
  parent?: string;
}

export interface TestSummary {
  totalTests: number;
  totalDescribeBlocks: number;
  categories: { [key: string]: number };
  endpoints: string[];
  methods: string[];
}

@Injectable({
  providedIn: 'root'
})
export class JestParserService {

  /**
   * Parse Jest test file content and extract individual test cases
   */
  parseTestFile(testFileContent: string): TestCase[] {
    const testCases: TestCase[] = [];
    let testId = 1;

    // Split by lines for processing
    const lines = testFileContent.split('\n');

    let currentDescribe = '';
    let currentEndpoint = '';
    let parentStack: string[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();

      // Match describe blocks - these represent test suites/categories
      const describeMatch = line.match(/describe\(['"`]([^'"`]+)['"`]/);
      if (describeMatch) {
        const description = describeMatch[1];
        currentDescribe = description;
        parentStack.push(description);

        // Try to extract endpoint and method from describe block
        const endpointMatch = description.match(/\/([\w\-\/{}]+)/);
        const methodMatch = description.match(/\b(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)\b/);

        if (endpointMatch) {
          currentEndpoint = endpointMatch[0];
        }

        testCases.push({
          id: testId++,
          description: description,
          category: this.categorizeTest(description),
          endpoint: currentEndpoint || this.extractEndpoint(description),
          method: methodMatch ? methodMatch[1] : 'N/A',
          type: 'describe',
          parent: parentStack.length > 1 ? parentStack[parentStack.length - 2] : undefined
        });
      }

      // Match test/it blocks - these are individual test cases
      const testMatch = line.match(/(?:test|it)\(['"`]([^'"`]+)['"`]/);
      if (testMatch) {
        const description = testMatch[1];

        // Extract the test body to analyze actual code
        const testBody = this.extractTestBody(lines, i);

        const endpointMatch = description.match(/\/([\w\-\/{}]+)/);

        // Method extraction with priority fallback
        let method = 'N/A';

        // Priority 1: Extract from actual test code
        const codeMethod = this.extractMethodFromCode(testBody);
        if (codeMethod !== 'N/A') {
          method = codeMethod;
        } else {
          // Priority 2: Try description
          const descMethodMatch = description.match(/\b(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)\b/);
          if (descMethodMatch) {
            method = descMethodMatch[1];
          } else {
            // Priority 3: Try parent describe block
            const parentMethodMatch = currentDescribe.match(/\b(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)\b/);
            if (parentMethodMatch) {
              method = parentMethodMatch[1];
            }
          }
        }

        // Status code extraction with priority fallback
        let expectedStatus: number | undefined;

        // Priority 1: Extract from actual test code
        const codeStatus = this.extractStatusCodeFromCode(testBody);
        if (codeStatus !== undefined) {
          expectedStatus = codeStatus;
        } else {
          // Priority 2: Try description
          const descStatusMatch = description.match(/\b(\d{3})\b/);
          if (descStatusMatch) {
            expectedStatus = parseInt(descStatusMatch[1]);
          }
        }

        testCases.push({
          id: testId++,
          description: description,
          category: this.categorizeTest(description),
          endpoint: endpointMatch ? endpointMatch[0] : currentEndpoint || 'N/A',
          method: method,
          expectedStatus: expectedStatus,
          type: 'test',
          parent: currentDescribe
        });
      }

      // Track closing braces to pop parent stack
      if (line.includes('});') && parentStack.length > 0) {
        parentStack.pop();
        if (parentStack.length > 0) {
          currentDescribe = parentStack[parentStack.length - 1];
        }
      }
    }

    return testCases;
  }

  /**
   * Generate test summary statistics
   */
  generateSummary(testCases: TestCase[]): TestSummary {
    const categories: { [key: string]: number } = {};
    const endpointsSet = new Set<string>();
    const methodsSet = new Set<string>();

    let totalTests = 0;
    let totalDescribeBlocks = 0;

    testCases.forEach(tc => {
      if (tc.type === 'test') {
        totalTests++;
        categories[tc.category] = (categories[tc.category] || 0) + 1;
      } else {
        totalDescribeBlocks++;
      }

      if (tc.endpoint && tc.endpoint !== 'N/A') {
        endpointsSet.add(tc.endpoint);
      }
      if (tc.method && tc.method !== 'N/A') {
        methodsSet.add(tc.method);
      }
    });

    return {
      totalTests,
      totalDescribeBlocks,
      categories,
      endpoints: Array.from(endpointsSet),
      methods: Array.from(methodsSet)
    };
  }

  /**
   * Categorize test based on description
   */
  private categorizeTest(description: string): string {
    const lower = description.toLowerCase();

    if (lower.includes('auth') || lower.includes('token') || lower.includes('credential')) {
      return 'Authentication';
    }
    if (lower.includes('valid') || lower.includes('schema') || lower.includes('format')) {
      return 'Validation';
    }
    if (lower.includes('error') || lower.includes('fail') || lower.includes('invalid') || lower.includes('400') || lower.includes('404') || lower.includes('500')) {
      return 'Error Handling';
    }
    if (lower.includes('security') || lower.includes('injection') || lower.includes('xss') || lower.includes('cors')) {
      return 'Security';
    }
    if (lower.includes('performance') || lower.includes('rate limit') || lower.includes('429') || lower.includes('timeout')) {
      return 'Performance';
    }
    if (lower.includes('integr') || lower.includes('workflow') || lower.includes('end-to-end') || lower.includes('e2e')) {
      return 'Integration';
    }
    if (lower.includes('get') || lower.includes('post') || lower.includes('put') || lower.includes('delete') || lower.includes('crud')) {
      return 'Functional';
    }
    if (lower.includes('response') || lower.includes('status') || lower.includes('200') || lower.includes('201')) {
      return 'Response';
    }

    return 'General';
  }

  /**
   * Extract endpoint from description
   */
  private extractEndpoint(description: string): string {
    const match = description.match(/\/([\w\-\/{}]+)/);
    return match ? match[0] : 'N/A';
  }

  /**
   * Filter test cases by category
   */
  filterByCategory(testCases: TestCase[], category: string): TestCase[] {
    return testCases.filter(tc => tc.category === category);
  }

  /**
   * Filter test cases by endpoint
   */
  filterByEndpoint(testCases: TestCase[], endpoint: string): TestCase[] {
    return testCases.filter(tc => tc.endpoint === endpoint);
  }

  /**
   * Get only test cases (exclude describe blocks)
   */
  getTestsOnly(testCases: TestCase[]): TestCase[] {
    return testCases.filter(tc => tc.type === 'test');
  }

  /**
   * Get only describe blocks
   */
  getDescribeBlocksOnly(testCases: TestCase[]): TestCase[] {
    return testCases.filter(tc => tc.type === 'describe');
  }

  /**
   * Extract test names from test file for pattern matching
   */
  extractTestNames(testFileContent: string): string[] {
    const testNames: string[] = [];
    const lines = testFileContent.split('\n');

    for (const line of lines) {
      // Match test/it blocks
      const testMatch = line.match(/(?:test|it)\(['"`]([^'"`]+)['"`]/);
      if (testMatch) {
        testNames.push(testMatch[1]);
      }
    }

    return testNames;
  }

  /**
   * Extract the code body of a test function
   * Finds the content between the opening and closing braces
   */
  private extractTestBody(lines: string[], startIndex: number): string {
    let braceCount = 0;
    let started = false;
    let body = '';

    for (let i = startIndex; i < lines.length; i++) {
      const line = lines[i];

      // Count braces to find test block boundaries
      for (const char of line) {
        if (char === '{') {
          braceCount++;
          started = true;
        } else if (char === '}') {
          braceCount--;
        }
      }

      if (started) {
        body += line + '\n';
      }

      // Exit when we've closed all braces
      if (started && braceCount === 0) {
        break;
      }
    }

    return body;
  }

  /**
   * Extract HTTP method from actual test code
   * Supports Supertest, Axios, and Fetch patterns
   */
  private extractMethodFromCode(testBody: string): string {
    // Pattern 1: Supertest - request(...).METHOD(
    // Handles both single-line and multi-line chains
    const supertestMatch = testBody.match(/request\([^)]+\)\s*\n?\s*\.(get|post|put|delete|patch|head|options)\s*\(/i);
    if (supertestMatch) {
      return supertestMatch[1].toUpperCase();
    }

    // Pattern 2: Axios - axios.METHOD()
    const axiosMatch = testBody.match(/axios\.(get|post|put|delete|patch|head|options)\s*\(/i);
    if (axiosMatch) {
      return axiosMatch[1].toUpperCase();
    }

    // Pattern 3: Axios with config object - axios({ method: 'METHOD' })
    const axiosConfigMatch = testBody.match(/axios\s*\(\s*\{[^}]*method:\s*['"`](GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)['"`]/i);
    if (axiosConfigMatch) {
      return axiosConfigMatch[1].toUpperCase();
    }

    // Pattern 4: Fetch API - fetch(url, { method: 'METHOD' })
    const fetchMatch = testBody.match(/fetch\s*\([^,]+,\s*\{[^}]*method:\s*['"`](GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)['"`]/i);
    if (fetchMatch) {
      return fetchMatch[1].toUpperCase();
    }

    return 'N/A';
  }

  /**
   * Extract expected status code from actual test code
   * Supports various assertion patterns
   */
  private extractStatusCodeFromCode(testBody: string): number | undefined {
    // Pattern 1: Supertest .expect(200)
    const supertestExpectMatch = testBody.match(/\.expect\((\d{3})\)/);
    if (supertestExpectMatch) {
      return parseInt(supertestExpectMatch[1]);
    }

    // Pattern 2: expect(response.status).toBe(200) or toEqual(200)
    const statusToBe = testBody.match(/expect\([^)]*\.status(?:Code)?\)\.(?:toBe|toEqual)\((\d{3})\)/);
    if (statusToBe) {
      return parseInt(statusToBe[1]);
    }

    // Pattern 3: expect(response.status).toBeGreaterThanOrEqual(200)
    const toBeGreaterThanOrEqual = testBody.match(/expect\([^)]*\.status(?:Code)?\)\.toBeGreaterThanOrEqual\((\d{3})\)/);
    if (toBeGreaterThanOrEqual) {
      return parseInt(toBeGreaterThanOrEqual[1]);
    }

    // Pattern 4: expect(response.status).toBeLessThan(300)
    // For ranges like >= 200 and < 300, we want to show the lower bound
    const toBeLessThan = testBody.match(/expect\([^)]*\.status(?:Code)?\)\.toBeLessThan\((\d{3})\)/);
    if (toBeLessThan) {
      const upperBound = parseInt(toBeLessThan[1]);
      // Check if there's a toBeGreaterThanOrEqual before it
      const lowerBoundMatch = testBody.match(/expect\([^)]*\.status(?:Code)?\)\.toBeGreaterThanOrEqual\((\d{3})\)\.toBeLessThan\(\d{3}\)/);
      if (lowerBoundMatch) {
        return parseInt(lowerBoundMatch[1]); // Return the lower bound (e.g., 200 for 2xx range)
      }
      // If no lower bound, infer from upper bound
      return upperBound - 100; // e.g., 300 -> 200, 400 -> 300
    }

    // Pattern 5: expect(response.status).toBeGreaterThan(199)
    const toBeGreaterThan = testBody.match(/expect\([^)]*\.status(?:Code)?\)\.toBeGreaterThan\((\d{3})\)/);
    if (toBeGreaterThan) {
      return parseInt(toBeGreaterThan[1]) + 1; // e.g., > 199 means >= 200
    }

    // Pattern 6: expect(response.status).toBeLessThanOrEqual(299)
    const toBeLessThanOrEqual = testBody.match(/expect\([^)]*\.status(?:Code)?\)\.toBeLessThanOrEqual\((\d{3})\)/);
    if (toBeLessThanOrEqual) {
      const upperBound = parseInt(toBeLessThanOrEqual[1]);
      // Check if there's a toBeGreaterThanOrEqual before it
      const lowerBoundMatch = testBody.match(/expect\([^)]*\.status(?:Code)?\)\.toBeGreaterThanOrEqual\((\d{3})\)\.toBeLessThanOrEqual\(\d{3}\)/);
      if (lowerBoundMatch) {
        return parseInt(lowerBoundMatch[1]);
      }
      // Infer from upper bound
      return Math.floor(upperBound / 100) * 100; // e.g., 299 -> 200, 499 -> 400
    }

    // Pattern 7: response.status === 200 or response.statusCode === 200
    const statusEquality = testBody.match(/(?:response|res)\.(?:status|statusCode)\s*===?\s*(\d{3})/);
    if (statusEquality) {
      return parseInt(statusEquality[1]);
    }

    // Pattern 8: response.status >= 200 (comparison operators)
    const statusComparison = testBody.match(/(?:response|res)\.(?:status|statusCode)\s*>=\s*(\d{3})/);
    if (statusComparison) {
      return parseInt(statusComparison[1]);
    }

    // Pattern 9: expect(res.status).to.equal(200) - Chai assertion
    const chaiEqual = testBody.match(/expect\([^)]*\.status(?:Code)?\)\.to\.equal\((\d{3})\)/);
    if (chaiEqual) {
      return parseInt(chaiEqual[1]);
    }

    // Pattern 10: expect(res.status).to.be.at.least(200) - Chai comparison
    const chaiAtLeast = testBody.match(/expect\([^)]*\.status(?:Code)?\)\.to\.be\.at\.least\((\d{3})\)/);
    if (chaiAtLeast) {
      return parseInt(chaiAtLeast[1]);
    }

    // Pattern 11: assert.equal(response.status, 200)
    const assertEqual = testBody.match(/assert\.equal\([^,]*\.status(?:Code)?,\s*(\d{3})\)/);
    if (assertEqual) {
      return parseInt(assertEqual[1]);
    }

    // Pattern 12: assert.isAtLeast(response.status, 200)
    const assertAtLeast = testBody.match(/assert\.isAtLeast\([^,]*\.status(?:Code)?,\s*(\d{3})\)/);
    if (assertAtLeast) {
      return parseInt(assertAtLeast[1]);
    }

    return undefined;
  }
}
