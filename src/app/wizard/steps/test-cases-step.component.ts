import { Component, OnInit, computed, signal } from '@angular/core';
import { Router } from '@angular/router';
import { WizardStateService } from '../wizard-state.service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  JestParserService,
  TestCase,
  TestSummary,
} from '../../services/jest-parser.service';

@Component({
  standalone: true,
  selector: 'app-test-cases-step',
  imports: [CommonModule, FormsModule],
  template: `
    <div class="test-cases-container">
      <h2>Test Cases Overview</h2>

      @if (testCases().length > 0) {
      <!-- Summary Cards -->
      <div class="summary-cards">
        <div class="summary-card">
          <div class="card-value">{{ summary().totalTests }}</div>
          <div class="card-label">Total Test Cases</div>
        </div>
        <div class="summary-card">
          <div class="card-value">{{ summary().endpoints.length }}</div>
          <div class="card-label">Unique Endpoints</div>
        </div>
        <div class="summary-card">
          <div class="card-value">{{ summary().methods.length }}</div>
          <div class="card-label">HTTP Methods</div>
        </div>
        <div class="summary-card">
          <div class="card-value">
            {{ Object.keys(summary().categories).length }}
          </div>
          <div class="card-label">Categories</div>
        </div>
      </div>

      <!-- Filters -->
      <div class="filters">
        <div class="filter-group">
          <label for="categoryFilter">Filter by Category:</label>
          <select
            id="categoryFilter"
            [(ngModel)]="selectedCategory"
            (change)="applyFilters()"
          >
            <option value="all">All Categories</option>
            @for (category of categories(); track category) {
            <option [value]="category">{{ category }}</option>
            }
          </select>
        </div>

        <div class="filter-group">
          <label for="searchFilter">Search:</label>
          <input
            id="searchFilter"
            type="text"
            [(ngModel)]="searchTerm"
            (input)="applyFilters()"
            placeholder="Search test descriptions..."
          />
        </div>
      </div>

      <!-- Test Cases Table -->
      <div class="table-container">
        <table class="test-cases-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Description</th>
              <th>Category</th>
              <th>Endpoint</th>
              <th>Method</th>
              <th>Expected Status</th>
            </tr>
          </thead>
          <tbody>
            @for (testCase of filteredTestCases(); track testCase.id) {
            <tr>
              <td>{{ testCase.id }}</td>
              <td class="description-cell">
                @if (testCase.parent) {
                <span class="parent-hint">{{ testCase.parent }} › </span>
                }
                {{ testCase.description }}
              </td>
              <td>
                <span
                  [class]="
                    'category-badge category-' +
                    getCategoryClass(testCase.category)
                  "
                >
                  {{ testCase.category }}
                </span>
              </td>
              <td>
                <code>{{ testCase.endpoint }}</code>
              </td>
              <td>
                @if (testCase.method !== 'N/A') {
                <span
                  [class]="
                    'method-badge method-' + testCase.method.toLowerCase()
                  "
                >
                  {{ testCase.method }}
                </span>
                } @else {
                <span class="na-text">—</span>
                }
              </td>
              <td>
                @if (testCase.expectedStatus) {
                <span
                  [class]="
                    'status-badge status-' +
                    getStatusClass(testCase.expectedStatus)
                  "
                >
                  {{ testCase.expectedStatus }}
                </span>
                } @else {
                <span class="na-text">—</span>
                }
              </td>
            </tr>
            }
          </tbody>
        </table>

        @if (filteredTestCases().length === 0) {
        <div class="no-results">
          <p>No test cases match your filters.</p>
        </div>
        }
      </div>

      <!-- Category Distribution -->
      <div class="category-distribution">
        <h3>Test Distribution by Category</h3>
        <div class="distribution-bars">
          @for (item of getCategoryDistribution(); track item.category) {
          <div class="distribution-item">
            <div class="distribution-label">
              <span>{{ item.category }}</span>
              <span class="distribution-count">{{ item.count }}</span>
            </div>
            <div class="distribution-bar-container">
              <div
                class="distribution-bar"
                [style.width.%]="(item.count / summary().totalTests) * 100"
              ></div>
            </div>
          </div>
          }
        </div>
      </div>

      <!-- Navigation -->
      <div class="action-footer">
        <button class="secondary-button" (click)="goBack()">
          ← Back to Generate
        </button>
        <button class="next-button" (click)="goToTestRunner()">
          Run Tests →
        </button>
      </div>
      } @else {
      <div class="empty-state">
        <p>No test cases found. Please generate tests first.</p>
        <button class="primary-button" (click)="goToGenerate()">
          Go to Generate Step
        </button>
      </div>
      }
    </div>
  `,
  styles: [
    `
      .test-cases-container {
        max-width: 1400px;
        margin: 0 auto;
        padding: 20px;
      }

      h2 {
        margin-bottom: 24px;
        color: #1f2937;
      }

      /* Summary Cards */
      .summary-cards {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 16px;
        margin-bottom: 24px;
      }

      .summary-card {
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        border-radius: 12px;
        padding: 24px;
        color: white;
        box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
      }

      .card-value {
        font-size: 36px;
        font-weight: bold;
        margin-bottom: 8px;
      }

      .card-label {
        font-size: 14px;
        opacity: 0.9;
      }

      /* Filters */
      .filters {
        background: white;
        border: 1px solid #e5e7eb;
        border-radius: 12px;
        padding: 20px;
        margin-bottom: 24px;
        display: grid;
        grid-template-columns: 1fr 2fr;
        gap: 20px;
        align-items: flex-end;
      }

      .filter-group {
        min-width: 200px;
      }

      .filter-group label {
        display: block;
        margin-bottom: 8px;
        font-weight: 500;
        color: #374151;
      }

      .filter-group select,
      .filter-group input {
        width: 100%;
        padding: 10px;
        border: 1px solid #d1d5db;
        border-radius: 6px;
        font-size: 14px;
      }

      /* Action Buttons */
      .action-buttons {
        display: flex;
        gap: 12px;
        margin-bottom: 16px;
      }

      .action-buttons button {
        padding: 10px 20px;
        border-radius: 8px;
        font-size: 16px;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.2s;
        border: none;
      }

      .action-buttons button:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }

      .primary-button {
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

      .primary-button:hover:not(:disabled) {
        background: #059669;
        border-color: #059669;
      }

      .secondary-button {
        background: #2196f3;
        color: white;
      }

      .secondary-button:hover:not(:disabled) {
        background: #1976d2;
      }

      .secondary-button:disabled {
        background: #bbdefb;
      }

      /* Table */
      .table-container {
        background: white;
        border: 1px solid #e5e7eb;
        border-radius: 12px;
        overflow: hidden;
        margin-bottom: 24px;
      }

      .test-cases-table {
        width: 100%;
        border-collapse: collapse;
      }

      .test-cases-table thead {
        background: #f9fafb;
      }

      .test-cases-table th {
        padding: 12px 16px;
        text-align: left;
        font-weight: 600;
        color: #374151;
        border-bottom: 2px solid #e5e7eb;
        font-size: 14px;
      }

      .test-cases-table td {
        padding: 12px 16px;
        border-bottom: 1px solid #f3f4f6;
        font-size: 14px;
        color: #1f2937;
      }

      .test-cases-table tbody tr:hover {
        background: #f9fafb;
      }

      .test-cases-table tbody tr.selected-row {
        background-color: #e3f2fd;
      }

      .description-cell {
        max-width: 400px;
      }

      .parent-hint {
        color: #9ca3af;
        font-size: 12px;
      }

      /* Badges */
      .category-badge {
        padding: 4px 12px;
        border-radius: 12px;
        font-size: 12px;
        font-weight: 500;
        display: inline-block;
      }

      .category-authentication {
        background: #fce7f3;
        color: #9f1239;
      }
      .category-validation {
        background: #dbeafe;
        color: #1e40af;
      }
      .category-error {
        background: #fee2e2;
        color: #991b1b;
      }
      .category-security {
        background: #fef3c7;
        color: #92400e;
      }
      .category-performance {
        background: #f3e8ff;
        color: #6b21a8;
      }
      .category-integration {
        background: #ccfbf1;
        color: #115e59;
      }
      .category-functional {
        background: #d1fae5;
        color: #065f46;
      }
      .category-response {
        background: #e0e7ff;
        color: #3730a3;
      }
      .category-general {
        background: #f3f4f6;
        color: #374151;
      }

      .method-badge {
        padding: 4px 8px;
        border-radius: 4px;
        font-size: 11px;
        font-weight: 600;
        text-transform: uppercase;
      }

      .method-get {
        background: #d1fae5;
        color: #065f46;
      }
      .method-post {
        background: #dbeafe;
        color: #1e40af;
      }
      .method-put {
        background: #fef3c7;
        color: #92400e;
      }
      .method-delete {
        background: #fee2e2;
        color: #991b1b;
      }
      .method-patch {
        background: #f3e8ff;
        color: #6b21a8;
      }

      .status-badge {
        padding: 4px 8px;
        border-radius: 4px;
        font-size: 12px;
        font-weight: 600;
      }

      .status-success {
        background: #d1fae5;
        color: #065f46;
      }
      .status-redirect {
        background: #dbeafe;
        color: #1e40af;
      }
      .status-client-error {
        background: #fef3c7;
        color: #92400e;
      }
      .status-server-error {
        background: #fee2e2;
        color: #991b1b;
      }

      .na-text {
        color: #9ca3af;
        font-style: italic;
      }

      code {
        background: #f3f4f6;
        padding: 2px 6px;
        border-radius: 4px;
        font-size: 12px;
        font-family: 'Courier New', monospace;
      }

      /* Category Distribution */
      .category-distribution {
        background: white;
        border: 1px solid #e5e7eb;
        border-radius: 12px;
        padding: 20px;
        margin-bottom: 24px;
      }

      .category-distribution h3 {
        margin-top: 0;
        margin-bottom: 16px;
        color: #374151;
        font-size: 18px;
      }

      .distribution-bars {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      .distribution-item {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }

      .distribution-label {
        display: flex;
        justify-content: space-between;
        font-size: 14px;
        color: #374151;
      }

      .distribution-count {
        font-weight: 600;
        color: #6b7280;
      }

      .distribution-bar-container {
        background: #f3f4f6;
        border-radius: 4px;
        height: 24px;
        overflow: hidden;
      }

      .distribution-bar {
        background: linear-gradient(90deg, #667eea 0%, #764ba2 100%);
        height: 100%;
        transition: width 0.3s ease;
      }

      /* Empty State */
      .empty-state,
      .no-results {
        text-align: center;
        padding: 60px 20px;
        color: #6b7280;
      }

      /* Action Footer */
      .action-footer {
        display: flex;
        gap: 12px;
        justify-content: center;
        margin-top: 24px;
      }

      .secondary-button {
        background: white;
        color: #374151;
        padding: 12px 24px;
        border-radius: 8px;
        font-size: 16px;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.2s;
        border: none;
      }

      .secondary-button:hover {
        background: #f9fafb;
      }

      .next-button {
        padding: 12px 24px;
        border-radius: 8px;
        border: 1px solid #10b981;
        background: #10b981;
        color: white;
        cursor: pointer;
        font-size: 16px;
        font-weight: 500;
        transition: background 0.2s;
      }

      .next-button:hover {
        background: #059669;
        border-color: #059669;
      }
    `,
  ],
})
export class TestCasesStepComponent implements OnInit {
  testCases = signal<TestCase[]>([]);
  filteredTestCases = signal<TestCase[]>([]);
  summary = signal<TestSummary>({
    totalTests: 0,
    totalDescribeBlocks: 0,
    categories: {},
    endpoints: [],
    methods: [],
  });

  selectedCategory = 'all';
  searchTerm = '';

  // Expose Object for template
  Object = Object;

  categories = computed(() => Object.keys(this.summary().categories).sort());

  constructor(
    private state: WizardStateService,
    private router: Router,
    private jestParser: JestParserService
  ) {}

  ngOnInit() {
    const testFile = this.state.generatedTestFile();

    if (!testFile) {
      this.router.navigate([''], { queryParams: { step: 'generate' } });
      return;
    }

    // Parse the test file and filter to only tests (no describe blocks)
    const parsedTests = this.jestParser.parseTestFile(testFile);
    const testsOnly = this.jestParser.getTestsOnly(parsedTests);

    this.testCases.set(testsOnly);
    this.filteredTestCases.set(testsOnly);

    // Generate summary (only for tests)
    const summary = this.jestParser.generateSummary(testsOnly);
    this.summary.set(summary);
  }

  applyFilters() {
    let filtered = [...this.testCases()];

    // Filter by category
    if (this.selectedCategory !== 'all') {
      filtered = filtered.filter((tc) => tc.category === this.selectedCategory);
    }

    // Filter by search term
    if (this.searchTerm.trim()) {
      const term = this.searchTerm.toLowerCase();
      filtered = filtered.filter(
        (tc) =>
          tc.description.toLowerCase().includes(term) ||
          tc.endpoint.toLowerCase().includes(term) ||
          tc.category.toLowerCase().includes(term)
      );
    }

    this.filteredTestCases.set(filtered);
  }

  getCategoryDistribution(): { category: string; count: number }[] {
    return Object.entries(this.summary().categories)
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);
  }

  getCategoryClass(category: string): string {
    return category.toLowerCase().replace(/\s+/g, '-');
  }

  getStatusClass(status: number): string {
    if (status >= 200 && status < 300) return 'success';
    if (status >= 300 && status < 400) return 'redirect';
    if (status >= 400 && status < 500) return 'client-error';
    if (status >= 500) return 'server-error';
    return '';
  }

  goBack() {
    this.router.navigate([''], { queryParams: { step: 'generate' } });
  }

  goToGenerate() {
    this.router.navigate([''], { queryParams: { step: 'generate' } });
  }

  goToTestRunner() {
    this.router.navigate([''], { queryParams: { step: 'test-runner' } });
  }
}
