import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { WizardStateService } from '../wizard-state.service';
import {
  TestExecutionService,
  TestCategory,
  TestReport,
} from '../../services/test-execution.service';
import { JestParserService } from '../../services/jest-parser.service';

interface ParsedTestCase {
  name: string;
  selected: boolean;
  category?: string;
  subcategory?: string;
}

interface GroupedTestCases {
  category: string;
  subcategories: {
    name: string;
    tests: ParsedTestCase[];
  }[];
}

@Component({
  selector: 'app-test-runner-step',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="test-runner-container">
      <h2>Test Execution</h2>

      <!-- Test Case Selection -->
      <div class="test-selection-section">
        <h3>Test Cases</h3>

        @if (isLoadingTests()) {
        <div class="loading">Loading test cases...</div>
        } @else if (testCases().length > 0) {
        <div class="selection-controls">
          <button (click)="selectAll()">Select All</button>
          <button (click)="deselectAll()">Deselect All</button>
          <button (click)="expandAll()">Expand All</button>
          <button (click)="collapseAll()">Collapse All</button>
          <span class="selection-count">
            {{ selectedCount() }} of {{ testCases().length }} selected
          </span>
        </div>

        <div class="grouped-test-list">
          @for (group of groupedTestCases(); track group.category) {
          <div class="category-group">
            <div class="category-header" (click)="toggleCategory(group.category)">
              <span class="expand-icon">
                {{ isCategoryExpanded(group.category) ? '▼' : '▶' }}
              </span>
              <span class="category-title">{{ group.category }}</span>
              <span class="category-stats">
                {{ getCategorySelectedCount(group) }} / {{ getCategoryTestCount(group) }} selected
              </span>
              <button
                class="category-action"
                (click)="selectAllInCategory(group.category); $event.stopPropagation()"
                title="Select all in category"
              >
                Select All
              </button>
              <button
                class="category-action"
                (click)="deselectAllInCategory(group.category); $event.stopPropagation()"
                title="Deselect all in category"
              >
                Deselect All
              </button>
            </div>

            @if (isCategoryExpanded(group.category)) {
            <div class="subcategories-container">
              @for (subcategory of group.subcategories; track subcategory.name) {
              <div class="subcategory-group">
                <div
                  class="subcategory-header"
                  (click)="toggleSubcategory(group.category + '-' + subcategory.name)"
                >
                  <span class="expand-icon">
                    {{ isSubcategoryExpanded(group.category + '-' + subcategory.name) ? '▼' : '▶' }}
                  </span>
                  <span class="subcategory-title">{{ subcategory.name }}</span>
                  <span class="test-count">{{ subcategory.tests.length }} tests</span>
                </div>

                @if (isSubcategoryExpanded(group.category + '-' + subcategory.name)) {
                <div class="tests-container">
                  @for (test of subcategory.tests; track test.name) {
                  <div class="test-item">
                    <label>
                      <input
                        type="checkbox"
                        [(ngModel)]="test.selected"
                        (change)="onTestToggle()"
                      />
                      <span class="test-name">{{ test.name }}</span>
                    </label>
                  </div>
                  }
                </div>
                }
              </div>
              }
            </div>
            }
          </div>
          }
        </div>

        <div class="run-controls">
          <button
            (click)="runSelectedTests()"
            [disabled]="selectedCount() === 0 || isRunning()"
            class="run-button"
          >
            Run Selected Tests ({{ selectedCount() }})
          </button>
          <button
            (click)="runAllTests()"
            [disabled]="isRunning()"
            class="run-all-button"
          >
            Run All Tests
          </button>
        </div>
        } @else {
        <div class="no-tests">
          No test cases found. Please generate tests first.
        </div>
        }
      </div>

      <!-- Test Execution Status -->
      @if (isRunning()) {
      <div class="execution-status">
        <div class="spinner"></div>
        <span>Running tests...</span>
      </div>
      }

      <!-- Test Results -->
      @if (testReport()) {
      <div class="test-results">
        <h3>Test Results</h3>

        <div class="summary">
          <div class="summary-item passed">
            <span class="label">Passed:</span>
            <span class="value">{{ testReport()!.summary.passed }}</span>
          </div>
          <div class="summary-item failed">
            <span class="label">Failed:</span>
            <span class="value">{{ testReport()!.summary.failed }}</span>
          </div>
          <div class="summary-item skipped">
            <span class="label">Skipped:</span>
            <span class="value">{{ testReport()!.summary.skipped }}</span>
          </div>
          <div class="summary-item total">
            <span class="label">Total:</span>
            <span class="value">{{ testReport()!.summary.totalTests }}</span>
          </div>
          <div class="summary-item time">
            <span class="label">Execution Time:</span>
            <span class="value"
              >{{ testReport()!.summary.totalExecutionTime }}ms</span
            >
          </div>
          <div class="summary-item avg-time">
            <span class="label">Avg per test:</span>
            <span class="value"
              >{{ testReport()!.summary.averageTimePerTest.toFixed(2) }}ms</span
            >
          </div>
        </div>

        <div class="categories">
          @for (category of getCategories(); track category) {
          <div class="category-section">
            <h4>{{ category }}</h4>
            @for (subcategory of getSubcategories(category); track subcategory)
            {
            <div class="subcategory-section">
              <h5>{{ subcategory }}</h5>
              @for (test of getCategoryTests(category, subcategory); track
              test.title) {
              <div class="test-result" [class]="test.status">
                <span class="status-icon">{{
                  getStatusIcon(test.status)
                }}</span>
                <span class="test-title">{{ test.title }}</span>
                <span class="duration">{{ test.duration }}ms</span>
                @if (test.failureMessages.length > 0) {
                <div class="failure-messages">
                  @for (msg of test.failureMessages; track $index) {
                  <pre>{{ msg }}</pre>
                  }
                </div>
                }
              </div>
              }
            </div>
            }
          </div>
          }
        </div>
      </div>
      } @if (error()) {
      <div class="error">{{ error() }}</div>
      }

      <!-- Navigation -->
      <div class="navigation-footer">
        <button class="secondary-button" (click)="goBack()">
          ← Back to Test Cases
        </button>
        @if (testReport()) {
        <button class="next-button" (click)="goToDashboard()">
          View Dashboard →
        </button>
        }
      </div>
    </div>
  `,
  styles: [
    `
      .test-runner-container {
        padding: 20px;
        max-width: 1200px;
        margin: 0 auto;
      }

      h2 {
        margin-bottom: 24px;
        color: #333;
      }

      h3 {
        margin-top: 32px;
        margin-bottom: 16px;
        color: #555;
      }

      .selection-controls {
        display: flex;
        gap: 12px;
        margin-bottom: 16px;
        align-items: center;
        flex-wrap: wrap;
      }

      .selection-count {
        margin-left: auto;
        font-weight: 500;
        color: #666;
      }

      .grouped-test-list {
        border: 1px solid #ddd;
        border-radius: 8px;
        max-height: 500px;
        overflow-y: auto;
        background: white;
      }

      .category-group {
        border-bottom: 1px solid #e5e7eb;
      }

      .category-group:last-child {
        border-bottom: none;
      }

      .category-header {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 14px 16px;
        background: #f9fafb;
        cursor: pointer;
        transition: background 0.2s;
        font-weight: 600;
        user-select: none;
        border-bottom: 1px solid #e5e7eb;
      }

      .category-header:hover {
        background: #f3f4f6;
      }

      .expand-icon {
        font-size: 12px;
        color: #6b7280;
        width: 16px;
        display: inline-block;
      }

      .category-title {
        font-size: 15px;
        color: #374151;
      }

      .category-stats {
        font-size: 13px;
        color: #6b7280;
        font-weight: 500;
      }

      .category-action {
        padding: 4px 12px;
        font-size: 12px;
        border: 1px solid #d1d5db;
        background: white;
        border-radius: 4px;
        cursor: pointer;
        transition: all 0.2s;
      }

      .category-action:hover {
        background: #f9fafb;
        border-color: #9ca3af;
      }

      .category-action:first-of-type {
        margin-left: auto;
      }

      .category-action + .category-action {
        margin-left: 8px;
      }

      .subcategories-container {
        background: #ffffff;
      }

      .subcategory-group {
        border-bottom: 1px solid #f3f4f6;
      }

      .subcategory-group:last-child {
        border-bottom: none;
      }

      .subcategory-header {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 12px 16px 12px 32px;
        background: #fafbfc;
        cursor: pointer;
        transition: background 0.2s;
        user-select: none;
      }

      .subcategory-header:hover {
        background: #f3f4f6;
      }

      .subcategory-title {
        font-weight: 500;
        color: #4b5563;
        font-size: 14px;
      }

      .test-count {
        margin-left: auto;
        font-size: 12px;
        color: #6b7280;
        background: #e5e7eb;
        padding: 2px 8px;
        border-radius: 12px;
      }

      .tests-container {
        background: white;
        padding: 4px 0;
      }

      .test-item {
        padding: 10px 16px 10px 60px;
        border-bottom: 1px solid #f9fafb;
      }

      .test-item:last-child {
        border-bottom: none;
      }

      .test-item label {
        display: flex;
        align-items: center;
        gap: 12px;
        cursor: pointer;
      }

      .test-item input[type='checkbox'] {
        width: 16px;
        height: 16px;
      }

      .test-name {
        flex: 1;
        font-size: 13px;
        color: #374151;
      }

      .run-controls {
        margin-top: 16px;
        display: flex;
        gap: 12px;
      }

      button {
        padding: 10px 20px;
        border: 1px solid #ddd;
        border-radius: 6px;
        background: white;
        cursor: pointer;
        font-size: 14px;
        transition: all 0.2s;
      }

      button:hover:not(:disabled) {
        background: #f9fafb;
        border-color: #999;
      }

      button:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }

      .run-button {
        padding: 10px 24px;
        border-radius: 8px;
        border: none;
        background: #3b82f6;
        color: #ffffff;
        font-size: 1rem;
        font-weight: 500;
        cursor: pointer;
        transition: background 0.2s ease;
      }

      .run-button:hover:not(:disabled) {
        background: #2563eb;
        border-color: #2563eb;
      }

      .run-all-button {
        padding: 10px 24px;
        border-radius: 8px;
        border: none;
        background: #10b981;
        color: #ffffff;
        font-size: 1rem;
        font-weight: 500;
        cursor: pointer;
        transition: background 0.2s ease;
      }

      .run-all-button:hover:not(:disabled) {
        background: #059669;
        border-color: #059669;
      }

      .execution-status {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 16px;
        background: #fef3c7;
        border-radius: 8px;
        margin-top: 16px;
      }

      .spinner {
        width: 20px;
        height: 20px;
        border: 3px solid #f3f3f3;
        border-top: 3px solid #3b82f6;
        border-radius: 50%;
        animation: spin 1s linear infinite;
      }

      @keyframes spin {
        0% {
          transform: rotate(0deg);
        }
        100% {
          transform: rotate(360deg);
        }
      }

      .test-results {
        margin-top: 32px;
        background: #f9fafb;
        padding: 20px;
        border-radius: 8px;
      }

      .summary {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
        gap: 12px;
        margin-bottom: 24px;
      }

      .summary-item {
        background: white;
        padding: 12px;
        border-radius: 6px;
        border-left: 4px solid #ddd;
      }

      .summary-item.passed {
        border-left-color: #10b981;
      }

      .summary-item.failed {
        border-left-color: #ef4444;
      }

      .summary-item.skipped {
        border-left-color: #f59e0b;
      }

      .summary-item .label {
        display: block;
        font-size: 12px;
        color: #666;
        margin-bottom: 4px;
      }

      .summary-item .value {
        display: block;
        font-size: 20px;
        font-weight: 600;
      }

      .category-section {
        margin-bottom: 24px;
        background: white;
        padding: 16px;
        border-radius: 8px;
      }

      .category-section h4 {
        margin: 0 0 16px 0;
        color: #333;
        font-size: 18px;
      }

      .subcategory-section {
        margin-bottom: 16px;
      }

      .subcategory-section h5 {
        margin: 0 0 12px 0;
        color: #555;
        font-size: 14px;
        font-weight: 600;
      }

      .test-result {
        padding: 8px 12px;
        margin-bottom: 8px;
        border-radius: 4px;
        display: grid;
        grid-template-columns: 24px 1fr auto;
        gap: 12px;
        align-items: start;
      }

      .test-result.passed {
        background: #d1fae5;
      }

      .test-result.failed {
        background: #fee2e2;
      }

      .test-result.pending {
        background: #fef3c7;
      }

      .status-icon {
        font-size: 16px;
      }

      .test-title {
        font-size: 14px;
      }

      .duration {
        font-size: 12px;
        color: #666;
      }

      .failure-messages {
        grid-column: 2 / -1;
        margin-top: 8px;
      }

      .failure-messages pre {
        background: #1f2937;
        color: #f3f4f6;
        padding: 12px;
        border-radius: 4px;
        font-size: 12px;
        overflow-x: auto;
        margin: 4px 0;
      }

      .loading,
      .no-tests,
      .error {
        padding: 16px;
        text-align: center;
        color: #666;
      }

      .error {
        background: #fee2e2;
        color: #991b1b;
        border-radius: 6px;
        margin-top: 16px;
      }

      .navigation-footer {
        display: flex;
        gap: 12px;
        justify-content: center;
        margin-top: 32px;
        padding-top: 24px;
        border-top: 1px solid #e5e7eb;
      }

      .secondary-button {
        padding: 12px 24px;
        border-radius: 8px;
        border: 1px solid #d1d5db;
        background: white;
        color: #374151;
        cursor: pointer;
        font-size: 16px;
        font-weight: 500;
        transition: all 0.2s;
      }

      .secondary-button:hover {
        background: #f9fafb;
        border-color: #9ca3af;
      }

      .next-button {
        padding: 10px 24px;
        border-radius: 8px;
        border: none;
        background: #10b981;
        color: #ffffff;
        font-size: 1rem;
        font-weight: 500;
        cursor: pointer;
        transition: background 0.2s ease;
      }

      .next-button:hover:not(:disabled) {
        background: #059669;
        border-color: #059669;
      }
    `,
  ],
})
export class TestRunnerStepComponent implements OnInit {
  testCases = signal<ParsedTestCase[]>([]);
  groupedTestCases = signal<GroupedTestCases[]>([]);
  categorization = signal<TestCategory[]>([]);
  testReport = signal<TestReport | null>(null);
  isRunning = signal(false);
  isLoadingTests = signal(false);
  selectedCount = signal(0);
  error = signal<string | null>(null);
  expandedCategories = signal(new Set<string>());
  expandedSubcategories = signal(new Set<string>());

  constructor(
    private wizardState: WizardStateService,
    private testExecutionService: TestExecutionService,
    private jestParser: JestParserService,
    private router: Router
  ) {}

  ngOnInit() {
    this.loadTestCases();
  }

  async loadTestCases() {
    this.isLoadingTests.set(true);
    const testFile = this.wizardState.generatedTestFile();

    if (!testFile) {
      this.isLoadingTests.set(false);
      return;
    }

    try {
      // Parse test file to extract test case names
      const testNames = this.jestParser.extractTestNames(testFile);

      const cases: ParsedTestCase[] = testNames.map((name) => ({
        name,
        selected: true, // Default to all selected
      }));

      this.testCases.set(cases);

      // Wait for categorization before showing tests
      const spec = this.wizardState.getUpload();
      if (spec && spec.rawText) {
        await this.categorizeTestsSync(spec.rawText, testFile);
      }

      // Update counts and grouping after categorization is complete
      this.updateSelectedCount();
      this.updateGroupedTests();
    } catch (err) {
      this.error.set('Failed to parse test cases: ' + (err as Error).message);
    } finally {
      this.isLoadingTests.set(false);
    }
  }

  updateGroupedTests() {
    const tests = this.testCases();
    const grouped = new Map<string, Map<string, ParsedTestCase[]>>();

    tests.forEach(test => {
      const category = test.category || 'Uncategorized';
      const subcategory = test.subcategory || 'General';

      if (!grouped.has(category)) {
        grouped.set(category, new Map());
      }

      const subcategories = grouped.get(category)!;
      if (!subcategories.has(subcategory)) {
        subcategories.set(subcategory, []);
      }

      subcategories.get(subcategory)!.push(test);
    });

    const result: GroupedTestCases[] = Array.from(grouped.entries()).map(([category, subcategories]) => ({
      category,
      subcategories: Array.from(subcategories.entries()).map(([name, tests]) => ({
        name,
        tests
      }))
    }));

    this.groupedTestCases.set(result);
  }

  categorizeTestsSync(openapiSpec: string, testCases: string): Promise<void> {
    return new Promise((resolve) => {
      this.testExecutionService
        .categorizeTests({
          openapiSpec,
          testCases,
        })
        .subscribe({
          next: (categories) => {
            this.categorization.set(categories);

            // Update test cases with categories
            const updated = this.testCases().map((tc) => {
              const cat = categories.find(
                (c) => tc.name.includes(c.title) || c.title.includes(tc.name)
              );
              if (cat) {
                return {
                  ...tc,
                  category: cat.category,
                  subcategory: cat.subcategory,
                };
              }
              return tc;
            });
            this.testCases.set(updated);
            resolve();
          },
          error: (err) => {
            console.warn('Failed to categorize tests:', err);
            // Continue without categorization even if it fails
            resolve();
          },
        });
    });
  }

  categorizeTests(openapiSpec: string, testCases: string) {
    this.testExecutionService
      .categorizeTests({
        openapiSpec,
        testCases,
      })
      .subscribe({
        next: (categories) => {
          this.categorization.set(categories);

          // Update test cases with categories
          const updated = this.testCases().map((tc) => {
            const cat = categories.find(
              (c) => tc.name.includes(c.title) || c.title.includes(tc.name)
            );
            if (cat) {
              return {
                ...tc,
                category: cat.category,
                subcategory: cat.subcategory,
              };
            }
            return tc;
          });
          this.testCases.set(updated);
          this.updateGroupedTests();
        },
        error: (err) => {
          console.warn('Failed to categorize tests:', err);
          // Continue without categorization
        },
      });
  }

  toggleCategory(category: string) {
    const current = new Set(this.expandedCategories());
    if (current.has(category)) {
      current.delete(category);
    } else {
      current.add(category);
    }
    this.expandedCategories.set(current);
  }

  toggleSubcategory(key: string) {
    const current = new Set(this.expandedSubcategories());
    if (current.has(key)) {
      current.delete(key);
    } else {
      current.add(key);
    }
    this.expandedSubcategories.set(current);
  }

  isCategoryExpanded(category: string): boolean {
    return this.expandedCategories().has(category);
  }

  isSubcategoryExpanded(key: string): boolean {
    return this.expandedSubcategories().has(key);
  }

  expandAll() {
    const categories = new Set<string>();
    const subcategories = new Set<string>();

    this.groupedTestCases().forEach(group => {
      categories.add(group.category);
      group.subcategories.forEach(sub => {
        subcategories.add(group.category + '-' + sub.name);
      });
    });

    this.expandedCategories.set(categories);
    this.expandedSubcategories.set(subcategories);
  }

  collapseAll() {
    this.expandedCategories.set(new Set());
    this.expandedSubcategories.set(new Set());
  }

  getCategoryTestCount(group: GroupedTestCases): number {
    return group.subcategories.reduce((sum, sub) => sum + sub.tests.length, 0);
  }

  getCategorySelectedCount(group: GroupedTestCases): number {
    return group.subcategories.reduce(
      (sum, sub) => sum + sub.tests.filter(t => t.selected).length,
      0
    );
  }

  selectAllInCategory(category: string) {
    const updated = this.testCases().map(tc =>
      tc.category === category ? { ...tc, selected: true } : tc
    );
    this.testCases.set(updated);
    this.updateSelectedCount();
    this.updateGroupedTests();
  }

  deselectAllInCategory(category: string) {
    const updated = this.testCases().map(tc =>
      tc.category === category ? { ...tc, selected: false } : tc
    );
    this.testCases.set(updated);
    this.updateSelectedCount();
    this.updateGroupedTests();
  }

  selectAll() {
    const updated = this.testCases().map((tc) => ({ ...tc, selected: true }));
    this.testCases.set(updated);
    this.updateSelectedCount();
    this.updateGroupedTests();
  }

  deselectAll() {
    const updated = this.testCases().map((tc) => ({ ...tc, selected: false }));
    this.testCases.set(updated);
    this.updateSelectedCount();
    this.updateGroupedTests();
  }

  updateSelectedCount() {
    const count = this.testCases().filter((tc) => tc.selected).length;
    this.selectedCount.set(count);
  }

  onTestToggle() {
    this.updateSelectedCount();
    this.updateGroupedTests();
  }

  runSelectedTests() {
    const selected = this.testCases().filter((tc) => tc.selected);
    if (selected.length === 0) return;

    // Create pattern for Jest (regex with OR operator)
    const pattern = selected
      .map((tc) => tc.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('|');
    this.runTests(pattern);
  }

  runAllTests() {
    this.runTests();
  }

  private runTests(testNamePattern?: string) {
    this.isRunning.set(true);
    this.error.set(null);
    this.testReport.set(null);

    // Get actual test file path from wizard state
    const testFilePath = this.wizardState.testFilePath();

    this.testExecutionService
      .runTests({
        testFilePath,
        categorization: this.categorization(),
        testNamePattern,
      })
      .subscribe({
        next: (response) => {
          const report = response.report;
          const reportPath = response.reportPath || null;

          this.testReport.set(report);

          // Save report to wizard state for dashboard
          this.wizardState.setTestReport(report, reportPath);

          this.isRunning.set(false);
        },
        error: (err) => {
          this.error.set('Failed to run tests: ' + err.message);
          this.isRunning.set(false);
        },
      });
  }

  getCategories(): string[] {
    const report = this.testReport();
    return report ? Object.keys(report.categories) : [];
  }

  getSubcategories(category: string): string[] {
    const report = this.testReport();
    return report ? Object.keys(report.categories[category]) : [];
  }

  getCategoryTests(category: string, subcategory: string) {
    const report = this.testReport();
    return report ? report.categories[category][subcategory].tests : [];
  }

  getStatusIcon(status: string): string {
    switch (status) {
      case 'passed':
        return '✓';
      case 'failed':
        return '✗';
      case 'pending':
        return '○';
      default:
        return '•';
    }
  }

  goBack() {
    this.router.navigate([''], { queryParams: { step: 'test-cases' } });
  }

  goToDashboard() {
    this.router.navigate([''], { queryParams: { step: 'dashboard' } });
  }
}
