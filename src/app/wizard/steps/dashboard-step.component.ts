import {
  Component,
  OnInit,
  OnDestroy,
  signal,
  effect,
  ViewChild,
  ElementRef,
  AfterViewInit,
} from '@angular/core';
import { Router } from '@angular/router';
import { WizardStateService } from '../wizard-state.service';
import {
  TestExecutionService,
  TestReport,
} from '../../services/test-execution.service';
import { TestGenerationService } from '../../services/test-generation.service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Chart, registerables } from 'chart.js';
import ChartDataLabels from 'chartjs-plugin-datalabels';

// Register Chart.js components and plugins
Chart.register(...registerables);
Chart.register(ChartDataLabels);

const resolveNumericValue = (ctx: any) => {
  const raw = ctx?.dataset?.data?.[ctx?.dataIndex];
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : 0;
  }
  if (typeof raw === 'string' && raw.trim() !== '') {
    const parsed = parseFloat(raw);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
};

Chart.defaults.set('plugins.datalabels', {
  display: true,
  color: '#0f172a',
  anchor: 'end',
  align: 'top', // place label above bar
  offset: 6, // small padding
  clamp: true, // keeps label visible near chart top
  clip: false,
  font: { weight: '600', size: 11 },
  formatter: (value: any) => {
    const numeric =
      typeof value === 'number'
        ? value
        : typeof value === 'string'
        ? parseFloat(value)
        : NaN;
    return Number.isFinite(numeric) && numeric > 0 ? numeric.toString() : '';
  },
});

Chart.defaults.set('layout', { padding: { top: 20 } });
Chart.defaults.elements.bar.borderRadius = 6;
Chart.defaults.elements.bar.borderSkipped = false;
@Component({
  standalone: true,
  selector: 'app-dashboard-step',
  imports: [CommonModule, FormsModule],
  template: `
    <div class="dashboard-container">
      <h1>API Test Analytics Dashboard</h1>
      <p class="lead">
        End-to-end visibility into API quality, test coverage, and performance
        efficiency.
      </p>

      <!-- Tabs -->
      <div class="tabs">
        <button
          class="tablink"
          [class.active]="activeTab === 'Overview'"
          (click)="openTab('Overview')"
        >
          Overview
        </button>
        <button
          class="tablink"
          [class.active]="activeTab === 'APIAnalysis'"
          (click)="openTab('APIAnalysis')"
        >
          API Analysis
        </button>
        <button
          class="tablink"
          [class.active]="activeTab === 'PerformanceMetrics'"
          (click)="openTab('PerformanceMetrics')"
        >
          Performance Metrics
        </button>
        <button
          class="tablink"
          [class.active]="activeTab === 'LLMEvaluation'"
          (click)="openTab('LLMEvaluation')"
        >
          LLM Model Evaluation
        </button>
      </div>

      <!-- Loading State -->
      @if (isLoading()) {
      <div class="loading-container">
        <div class="spinner"></div>
        <p>Loading test report...</p>
      </div>
      }

      <!-- Error State -->
      @if (error() && !isLoading()) {
      <div class="error-banner">
        <strong>Error:</strong> {{ error() }}
        <button (click)="loadReport()" class="retry-button">Retry</button>
      </div>
      }

      <!-- Overview Tab -->
      @if (activeTab === 'Overview' && testReport() && !isLoading()) {
      <div class="tabcontent active">
        <div class="grid" style="margin-bottom: 14px;">
          <!-- Card 1: Pass Rate -->
          <div class="card">
            <h4 style="margin: 0 0 8px 0">Pass Rate</h4>
            <div class="overview-stats">
              <div class="accuracy-value">{{ accuracy() }}%</div>
            </div>
          </div>

          <!-- Card 2: Test Results -->
          <div class="card test-results">
            <h4>Test Results</h4>

            <!-- Total -->
            <div class="kpi total">
              <h3>Total</h3>
              <div class="value">{{ totalTests() }}</div>
            </div>

            <!-- Passed -->
            <div class="kpi passed">
              <h3>Passed</h3>
              <div class="value">{{ totalPassed() }}</div>
            </div>

            <!-- Failed -->
            <div class="kpi failed">
              <h3>Failed</h3>
              <div class="value">{{ totalFailed() }}</div>
            </div>

            <!-- Skipped -->
            <div class="kpi skipped">
              <h3>Skipped</h3>
              <div class="value">{{ totalSkipped() }}</div>
            </div>
          </div>

          <!-- Card 3: Execution Time -->
          <div class="card">
            <h4 style="margin: 0 0 8px 0">Execution Time</h4>
            <div class="kpi">
              <h3>Total Time</h3>
              <div class="value">{{ totalExecTime() }}</div>
            </div>
            <div class="kpi">
              <h3>Average per Test</h3>
              <div class="value">{{ avgExecTime() }}</div>
            </div>
            <div class="kpi">
              <h3>Last Run</h3>
              <div class="value">{{ lastRun() }}</div>
            </div>
          </div>
        </div>

        <div class="card" style="margin-top: 14px;">
          <h3 style="margin: 0 0 8px 0">Pass / Fail by Category</h3>
          <div class="chart-container bar-chart">
            <canvas
              #overviewChart
              class="chart-canvas"
              height="400"
              [class.chart-canvas-hidden]="overviewHasData() === false"
            ></canvas>
            @if (overviewHasData() === false) {
            <div class="chart-placeholder">{{ noDataMessage }}</div>
            }
          </div>
          <div class="legend" style="margin-top: 10px;">
            <div>
              <span class="dot" style="background: #28a745"></span>Passed
            </div>
            <div>
              <span class="dot" style="background: #dc3545"></span>Failed
            </div>
            <div>
              <span class="dot" style="background: #ffc107"></span>Skipped
            </div>
          </div>
          <div class="sub">
            High-level distribution of outcomes across your test categories.
          </div>
        </div>
      </div>
      }

      <!-- API Analysis Tab -->
      @if (activeTab === 'APIAnalysis' && testReport() && !isLoading()) {
      <div class="tabcontent active">
        <div
          style="display: flex; justify-content: space-between; align-items: center;"
        >
          <h3 style="margin: 0">API-wise Test Result Summary</h3>
          <div style="display: flex; gap: 12px; align-items: center;">
            <label style="font-weight: 600">Section</label>
            <select
              [(ngModel)]="selectedAPISection"
              (change)="onAPISectionChange()"
            >
              <option value="apiSummary">API-wise Test Result Summary</option>
              <option value="methodPassRate">Method Type pass rate</option>
              <option value="endpointPerf">
                Endpoint-wise Performance Comparison
              </option>
              <option value="assertions">Assertions (Passed VS Failed)</option>
              <option value="topFailed">
                Top Failed Endpoints (By Frequency Or Severity)
              </option>
            </select>
          </div>
        </div>

        <!-- API Summary Section -->
        @if (selectedAPISection === 'apiSummary') {
        <div style="margin-top: 14px;">
          <div
            style="display: flex; justify-content: space-between; align-items: center;"
          >
            <h4 style="margin: 0">Test Case Metrics</h4>
            <div style="display: flex; gap: 8px; align-items: center;">
              <label>Category</label>
              <select [(ngModel)]="selectedCategory" (change)="applyFilters()">
                <option value="All">All</option>
                @for (cat of categories(); track cat) {
                <option [value]="cat">{{ cat }}</option>
                }
              </select>
              <label>Status</label>
              <select [(ngModel)]="selectedStatus" (change)="applyFilters()">
                <option value="All">All</option>
                <option value="passed">Passed</option>
                <option value="failed">Failed</option>
                <option value="skipped">Skipped</option>
              </select>
              <button class="primary" (click)="resetFilters()">Reset</button>
            </div>
          </div>

          <div class="grid" style="margin-top: 14px;">
            <div class="card" style="grid-column: span 2;">
              <div
                style="display: flex; justify-content: space-between; align-items: center;"
              >
                <h4 style="margin: 0">Detailed Test Cases</h4>
                <div class="small">
                  Showing <span>{{ filteredTestsCount() }}</span> results
                </div>
              </div>
              <div
                style="display:flex; gap: 8px; align-items:center; margin: 8px 0;"
              >
                <input
                  type="text"
                  placeholder="Search test cases..."
                  [(ngModel)]="searchTerm"
                  (input)="applyFilters()"
                />
              </div>
              <div class="table-container">
                <table>
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th>Subcategory</th>
                      <th>Test Case</th>
                      <th>Status</th>
                      <th>Last Run</th>
                      <th>View Test Case</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (test of pagedTests(); track test.title) {
                    <tr>
                      <td>{{ test.category }}</td>
                      <td>{{ test.subcategory }}</td>
                      <td>{{ test.title }}</td>
                      <td [style.color]="getStatusColor(test.status)">
                        {{ test.status }}
                      </td>
                      <td>{{ lastRun() }}</td>
                      <td>
                        <button
                          class="view-btn"
                          (click)="viewTestDetails(test)"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                    }
                  </tbody>
                </table>
                <div
                  style="display:flex; justify-content:flex-end; gap:8px; padding:8px 0;"
                >
                  <button
                    class="view-btn"
                    [disabled]="page() === 1"
                    (click)="prevPage()"
                  >
                    ‹ Prev
                  </button>
                  <div class="small">
                    Page {{ page() }} / {{ totalPages() }}
                  </div>
                  <button
                    class="view-btn"
                    [disabled]="page() === totalPages()"
                    (click)="nextPage()"
                  >
                    Next ›
                  </button>
                </div>
              </div>
            </div>

            <div class="card summary">
              <h4 style="margin: 0 0 8px 0">Summary</h4>
              <!-- Total -->
              <div class="kpi total">
                <h3>Total</h3>
                <div class="value">
                  {{ filteredPassed() + filteredFailed() + filteredSkipped() }}
                </div>
              </div>
              <div class="kpi passed">
                <h3>Passed</h3>
                <div class="value">{{ filteredPassed() }}</div>
              </div>
              <div class="kpi failed">
                <h3>Failed</h3>
                <div class="value">{{ filteredFailed() }}</div>
              </div>
              <div class="kpi skipped">
                <h3>Skipped</h3>
                <div class="value">{{ filteredSkipped() }}</div>
              </div>
              @if (selectedTest()) {
              <div class="details-panel">
                <div class="details-header">
                  <h4 class="details-title">Test Details</h4>
                  <button class="close-btn" (click)="closeDetails()">×</button>
                </div>
                <div class="details-body">
                  <div class="detail-row">
                    <span class="detail-label">Test Status</span>
                    <span
                      class="detail-value"
                      [style.color]="getStatusColor(selectedTest().status)"
                      >{{ selectedTest().status }}</span
                    >
                  </div>
                  <div class="detail-row">
                    <span class="detail-label">Duration</span>
                    <span class="detail-value"
                      >{{ selectedTest().duration || 'N/A' }} ms</span
                    >
                  </div>
                  <div class="detail-row">
                    <span class="detail-label">Assertions</span>
                    <span class="detail-value">
                      {{
                        (selectedTest().failureMessages?.length || 0) > 0
                          ? selectedTest().failureMessages.length + ' failed'
                          : 'All passed'
                      }}
                    </span>
                  </div>
                  <div class="detail-row">
                    <span class="detail-label">Failure Details</span>
                  </div>
                  <div
                    class="failure-box"
                    *ngIf="
                      selectedTest().failureMessages?.length;
                      else noFailure
                    "
                  >
                    <pre *ngFor="let msg of selectedTest().failureMessages">{{
                      msg
                    }}</pre>
                  </div>
                  <ng-template #noFailure
                    ><div class="muted">No failures recorded.</div></ng-template
                  >
                  <div class="detail-row">
                    <span class="detail-label">Category</span>
                    <span class="detail-value"
                      >{{ selectedTest().category }} /
                      {{ selectedTest().subcategory }}</span
                    >
                  </div>
                  <div class="detail-row">
                    <span class="detail-label">Performance Metrics</span>
                    <span class="detail-value">Last Run: {{ lastRun() }}</span>
                  </div>
                </div>
              </div>
              }
            </div>
          </div>
        </div>
        }

        <!-- Endpoint Performance Section -->
        @if (selectedAPISection === 'endpointPerf') {
        <div class="card" style="margin-top: 14px;">
          <h4 style="margin: 0">Endpoint-wise Performance Comparison</h4>
          <div class="chart-container bar-chart">
            <canvas
              #endpointPerfChart
              height="160"
              [class.chart-canvas-hidden]="endpointPerfHasData() === false"
            ></canvas>
            @if (endpointPerfHasData() === false) {
            <div class="chart-placeholder">{{ noDataMessage }}</div>
            }
          </div>
          <div class="sub">
            Average execution time per endpoint, if timing data exists.
          </div>
        </div>
        }

        <!-- Method Pass Rate Section -->
        @if (selectedAPISection === 'methodPassRate') {
        <div class="grid" style="margin-top: 14px;">
          <div class="card" style="grid-column: span 2;">
            <h4 style="margin: 0">
              Method Type pass rate (GET/POST/PUT/DELETE)
            </h4>
            <div class="chart-container bar-chart">
              <canvas
                #methodPassChart
                height="120"
                [class.chart-canvas-hidden]="methodPassHasData() === false"
              ></canvas>
              @if (methodPassHasData() === false) {
              <div class="chart-placeholder">{{ noDataMessage }}</div>
              }
            </div>
          </div>
          <div class="card">
            <h4 style="margin: 0">Counts</h4>
            <div style="margin-top: 10px;">
              @for (method of methodCounts(); track method.method) {
              <div style="margin-bottom: 8px;">
                <strong>{{ method.method }}</strong> — Pass:
                {{ method.passed }} • Fail: {{ method.failed }} • Pass rate:
                {{ method.passRate }}%
              </div>
              }
            </div>
          </div>
        </div>
        }

        <!-- Assertions Section -->
        @if (selectedAPISection === 'assertions') {
        <div class="card assertions-card" style="margin-top: 14px;">
          <h4 style="margin: 0 0 4px 0;">Assertions (Passed vs Failed)</h4>
          <div class="assertions-chart-wrapper chart-container">
            <canvas
              #assertionsChart
              [class.chart-canvas-hidden]="assertionsHasData() === false"
            ></canvas>
            @if (assertionsHasData() === false) {
            <div class="chart-placeholder">{{ noDataMessage }}</div>
            }
          </div>
          <p class="sub" style="margin-top: 12px;">
            Counts derived from <code>failureMessages</code> presence (no
            explicit assertion objects required).
          </p>
        </div>
        }

        <!-- Top Failed Endpoints Section -->
        @if (selectedAPISection === 'topFailed') {
        <div class="card" style="margin-top: 14px;">
          <h4 style="margin: 0">Top Failed Endpoints (By Frequency)</h4>
          <div class="chart-container bar-chart">
            <canvas
              #topFailedChart
              height="160"
              [class.chart-canvas-hidden]="topFailedHasData() === false"
            ></canvas>
            @if (topFailedHasData() === false) {
            <div class="chart-placeholder">{{ noDataMessage }}</div>
            }
          </div>
          <div class="sub">Ranked by failure count.</div>
        </div>
        }
      </div>
      }

      <!-- Performance Metrics Tab -->
      @if (activeTab === 'PerformanceMetrics' && testReport() && !isLoading()) {
      <div class="tabcontent active">
        <div class="tabs" style="margin-top: 10px;">
          <button
            class="tablink sub"
            [class.active]="activePerfTab === 'PerfMain'"
            (click)="openPerfTab('PerfMain')"
          >
            Main Metrics
          </button>
          <button
            class="tablink sub"
            [class.active]="activePerfTab === 'ErrorInsightsSub'"
            (click)="openPerfTab('ErrorInsightsSub')"
          >
            Error & Failure Insights
          </button>
        </div>

        <!-- Main Metrics -->
        @if (activePerfTab === 'PerfMain') {
        <div class="grid grid-two" style="margin-top: 12px;">
          <div class="card">
            <h4>Status Code Breakdown</h4>
            <div class="chart-container bar-chart">
              <canvas
                #statusCodeChart
                height="160"
                [class.chart-canvas-hidden]="statusCodeHasData() === false"
              ></canvas>
              @if (statusCodeHasData() === false) {
              <div class="chart-placeholder">{{ noDataMessage }}</div>
              }
            </div>
            <div class="sub">
              Distribution of observed HTTP status codes from recent test runs.
            </div>
          </div>
          <div class="card">
            <h4>Response Time Distribution</h4>
            <div class="chart-container bar-chart">
              <canvas
                #responseTimeChart
                height="160"
                [class.chart-canvas-hidden]="responseTimeHasData() === false"
              ></canvas>
              @if (responseTimeHasData() === false) {
              <div class="chart-placeholder">{{ noDataMessage }}</div>
              }
            </div>
            <div class="sub">
              Avg / min / max and 95th percentile by endpoint.
            </div>
          </div>
        </div>
        }

        <!-- Error Insights -->
        @if (activePerfTab === 'ErrorInsightsSub') {
        <div class="grid grid-two" style="margin-top: 12px;">
          <div class="card">
            <h4>Common Failure Reasons</h4>
            <div class="chart-container bar-chart">
              <canvas
                #errorTypeChart
                height="170"
                [class.chart-canvas-hidden]="errorTypeHasData() === false"
              ></canvas>
              @if (errorTypeHasData() === false) {
              <div class="chart-placeholder">{{ noDataMessage }}</div>
              }
            </div>
          </div>
          <div class="card">
            <h4>Error Status Code Distribution</h4>
            <div class="chart-container pie-chart">
              <canvas
                #errorStatusChart
                height="170"
                [class.chart-canvas-hidden]="errorStatusHasData() === false"
              ></canvas>
              @if (errorStatusHasData() === false) {
              <div class="chart-placeholder">{{ noDataMessage }}</div>
              }
            </div>
          </div>
        </div>
        <div id="errorDetails" style="margin-top: 20px;"></div>
        }
      </div>
      }

      <!-- LLM Evaluation Tab -->
      @if (activeTab === 'LLMEvaluation' && testReport() && !isLoading()) {
      <div class="tabcontent active">
        <div
          style="display: flex; justify-content: space-between; align-items: center;"
        >
          <h3 style="margin: 0;">LLM Model Evaluation</h3>
          <div class="small">
            Comparing LLM-generated API test suites on coverage, performance,
            and maintainability.
          </div>
        </div>

        <div class="grid" style="margin-top: 14px;">
          <div class="card" style="grid-column: span 2;">
            <h4 style="margin-bottom: 8px;">Model Comparison Radar Chart</h4>
            <div class="chart-container radar-chart">
              <canvas
                #llmRadarChart
                [class.chart-canvas-hidden]="llmRadarHasData() === false"
              ></canvas>
              @if (llmRadarHasData() === false) {
              <div class="chart-placeholder">{{ noDataMessage }}</div>
              }
            </div>
          </div>
          <div class="card">
            <h4 style="margin-bottom: 8px;">Weighted Score Summary</h4>
            <table>
              <thead>
                <tr>
                  <th>Model</th>
                  <th>Technical (1-5)</th>
                  <th>Practical (6-10)</th>
                  <th>Total (/100)</th>
                </tr>
              </thead>
              <tbody *ngIf="llmWeightedSummary.length; else noData">
                <tr *ngFor="let s of llmWeightedSummary">
                  <td>{{ s.model }}</td>
                  <td>{{ s.technical }}</td>
                  <td>{{ s.practical }}</td>
                  <td>{{ s.total }}</td>
                </tr>
              </tbody>
              <ng-template #noData>
                <tbody>
                  <tr>
                    <td colspan="4" style="text-align: center; color: #6b7280;">
                      Awaiting LLM output...
                    </td>
                  </tr>
                </tbody>
              </ng-template>
            </table>
          </div>
        </div>

        <!-- Evaluation Explanation Section -->
        <div class="card" style="margin-top: 20px;">
          <h4 style="margin-bottom: 8px;">Evaluation Framework & Metrics</h4>
          <p>
            Each LLM-generated test suite was evaluated using ten weighted
            metrics that measure both
            <strong>technical test quality</strong> and
            <strong>practical maintainability</strong>. The metrics and their
            justifications are summarized below.
          </p>
          <table style="font-size: 0.9rem;">
            <thead>
              <tr>
                <th>#</th>
                <th>Metric</th>
                <th>Weight</th>
                <th>Justification</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>1</td>
                <td>Functional & Endpoint Coverage</td>
                <td>20%</td>
                <td>
                  Measures how thoroughly API endpoints, parameters, and CRUD
                  paths are tested.
                </td>
              </tr>
              <tr>
                <td>2</td>
                <td>Negative & Error Handling</td>
                <td>10%</td>
                <td>
                  Validates system robustness when faced with malformed JSON,
                  invalid payloads, or missing fields.
                </td>
              </tr>
              <tr>
                <td>3</td>
                <td>Validation Accuracy (Schema / Data)</td>
                <td>10%</td>
                <td>
                  Ensures response payloads match OpenAPI/JSON schema and data
                  constraints (Ajv, field types, enums).
                </td>
              </tr>
              <tr>
                <td>4</td>
                <td>Authentication & Authorization Testing</td>
                <td>10%</td>
                <td>
                  Confirms endpoints enforce correct API-key / OAuth flows and
                  reject unauthorized access.
                </td>
              </tr>
              <tr>
                <td>5</td>
                <td>Security Testing (SQLi, XSS, Payload Sanitization)</td>
                <td>10%</td>
                <td>
                  Detects vulnerabilities such as injection, XSS, or
                  large-payload denial risks.
                </td>
              </tr>
              <tr>
                <td>6</td>
                <td>Performance & Rate Limiting</td>
                <td>10%</td>
                <td>
                  Evaluates latency, throughput, and 429-handling to maintain
                  API reliability under load.
                </td>
              </tr>
              <tr>
                <td>7</td>
                <td>Integration / Workflow Scenarios</td>
                <td>10%</td>
                <td>
                  Measures multi-step end-to-end process coverage (e.g., create
                  → login → action).
                </td>
              </tr>
              <tr>
                <td>8</td>
                <td>Overall Test Coverage Metric</td>
                <td>10%</td>
                <td>
                  Aggregated measure combining executed / total tests per
                  endpoint.
                </td>
              </tr>
              <tr>
                <td>9</td>
                <td>Schema Reuse & Maintainability</td>
                <td>5%</td>
                <td>
                  Checks modularity, code reuse (payload factories, Ajv schemas)
                  and long-term maintainability.
                </td>
              </tr>
              <tr>
                <td>10</td>
                <td>Response Validation & Consistency</td>
                <td>5%</td>
                <td>
                  Ensures correct headers, content-type, and absence of
                  sensitive data.
                </td>
              </tr>
            </tbody>
          </table>
          <p style="margin-top: 10px;">
            Metrics 1–5 capture
            <strong>technical robustness (70%)</strong> while metrics 6–10
            assess <strong>practical maintainability (30%)</strong>, ensuring a
            balanced evaluation.
          </p>
        </div>
      </div>
      }

      <!-- Navigation -->
      <div class="navigation-footer">
        <button class="secondary-button" (click)="goBack()">
          ← Back to Test Runner
        </button>
      </div>
    </div>
  `,
  styles: [
    `
      :host {
        --bg: #f4f7fb;
        --card: #ffffff;
        --accent: #34568b;
        --muted: #6b7280;
        --success: #16a34a;
        --danger: #ef4444;
        --warning: #f59e0b;
        --glass: rgba(255, 255, 255, 0.6);
      }
      .card.test-results {
        padding: 16px 20px;
        border-radius: 12px;
        background: #fff;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.03);
        transition: box-shadow 0.2s ease;
      }

      .card.test-results:hover {
        box-shadow: 0 3px 10px rgba(0, 0, 0, 0.05);
      }

      .card.test-results h4 {
        margin: 0 0 8px 0;
        font-size: 1.1rem;
        font-weight: 600;
        color: #000; /* Match "Execution Time" - pure black */
      }
      .card.summary {
        padding: 16px 20px;
        border-radius: 12px;
        background: #fff;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.03);
        transition: box-shadow 0.2s ease;
      }

      .card.summary:hover {
        box-shadow: 0 3px 10px rgba(0, 0, 0, 0.05);
      }

      .card.summary h4 {
        margin: 0 0 8px 0;
        font-size: 1.1rem;
        font-weight: 600;
        color: #000;
      }

      .kpi {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 10px 0 10px 12px; /* Restored left padding offset */
        border-left: 3px solid transparent; /* Keep border structure */
        transition: all 0.2s ease;
      }

      .kpi h3 {
        font-size: 0.95rem;
        font-weight: 500;
        margin: 0;
        color: #666;
      }

      .kpi .value {
        font-size: 1rem;
        font-weight: 600;
        color: #222;
      }

      /* TOTAL — most prominent */
      .kpi.total {
        padding-bottom: 14px;
        margin-bottom: 8px;
        border-bottom: 1px solid #e8e8e8;
      }

      .kpi.total h3 {
        font-size: 1rem;
        font-weight: 600;
        color: #222;
      }

      .kpi.total .value {
        font-size: 1.8rem;
        font-weight: 700;
        color: #000;
      }

      /* Status rows with subtle left border */
      .kpi.passed {
        border-left-color: rgba(40, 167, 69, 0.2);
      }
      .kpi.passed h3 {
        color: #666;
      }
      .kpi.passed .value {
        color: #28a745;
        font-weight: 600;
      }

      .kpi.failed {
        border-left-color: rgba(220, 53, 69, 0.2);
      }
      .kpi.failed h3 {
        color: #666;
      }
      .kpi.failed .value {
        color: #dc3545;
        font-weight: 600;
      }

      .kpi.skipped {
        border-left-color: rgba(255, 193, 7, 0.2);
      }
      .kpi.skipped h3 {
        color: #666;
      }
      .kpi.skipped .value {
        color: #f59e0b;
        font-weight: 600;
      }

      .dashboard-container {
        max-width: 1200px;
        margin: 0 auto;
        padding: 20px;
        font-family: Inter, system-ui, -apple-system, 'Segoe UI', Roboto,
          'Helvetica Neue', Arial;
        background: linear-gradient(180deg, #f7fafc 0%, #f4f7fb 100%);
        color: #0f172a;
        -webkit-font-smoothing: antialiased;
        min-height: 100vh;
      }

      h1 {
        margin: 0 0 8px 0;
        font-size: 22px;
        color: #0f172a;
      }

      .lead {
        margin: 0 0 16px 0;
        color: var(--muted);
      }

      .tabs {
        display: flex;
        gap: 8px;
        margin-bottom: 12px;
        align-items: flex-end;
      }

      .tablink {
        padding: 10px 16px;
        cursor: pointer;
        background: var(--glass);
        border-radius: 8px 8px 0 0;
        color: #0f172a;
        border: 1px solid rgba(20, 30, 60, 0.06);
        font-weight: 600;
      }

      .tablink.active {
        background: linear-gradient(90deg, var(--accent), #2a4f7a);
        color: white;
        box-shadow: 0 6px 18px rgba(52, 86, 139, 0.16);
      }

      .tablink.sub {
        font-size: 14px;
        padding: 8px 12px;
      }

      .tabcontent {
        display: none;
        padding: 18px;
        background: var(--card);
        border-radius: 0 14px 14px 14px;
        box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06);
        margin-bottom: 20px;
      }

      .tabcontent.active {
        display: block;
      }

      .tabcontent.sub {
        background: transparent;
        box-shadow: none;
        padding: 0;
        margin-top: 12px;
      }

      .tabcontent.sub.active {
        display: block;
      }

      .top-row {
        display: flex;
        gap: 20px;
        margin-bottom: 18px;
        align-items: stretch;
      }

      .grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 20px;
        width: 100%;
        align-items: stretch;
      }

      .grid.grid-two {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      .card {
        background: var(--card);
        border-radius: 12px;
        padding: 16px;
        box-shadow: 0 6px 20px rgba(12, 18, 36, 0.04);
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      .chart-container {
        position: relative;
        flex: 1;
        min-height: 200px;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      .chart-container.bar-chart {
        min-height: 260px;
      }

      .chart-container.pie-chart {
        min-height: 230px;
      }

      .chart-container.radar-chart {
        min-height: 360px;
      }

      .chart-container canvas {
        width: 100% !important;
        height: 100% !important;
      }

      .chart-canvas {
        height: 200px !important;
        width: 100% !important;
      }

      .chart-canvas-hidden {
        display: none !important;
      }

      .chart-placeholder {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        text-align: center;
        padding: 24px;
        border: 1px dashed #cbd5f5;
        border-radius: 12px;
        background: rgba(248, 250, 252, 0.88);
        color: #0f172a;
        font-weight: 600;
        font-size: 14px;
        line-height: 1.4;
        pointer-events: none;
      }

      .overview-card-large {
        flex: 1;
      }

      .overview-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        margin-bottom: 14px;
      }

      .overview-stats {
        display: flex;
        gap: 12px;
        align-items: center;
        margin: 12px 0;
      }

      .accuracy-value {
        font-size: 30px;
        font-weight: 800;
      }

      .stats-detail {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }

      .perf-score {
        width: 160px;
        text-align: right;
      }

      .perf-value {
        font-size: 20px;
        font-weight: 700;
      }

      .overview-cards {
        display: flex;
        gap: 14px;
        margin-top: 14px;
      }

      .overview-card-mini {
        background: linear-gradient(180deg, #ffffff, #fbfdff);
        border-radius: 12px;
        padding: 14px;
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 8px;
        box-shadow: 0 6px 18px rgba(14, 22, 44, 0.04);
      }

      .overview-card {
        background: linear-gradient(180deg, #ffffff, #fbfdff);
        border-radius: 12px;
        padding: 14px;
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 8px;
        box-shadow: 0 6px 18px rgba(14, 22, 44, 0.04);
      }

      .kpi {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 12px;
      }

      .kpi h3 {
        margin: 0;
        font-size: 14px;
        color: var(--muted);
        font-weight: 600;
      }

      .kpi .value {
        font-size: 20px;
        font-weight: 700;
        color: #0f172a;
      }

      .small {
        font-size: 12px;
        color: var(--muted);
        margin-top: 8px;
      }

      .sub {
        font-size: 13px;
        color: var(--muted);
        margin-top: 8px;
      }

      code {
        background: #f3f4f6;
        padding: 2px 6px;
        border-radius: 3px;
        font-size: 0.9em;
        font-family: 'Monaco', 'Courier New', monospace;
      }

      .legend {
        display: flex;
        gap: 12px;
        align-items: center;
        margin-top: 8px;
      }

      .legend .dot {
        width: 10px;
        height: 10px;
        border-radius: 999px;
        display: inline-block;
        margin-right: 6px;
      }

      .table-container {
        overflow-x: auto;
        max-height: 600px;
        overflow-y: auto;
      }

      table {
        border-collapse: collapse;
        width: 100%;
        margin-top: 12px;
        font-size: 13px;
      }

      table thead th {
        text-align: left;
        background: #1e293b;
        color: #f9fafb;
        padding: 12px 14px;
        font-weight: 600;
        letter-spacing: 0.3px;
        border-bottom: 2px solid #334155;
        position: sticky;
        top: 0;
        z-index: 2;
      }

      table td {
        padding: 10px;
        vertical-align: middle;
        border-bottom: 1px solid #eef2f7;
        color: #0f172a;
      }

      select,
      button,
      input[type='text'] {
        padding: 8px 10px;
        border-radius: 8px;
        border: 1px solid #e6eef8;
        background: white;
      }

      button.primary {
        background: var(--accent);
        color: white;
        border: none;
        padding: 8px 12px;
        cursor: pointer;
        border-radius: 8px;
        font-weight: 600;
      }

      button.primary:hover {
        opacity: 0.9;
      }

      .view-btn {
        background: transparent;
        border: 1px solid #e6eef8;
        color: var(--muted);
        padding: 4px 8px;
        border-radius: 4px;
        cursor: pointer;
        font-size: 12px;
        transition: all 0.2s;
      }

      .view-btn:hover {
        background: var(--accent);
        color: white;
        border-color: var(--accent);
      }

      .assertions-card {
        text-align: center;
      }

      .assertions-chart-wrapper {
        display: flex;
        justify-content: center;
        align-items: center;
        margin: 20px 0;
      }

      .assertions-chart-wrapper canvas {
        max-width: 420px;
        width: 420px !important;
        height: 420px !important;
        margin: 0 auto;
        display: block;
      }

      .loading-container {
        text-align: center;
        padding: 60px 20px;
      }

      .spinner {
        width: 50px;
        height: 50px;
        border: 4px solid #f3f3f3;
        border-top: 4px solid var(--accent);
        border-radius: 50%;
        animation: spin 1s linear infinite;
        margin: 0 auto 20px;
      }

      @keyframes spin {
        0% {
          transform: rotate(0deg);
        }
        100% {
          transform: rotate(360deg);
        }
      }

      .error-banner {
        background-color: #fee;
        border: 1px solid #fcc;
        border-radius: 4px;
        padding: 15px;
        margin-bottom: 20px;
        color: #c33;
        display: flex;
        justify-content: space-between;
        align-items: center;
      }

      .retry-button {
        background: var(--accent);
        color: white;
        border: none;
        padding: 6px 12px;
        border-radius: 4px;
        cursor: pointer;
      }

      .retry-button:hover {
        opacity: 0.9;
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

      /* Details panel styles */
      .details-panel {
        margin-top: 12px;
        padding: 12px;
        border-radius: 10px;
        background: #f9fafb;
        border: 1px solid #e5e7eb;
      }
      .details-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 8px;
      }
      .details-title {
        margin: 0;
      }
      .close-btn {
        background: transparent;
        border: none;
        font-size: 20px;
        line-height: 1;
        cursor: pointer;
        color: #6b7280;
      }
      .detail-row {
        display: flex;
        justify-content: space-between;
        margin: 6px 0;
      }
      .detail-label {
        color: #6b7280;
      }
      .detail-value {
        font-weight: 600;
      }
      .failure-box {
        background: #fef2f2;
        border: 1px solid #fecaca;
        border-radius: 6px;
        padding: 8px;
        margin: 6px 0 10px 0;
      }
      .failure-box pre {
        white-space: pre-wrap;
        margin: 0 0 6px 0;
        color: #b91c1c;
      }
      .muted {
        color: #6b7280;
      }
      @media (max-width: 1000px) {
        .grid {
          grid-template-columns: repeat(2, 1fr);
        }
      }

      @media (max-width: 700px) {
        .grid {
          grid-template-columns: 1fr;
        }
        .top-row {
          flex-direction: column;
        }
        .overview-cards {
          flex-direction: column;
        }
      }
    `,
  ],
})
export class DashboardStepComponent
  implements OnInit, AfterViewInit, OnDestroy
{
  @ViewChild('overviewChart') overviewChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('endpointPerfChart')
  endpointPerfChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('methodPassChart')
  methodPassChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('assertionsChart')
  assertionsChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('topFailedChart')
  topFailedChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('statusCodeChart')
  statusCodeChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('responseTimeChart')
  responseTimeChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('errorTypeChart')
  errorTypeChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('errorStatusChart')
  errorStatusChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('llmRadarChart')
  llmRadarChartRef!: ElementRef<HTMLCanvasElement>;

  testReport = signal<TestReport | null>(null);
  isLoading = signal(false);
  error = signal<string | null>(null);
  activeTab = 'Overview';
  activePerfTab = 'PerfMain';
  selectedAPISection = 'apiSummary';
  selectedCategory = 'All';
  selectedStatus = 'All';
  searchTerm = signal('');
  page = signal(1);
  pageSize = 20;
  lastRun = signal('—');
  llmWeightedSummary: {
    model: string;
    technical: number;
    practical: number;
    total: number;
  }[] = [];
  llmEvaluation: any = null;

  // Computed values
  totalTests = signal(0);
  totalPassed = signal(0);
  totalFailed = signal(0);
  totalSkipped = signal(0);
  accuracy = signal('0.00');
  totalAPIs = signal(0);
  avgExecTime = signal('-- ms');
  totalExecTime = signal('-- ms');
  categories = signal<string[]>([]);
  filteredTests = signal<any[]>([]);
  filteredTestsCount = signal(0);
  filteredPassed = signal(0);
  filteredFailed = signal(0);
  filteredSkipped = signal(0);
  pagedTests = signal<any[]>([]);
  totalPages = signal(1);
  methodCounts = signal<
    Array<{ method: string; passed: number; failed: number; passRate: number }>
  >([]);
  // Precomputed performance insight counts (for instant rendering)
  errorReasonCounts = signal<{ [key: string]: number }>({
    'Assertion Failed': 0,
    'Invalid Response': 0,
    'Schema Validation Failed': 0,
  });
  errorCodeCounts = signal<Record<number, number>>({});

  readonly noDataMessage =
    '✅ No errors detected — dashboard loaded successfully';

  overviewHasData = signal<boolean | null>(null);
  endpointPerfHasData = signal<boolean | null>(null);
  methodPassHasData = signal<boolean | null>(null);
  assertionsHasData = signal<boolean | null>(null);
  topFailedHasData = signal<boolean | null>(null);
  statusCodeHasData = signal<boolean | null>(null);
  responseTimeHasData = signal<boolean | null>(null);
  errorTypeHasData = signal<boolean | null>(null);
  errorStatusHasData = signal<boolean | null>(null);
  llmRadarHasData = signal<boolean | null>(null);

  // Chart instances
  private charts: Map<string, Chart | null> = new Map();

  constructor(
    private state: WizardStateService,
    private router: Router,
    private testExecutionService: TestExecutionService,
    private testGenerationService: TestGenerationService
  ) {}

  ngOnInit() {
    this.loadReport();
    this.activeTab = 'Overview';
  }

  ngAfterViewInit() {
    // Charts will be initialized when data is loaded
  }

  ngOnDestroy() {
    // Destroy all charts
    this.charts.forEach((chart) => {
      if (chart) {
        chart.destroy();
      }
    });
    this.charts.clear();
  }

  private loadLLMeval() {
    const fileName = this.state.testFilePath();

    this.testGenerationService.evaluateLLM(fileName).subscribe({
      next: (res) => {
        this.llmEvaluation = res.evaluation;
        console.log(
          `✅ LLM Evaluation loaded for ${res.fileName}`,
          res.evaluation
        );
      },
      error: (err) => {
        console.error('❌ Failed to fetch LLM evaluation', err);
      },
    });
  }

  loadReport() {
    this.loadLLMeval();
    this.isLoading.set(true);
    this.error.set(null);

    // Try to get report from wizard state first
    const cachedReport = this.state.getTestReport();
    const reportPath = this.state.getTestReportPath();

    if (cachedReport) {
      this.testReport.set(cachedReport);
      this.processReport(cachedReport);
      this.isLoading.set(false);
    } else if (reportPath) {
      // Load from file
      this.testExecutionService.getTestReport(reportPath).subscribe({
        next: (report) => {
          this.testReport.set(report);
          this.state.setTestReport(report, reportPath);
          this.processReport(report);
          this.isLoading.set(false);
        },
        error: (err) => {
          this.error.set('Failed to load test report: ' + err.message);
          this.isLoading.set(false);
        },
      });
    } else {
      // Try to load the most recent report
      this.testExecutionService.listTestReports().subscribe({
        next: (reports) => {
          if (reports.length > 0) {
            const latestReport = reports[0];
            this.testExecutionService
              .getTestReport(latestReport.fileName)
              .subscribe({
                next: (report) => {
                  this.testReport.set(report);
                  this.state.setTestReport(report, latestReport.fileName);
                  this.processReport(report);
                  this.isLoading.set(false);
                },
                error: (err) => {
                  this.error.set('Failed to load test report: ' + err.message);
                  this.isLoading.set(false);
                },
              });
          } else {
            this.error.set('No test reports found. Please run tests first.');
            this.isLoading.set(false);
          }
        },
        error: (err) => {
          this.error.set('Failed to list test reports: ' + err.message);
          this.isLoading.set(false);
        },
      });
    }
  }

  processReport(report: TestReport) {
    this.resetChartStates();
    const categories = report.categories || {};
    const categoryNames = Object.keys(categories);

    // Compute totals
    let totalPassed = 0,
      totalFailed = 0,
      totalSkipped = 0,
      totalTests = 0;
    const passedCounts: number[] = [],
      failedCounts: number[] = [],
      skippedCounts: number[] = [];

    categoryNames.forEach((cat) => {
      const subcats = categories[cat];
      let catPassed = 0,
        catFailed = 0,
        catSkipped = 0;

      Object.values(subcats).forEach((subcat: any) => {
        const p = subcat.passed || 0;
        const f = subcat.failed || 0;
        const s = subcat.skipped || 0;

        catPassed += p;
        catFailed += f;
        catSkipped += s;

        totalPassed += p;
        totalFailed += f;
        totalSkipped += s;
        totalTests += p + f + s;
      });

      passedCounts.push(catPassed);
      failedCounts.push(catFailed);
      skippedCounts.push(catSkipped);
    });

    this.totalTests.set(totalTests);
    this.totalPassed.set(totalPassed);
    this.totalFailed.set(totalFailed);
    this.totalSkipped.set(totalSkipped);
    this.categories.set(categoryNames);

    const accuracy =
      totalTests > 0 ? ((totalPassed / totalTests) * 100).toFixed(2) : '0.00';
    this.accuracy.set(accuracy);

    this.lastRun.set(new Date().toLocaleString());

    // Analyze APIs
    const { endpointsMap, methodsMap, collectedDurations } =
      this.analyzeAPITests(categories);
    const totalEndpoints = Object.keys(endpointsMap).filter(
      (ep) => ep !== 'UNKNOWN'
    ).length;
    this.totalAPIs.set(totalEndpoints || 0);

    if (collectedDurations.length > 0) {
      const totalExec = collectedDurations.reduce((sum, val) => sum + val, 0);
      const avgExec = totalExec / collectedDurations.length;
      this.avgExecTime.set(Math.round(avgExec) + ' ms');
      this.totalExecTime.set(Math.round(totalExec) + ' ms');
    }

    // Precompute Error & Failure Insights for instant rendering
    const reasonCounts: { [key: string]: number } = {
      'Assertion Failed': 0,
      'Invalid Response': 0,
      'Schema Validation Failed': 0,
    };

    const errorCodes: Record<number, number> = {};
    const seenTests = new Set<string>(); // track unique test titles to avoid double count

    Object.values(categories).forEach((subcats: any) => {
      Object.values(subcats).forEach((subcat: any) => {
        (subcat.tests || []).forEach((test: any) => {
          // Skip if already processed this test (avoid duplicates)
          if (seenTests.has(test.title)) return;
          seenTests.add(test.title);

          if (test.status === 'failed' || test.status === 'passed') {
            console.log('[Test Sample]', test.title, test.status);
          }

          // Collect possible status code candidates
          const statusCandidates: Array<number | string | undefined> = [
            test.statusCode,
            test.httpStatus,
            test.httpStatusCode,
            test.responseStatus,
            test?.response?.status,
            test?.response?.statusCode,
            test?.metadata?.statusCode,
          ];

          // Extract 3-digit HTTP codes from title (e.g. "returns 401")
          const titleMatch = test?.title?.match(/\b\d{3}\b/);
          if (titleMatch) {
            statusCandidates.push(Number(titleMatch[0]));
          }

          // Find the first valid numeric candidate
          const firstValid = statusCandidates
            .map((c) => (typeof c === 'number' ? c : parseInt(String(c), 10)))
            .find((n) => Number.isFinite(n));

          // Only count failed tests ONCE
          if (test.status === 'failed') {
            if (firstValid) {
              errorCodes[firstValid] = (errorCodes[firstValid] || 0) + 1;
            } else {
              errorCodes[0] = (errorCodes[0] || 0) + 1;
            }
          }

          // Categorize failure reason
          if (test.status === 'failed') {
            // Merge all messages into one to prevent multi-counting
            const allMessages = (test.failureMessages || [])
              .join(' ')
              .toLowerCase();

            if (
              allMessages.includes('assert') ||
              allMessages.includes('expect')
            ) {
              reasonCounts['Assertion Failed']++;
            } else if (
              allMessages.includes('invalid') ||
              allMessages.includes('unexpected') ||
              allMessages.includes('error')
            ) {
              reasonCounts['Invalid Response']++;
            } else if (
              allMessages.includes('schema') ||
              allMessages.includes('validation')
            ) {
              reasonCounts['Schema Validation Failed']++;
            } else {
              reasonCounts['Invalid Response']++;
            }
          }
        });
      });
    });

    this.errorReasonCounts.set(reasonCounts);
    this.errorCodeCounts.set(errorCodes);
    console.log('[errorCodeCounts set]', this.errorCodeCounts());
    // --- DEBUG COUNTS CHECK (inserted before chart rendering) ---
    console.log('[Overview Totals]', {
      totalTests: this.totalTests(),
      totalPassed: this.totalPassed(),
      totalFailed: this.totalFailed(),
      totalSkipped: this.totalSkipped(),
      accuracy: this.accuracy(),
    });

    console.log('[Error Code Totals]', {
      totalErrorCodes: Object.values(this.errorCodeCounts()).reduce(
        (a, b) => a + b,
        0
      ),
      details: this.errorCodeCounts(),
    });

    console.log('[Error Reason Totals]', {
      totalReasons: Object.values(this.errorReasonCounts()).reduce(
        (a, b) => a + b,
        0
      ),
      details: this.errorReasonCounts(),
    });
    // --- END DEBUG ---

    // Render charts after a short delay to ensure view is ready
    setTimeout(() => {
      if (this.activeTab === 'Overview') {
        this.renderOverviewChart(
          categoryNames,
          passedCounts,
          failedCounts,
          skippedCounts
        );
      }
      this.applyFilters();
      if (this.activeTab === 'APIAnalysis') {
        this.renderAPIAnalysisCharts(report, endpointsMap, methodsMap);
      }
      if (this.activeTab === 'PerformanceMetrics') {
        this.renderPerformanceMetrics(report);
      }
      if (this.activeTab === 'LLMEvaluation') {
        this.renderLLMEvaluation(this.llmEvaluation);
      }
    }, 200);
  }

  private resetChartStates() {
    this.overviewHasData.set(null);
    this.endpointPerfHasData.set(null);
    this.methodPassHasData.set(null);
    this.assertionsHasData.set(null);
    this.topFailedHasData.set(null);
    this.statusCodeHasData.set(null);
    this.responseTimeHasData.set(null);
    this.errorTypeHasData.set(null);
    this.errorStatusHasData.set(null);
    this.llmRadarHasData.set(null);
  }

  analyzeAPITests(categories: any) {
    const endpointsMap: any = {};
    const methodsMap: any = {};
    const collectedDurations: number[] = [];

    Object.values(categories).forEach((subcats: any) => {
      Object.values(subcats).forEach((subcat: any) => {
        (subcat.tests || []).forEach((test: any) => {
          const parsed = this.parseMethodEndpoint(test.title);
          if (parsed) {
            const { method, endpoint } = parsed;
            const key = `${method} ${endpoint}`;

            if (!endpointsMap[key]) {
              endpointsMap[key] = {
                passed: 0,
                failed: 0,
                skipped: 0,
                durations: [],
              };
            }
            endpointsMap[key][test.status]++;
            if (test.duration) {
              endpointsMap[key].durations.push(test.duration);
              collectedDurations.push(test.duration);
            }

            if (!methodsMap[method]) {
              methodsMap[method] = { passed: 0, failed: 0, skipped: 0 };
            }
            methodsMap[method][test.status]++;
          }
        });
      });
    });

    return { endpointsMap, methodsMap, collectedDurations };
  }

  parseMethodEndpoint(
    title: string
  ): { method: string; endpoint: string } | null {
    const m = title.match(/\b(GET|POST|PUT|DELETE)\b\s+([^\s(]+)\b/i);
    if (m) {
      return { method: m[1].toUpperCase(), endpoint: m[2] };
    }
    return null;
  }

  renderOverviewChart(
    categories: string[],
    passed: number[],
    failed: number[],
    skipped: number[]
  ) {
    const existing = this.charts.get('overview');

    // ✅ Fix: ensure numeric values (avoid false "no error" placeholder)
    const numericPassed = passed.map((v) => Number(v) || 0);
    const numericFailed = failed.map((v) => Number(v) || 0);
    const numericSkipped = skipped.map((v) => Number(v) || 0);

    // Check if there's any data
    const hasData =
      numericPassed.some((v) => v > 0) ||
      numericFailed.some((v) => v > 0) ||
      numericSkipped.some((v) => v > 0);

    this.overviewHasData.set(hasData);
    if (!hasData) {
      if (existing) existing.destroy();
      this.charts.delete('overview');
      return;
    }

    if (!this.overviewChartRef) return;
    const ctx = this.overviewChartRef.nativeElement.getContext('2d');
    if (!ctx) return;
    if (existing) existing.destroy();

    // Format labels with word breaks for better display
    const formattedLabels = categories.map((cat) => {
      // Split long category names into multiple lines
      const words = cat.split(' ');
      const lines: string[] = [];
      let currentLine = '';

      words.forEach((word) => {
        if ((currentLine + ' ' + word).trim().length > 20) {
          if (currentLine) lines.push(currentLine.trim());
          currentLine = word;
        } else {
          currentLine = currentLine ? currentLine + ' ' + word : word;
        }
      });
      if (currentLine) lines.push(currentLine.trim());

      return lines;
    });

    const chart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: formattedLabels,
        datasets: [
          {
            label: 'Passed',
            data: numericPassed,
            backgroundColor: '#28a745',
            borderRadius: 8,
          },
          {
            label: 'Failed',
            data: numericFailed,
            backgroundColor: '#dc3545',
            borderRadius: 8,
          },
          {
            label: 'Skipped',
            data: numericSkipped,
            backgroundColor: '#ffc107',
            borderRadius: 8,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: true,
            position: 'top',
          },
          datalabels: {
            align: 'top',
            anchor: 'end',
            offset: -4,
            clamp: true,
            color: '#0f172a',
            font: { weight: 'bold', size: 12 },
            formatter: (value: number) => {
              return value > 0 ? value : '';
            },
          },
        },
        scales: {
          x: {
            title: { display: true, text: 'Test Categories' },
            ticks: {
              autoSkip: false,
              maxRotation: 0,
              minRotation: 0,
            },
          },
          y: {
            beginAtZero: true,
            title: { display: true, text: 'Number of Tests' },
            ticks: { precision: 0 },
          },
        },
      },
      plugins: [ChartDataLabels],
    });

    this.charts.set('overview', chart);
  }

  applyFilters() {
    const report = this.testReport();
    if (!report) return;

    const categories = report.categories || {};
    const filteredTests: any[] = [];
    let passed = 0,
      failed = 0,
      skipped = 0;

    Object.entries(categories).forEach(([cat, subcats]: [string, any]) => {
      if (this.selectedCategory !== 'All' && cat !== this.selectedCategory)
        return;

      Object.entries(subcats).forEach(([subcat, details]: [string, any]) => {
        const tests = Array.isArray(details.tests) ? details.tests : [];
        tests.forEach((test: any) => {
          if (
            this.selectedStatus !== 'All' &&
            test.status !== this.selectedStatus
          )
            return;

          if (
            this.searchTerm() &&
            !`${test.title} ${cat} ${subcat}`
              .toLowerCase()
              .includes(this.searchTerm().toLowerCase())
          ) {
            return;
          }
          filteredTests.push({ ...test, category: cat, subcategory: subcat });
          if (test.status === 'passed') passed++;
          else if (test.status === 'failed') failed++;
          else skipped++;
        });
      });
    });

    this.filteredTests.set(filteredTests);
    this.filteredTestsCount.set(filteredTests.length);
    this.filteredPassed.set(passed);
    this.filteredFailed.set(failed);
    this.filteredSkipped.set(skipped);
    // Pagination
    const totalPages =
      Math.max(1, Math.ceil(filteredTests.length / this.pageSize)) || 1;
    this.totalPages.set(totalPages);
    if (this.page() > totalPages) this.page.set(totalPages);
    const start = (this.page() - 1) * this.pageSize;
    const end = start + this.pageSize;
    this.pagedTests.set(filteredTests.slice(start, end));
  }

  resetFilters() {
    this.selectedCategory = 'All';
    this.selectedStatus = 'All';
    this.applyFilters();
  }

  renderAPIAnalysisCharts(
    report: TestReport,
    endpointsMap: any,
    methodsMap: any
  ) {
    // Endpoint Performance Chart
    if (
      this.endpointPerfChartRef &&
      this.selectedAPISection === 'endpointPerf'
    ) {
      setTimeout(() => this.renderEndpointPerformance(endpointsMap), 100);
    }

    // Method Pass Rate Chart
    if (
      this.methodPassChartRef &&
      this.selectedAPISection === 'methodPassRate'
    ) {
      setTimeout(() => this.renderMethodPassRate(methodsMap), 100);
    }

    // Assertions Chart
    if (this.assertionsChartRef && this.selectedAPISection === 'assertions') {
      setTimeout(() => this.renderAssertionsChart(report), 100);
    }

    // Top Failed Endpoints Chart
    if (this.topFailedChartRef && this.selectedAPISection === 'topFailed') {
      setTimeout(() => this.renderTopFailedEndpoints(endpointsMap), 100);
    }
  }

  renderEndpointPerformance(endpointsMap: any) {
    if (!this.endpointPerfChartRef) return;
    const ctx = this.endpointPerfChartRef.nativeElement.getContext('2d');
    if (!ctx) return;

    const labels: string[] = [];
    const avgDurations: number[] = [];
    const passRates: number[] = [];

    Object.entries(endpointsMap).forEach(([ep, data]: [string, any]) => {
      labels.push(ep);
      // Always compute both metrics so both bars show
      const avg =
        data.durations && data.durations.length > 0
          ? Math.round(
              data.durations.reduce((s: number, v: number) => s + v, 0) /
                data.durations.length
            )
          : 0;
      avgDurations.push(avg);
      const total = data.passed + data.failed + data.skipped;
      const pr = total > 0 ? Math.round((data.passed / total) * 100) : 0;
      passRates.push(pr);
    });

    const existing = this.charts.get('endpointPerf');
    const combined = [...avgDurations, ...passRates];
    const hasData =
      labels.length > 0 && combined.some((value) => Number(value) > 0);
    this.endpointPerfHasData.set(hasData);
    if (!hasData) {
      if (existing) existing.destroy();
      this.charts.delete('endpointPerf');
      return;
    }

    if (existing) existing.destroy();

    const chart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Avg duration (ms)',
            data: avgDurations,
            backgroundColor: '#4CAF50',
            yAxisID: 'y',
          },
          {
            label: 'Pass rate (%)',
            data: passRates,
            backgroundColor: '#2196F3',
            yAxisID: 'y1',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: {
          padding: {
            top: 30,
            bottom: 10,
            left: 10,
            right: 10,
          },
        },
        plugins: {
          legend: {
            position: 'top',
            labels: {
              padding: 15,
              boxWidth: 12,
              font: { size: 11 },
            },
          },
          datalabels: {
            align: 'top',
            anchor: 'end',
            offset: 2,
            clamp: false,
            color: '#0f172a',
            font: { weight: 'bold', size: 11 },
          },
        },
        scales: {
          y: {
            beginAtZero: true,
            title: { display: true, text: 'ms' },
            suggestedMax: (() => {
              const max = Math.max(...avgDurations);
              return max > 0 ? max * 1.15 : 10;
            })(),
          },
          y1: {
            beginAtZero: true,
            position: 'right',
            grid: { drawOnChartArea: false },
            max: 100,
            title: { display: true, text: '%' },
          },
        },
      },
      plugins: [ChartDataLabels],
    });

    this.charts.set('endpointPerf', chart);
  }

  renderMethodPassRate(methodsMap: any) {
    if (!this.methodPassChartRef) return;
    const ctx = this.methodPassChartRef.nativeElement.getContext('2d');
    if (!ctx) return;

    const order = ['GET', 'POST', 'PUT', 'DELETE', 'OTHER'];
    const labels: string[] = [];
    const passCounts: number[] = [];
    const failCounts: number[] = [];
    const passPercents: number[] = [];

    order.forEach((method) => {
      if (methodsMap[method] || method === 'OTHER') {
        const data = methodsMap[method] || { passed: 0, failed: 0, skipped: 0 };
        const total = data.passed + data.failed + data.skipped;
        const passPercent =
          total > 0 ? Math.round((data.passed / total) * 100) : 0;
        labels.push(method);
        passCounts.push(data.passed);
        failCounts.push(data.failed);
        passPercents.push(passPercent);
      }
    });

    // Distinct colors for methods
    const methodColorsMap: any = {
      GET: '#2563eb', // blue
      POST: '#16a34a', // green
      PUT: '#f59e0b', // amber
      DELETE: '#dc2626', // red
      OTHER: '#64748b', // slate
    };

    const methodCountsData = labels.map((method, i) => ({
      method,
      passed: passCounts[i],
      failed: failCounts[i],
      passRate: passPercents[i],
    }));
    this.methodCounts.set(methodCountsData);

    const totals = labels.map((method) => {
      const data = methodsMap[method] || { passed: 0, failed: 0, skipped: 0 };
      return (data.passed || 0) + (data.failed || 0) + (data.skipped || 0);
    });
    const existing = this.charts.get('methodPass');
    const hasData =
      labels.length > 0 && totals.some((total) => Number(total) > 0);
    this.methodPassHasData.set(hasData);
    if (!hasData) {
      if (existing) existing.destroy();
      this.charts.delete('methodPass');
      return;
    }

    if (existing) existing.destroy();

    // Single dataset: Pass Rate (%) with per-bar colors
    const chart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Pass Rate (%)',
            data: passPercents,
            backgroundColor: labels.map((m) => methodColorsMap[m] || '#64748b'),
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'top' },
          datalabels: {
            align: 'top',
            anchor: 'end',
            offset: -4,
            clamp: true,
            color: '#0f172a',
            font: { weight: 'bold', size: 12 },
          },
        },
        scales: { y: { beginAtZero: true, max: 100 } },
      },
      plugins: [ChartDataLabels],
    });

    this.charts.set('methodPass', chart);
  }

  renderAssertionsChart(report: TestReport) {
    if (!this.assertionsChartRef) return;
    const ctx = this.assertionsChartRef.nativeElement.getContext('2d');
    if (!ctx) return;

    let assertionPassed = 0,
      assertionFailed = 0;
    const categories = report.categories || {};

    Object.values(categories).forEach((subcats: any) => {
      Object.values(subcats).forEach((group: any) => {
        (group.tests || []).forEach((test: any) => {
          if (
            Array.isArray(test.failureMessages) &&
            test.failureMessages.length > 0
          ) {
            assertionFailed++;
          } else {
            assertionPassed++;
          }
        });
      });
    });

    const total = assertionPassed + assertionFailed;
    const passedPercent =
      total > 0 ? Math.round((assertionPassed / total) * 100) : 0;
    const failedPercent =
      total > 0 ? Math.round((assertionFailed / total) * 100) : 0;

    const existing = this.charts.get('assertions');
    const hasData = total > 0;
    this.assertionsHasData.set(hasData);
    if (!hasData) {
      if (existing) existing.destroy();
      this.charts.delete('assertions');
      return;
    }

    if (existing) existing.destroy();

    const chart = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: ['Passed Assertions', 'Failed Assertions'],
        datasets: [
          {
            data: [assertionPassed, assertionFailed],
            backgroundColor: ['#16a34a', '#ef4444'],
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: {
          padding: { top: 0, bottom: 0, left: 0, right: 0 },
        },
        cutout: '65%',
        radius: '85%',
        plugins: {
          legend: {
            position: 'top',
            labels: {
              boxWidth: 14,
              color: '#1e293b',
              font: { size: 13, weight: 'normal' },
              padding: 20,
              height: 20,
            },
          },
          datalabels: {
            color: '#1e293b',
            font: { weight: 'bold', size: 9 },
            align: 'end',
            anchor: 'end',
            offset: 4,
            formatter: (value: any, ctx: any) => {
              const total = ctx.chart.data.datasets[0].data.reduce(
                (a: number, b: number) => a + b,
                0
              );
              const pct = total ? ((value / total) * 100).toFixed(1) + '%' : '';
              return value > 0 ? `${value} (${pct})` : '';
            },
          },
        },
      } as any,
      plugins: [ChartDataLabels],
    });

    this.charts.set('assertions', chart);
  }

  renderTopFailedEndpoints(endpointsMap: any) {
    if (!this.topFailedChartRef) return;
    const ctx = this.topFailedChartRef.nativeElement.getContext('2d');
    if (!ctx) return;

    const ranks = Object.entries(endpointsMap)
      .map(([ep, d]: [string, any]) => ({ ep, failures: d.failed || 0 }))
      .sort((a, b) => b.failures - a.failures)
      .slice(0, 10);

    const labels = ranks.map((r) => r.ep);
    const values = ranks.map((r) => r.failures);

    const existing = this.charts.get('topFailed');
    const hasData =
      labels.length > 0 && values.some((value) => Number(value) > 0);
    this.topFailedHasData.set(hasData);
    if (!hasData) {
      if (existing) existing.destroy();
      this.charts.delete('topFailed');
      return;
    }

    if (existing) existing.destroy();

    const chart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: 'Failure Count', data: values, backgroundColor: '#ef4444' },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          datalabels: {
            align: 'top',
            anchor: 'end',
            offset: -4,
            clamp: true,
            color: '#0f172a',
            font: { weight: 'bold', size: 12 },
          },
        },
        scales: { y: { beginAtZero: true } },
      },
      plugins: [ChartDataLabels],
    });

    this.charts.set('topFailed', chart);
  }

  renderPerformanceMetrics(report: TestReport) {
    const categories = report.categories || {};
    if (this.statusCodeChartRef) {
      setTimeout(() => {
        const ctx = this.statusCodeChartRef.nativeElement.getContext('2d');
        if (!ctx) return;

        const existing = this.charts.get('statusCode');
        const errorCountsMap = this.errorCodeCounts();
        const categories = report.categories || {};

        // ✅ Count total failed tests directly from report
        let totalFailed = 0;
        Object.values(categories).forEach((subcats: any) => {
          Object.values(subcats).forEach((subcat: any) => {
            (subcat.tests || []).forEach((test: any) => {
              if (test.status === 'failed') totalFailed++;
            });
          });
        });

        // ✅ Filter only 4xx and 5xx codes (true errors)
        const errorEntries = Object.entries(errorCountsMap)
          .map(([code, count]) => ({
            code: parseInt(code, 10),
            count: count ?? 0,
          }))
          .filter((entry) => entry.count > 0 && entry.code >= 400)
          .sort((a, b) => a.code - b.code);

        const totalKnownFailed = errorEntries.reduce(
          (sum, e) => sum + e.count,
          0
        );

        // ✅ If some failed tests have no HTTP code, add fallback “Uncategorized”
        if (totalFailed > totalKnownFailed) {
          errorEntries.push({
            code: -1,
            count: totalFailed - totalKnownFailed,
          });
        }

        const hasData = errorEntries.length > 0;
        this.statusCodeHasData.set(hasData);

        if (!hasData) {
          if (existing) existing.destroy();
          this.charts.delete('statusCode');
          return;
        }

        if (existing) existing.destroy();

        // ✅ Labels and colors
        const labels = errorEntries.map((e) =>
          e.code === -1 ? 'Uncategorized' : e.code.toString()
        );
        const values = errorEntries.map((e) => e.count);

        const backgroundColors = errorEntries.map((e) => {
          if (e.code === -1) return 'rgba(148,163,184,0.8)'; // gray for Uncategorized
          if (e.code >= 500) return '#dc2626'; // red for server errors
          return '#f97316'; // orange for client errors
        });

        // ✅ Create the chart
        const chart = new Chart(ctx, {
          type: 'bar',
          data: {
            labels,
            datasets: [
              {
                label: 'Error Count',
                data: values,
                backgroundColor: backgroundColors,
                borderRadius: 6,
              },
            ],
          },
          options: {
            plugins: {
              legend: { display: false },
              datalabels: {
                align: 'top',
                anchor: 'end',
                offset: -4,
                clamp: true,
                color: '#0f172a',
                font: { weight: 'bold', size: 12 },
              },
              tooltip: {
                callbacks: {
                  label: (tooltipItem: any) =>
                    `${tooltipItem.label}: ${tooltipItem.raw}`,
                },
              },
            },
            maintainAspectRatio: false,
            scales: {
              x: {
                title: { display: true, text: 'HTTP Status Code' },
              },
              y: {
                beginAtZero: true,
                title: { display: true, text: 'Count' },
              },
            },
          },
          plugins: [ChartDataLabels],
        });

        this.charts.set('statusCode', chart);
      }, 100);
    }

    const durations: number[] = [];
    Object.values(categories).forEach((subcats: any) => {
      Object.values(subcats).forEach((subcat: any) => {
        (subcat.tests || []).forEach((test: any) => {
          if (typeof test.duration === 'number') durations.push(test.duration);
        });
      });
    });

    if (!durations.length) {
      this.responseTimeHasData.set(false);
      const existing = this.charts.get('responseTime');
      if (existing) existing.destroy();
      this.charts.delete('responseTime');
    } else if (this.responseTimeChartRef) {
      setTimeout(() => {
        const ctx = this.responseTimeChartRef.nativeElement.getContext('2d');
        if (!ctx) return;

        const existing = this.charts.get('responseTime');
        if (existing) existing.destroy();

        const sorted = [...durations].sort((a, b) => a - b);
        const avg = sorted.reduce((a, b) => a + b, 0) / sorted.length;
        const min = sorted[0];
        const max = sorted[sorted.length - 1];
        const p95 = sorted[Math.floor(sorted.length * 0.95)];

        this.responseTimeHasData.set(true);

        const chart = new Chart(ctx, {
          type: 'bar',
          data: {
            labels: ['Min', 'Average', '95th Percentile', 'Max'],
            datasets: [
              {
                label: 'Response Time (ms)',
                data: [min, Math.round(avg), p95, max],
                backgroundColor: ['#22c55e', '#3b82f6', '#f59e0b', '#ef4444'],
                borderRadius: 6,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                callbacks: {
                  label: (tooltipCtx: any) =>
                    `${tooltipCtx.label}: ${tooltipCtx.raw} ms`,
                },
              },
              datalabels: {
                align: 'top',
                anchor: 'end',
                offset: -4,
                clamp: true,
                color: '#0f172a',
                font: { weight: 'bold', size: 12 },
              },
            },
            scales: {
              y: {
                beginAtZero: true,
                title: { display: true, text: 'Milliseconds (ms)' },
              },
            },
          },
          plugins: [ChartDataLabels],
        });

        this.charts.set('responseTime', chart);
      }, 100);
    }

    if (this.errorTypeChartRef) {
      setTimeout(() => {
        const ctx = this.errorTypeChartRef.nativeElement.getContext('2d');
        if (!ctx) return;

        const existing = this.charts.get('errorType');
        const reasonCounts = this.errorReasonCounts();
        const labels = Object.keys(reasonCounts);
        const values = labels.map((label) => reasonCounts[label] ?? 0);
        const hasData = values.some((value) => Number(value) > 0);
        this.errorTypeHasData.set(hasData);

        if (!hasData) {
          if (existing) existing.destroy();
          this.charts.delete('errorType');
          return;
        }

        if (existing) existing.destroy();

        const chart = new Chart(ctx, {
          type: 'bar',
          data: {
            labels,
            datasets: [
              {
                data: values,
                backgroundColor: '#ef4444',
                borderRadius: 6,
              },
            ],
          },
          options: {
            plugins: {
              legend: { display: false },
              datalabels: {
                align: 'top',
                anchor: 'end',
                offset: -4,
                clamp: true,
                color: '#0f172a',
                font: { weight: 'bold', size: 12 },
              },
            },
            maintainAspectRatio: false,
            scales: {
              y: { beginAtZero: true },
            },
          },
          plugins: [ChartDataLabels],
        });

        this.charts.set('errorType', chart);
      }, 100);
    }

    if (this.errorStatusChartRef) {
      setTimeout(() => {
        const ctx = this.errorStatusChartRef.nativeElement.getContext('2d');
        if (!ctx) return;

        const existing = this.charts.get('errorStatus');
        const errorCodeMap = this.errorCodeCounts();

        // Create array of [code, count] pairs
        const codePairs = Object.keys(errorCodeMap)
          .map((code) => parseInt(code, 10))
          .filter((code) => Number.isFinite(code) && code >= 400 && code < 600)
          .map((code) => ({
            code: code,
            count: errorCodeMap[code] || 0,
          }))
          // Sort by count descending, with 0 counts always last
          .sort((a, b) => {
            if (a.count === 0 && b.count === 0) return a.code - b.code;
            if (a.count === 0) return 1;
            if (b.count === 0) return -1;
            return b.count - a.count;
          });

        const labels = codePairs.map((pair) => pair.code.toString());
        const values = codePairs.map((pair) => pair.count);
        const hasData = values.some((value) => Number(value) > 0);
        this.errorStatusHasData.set(hasData);

        if (!hasData) {
          if (existing) existing.destroy();
          this.charts.delete('errorStatus');
          return;
        }

        if (existing) existing.destroy();

        const palette = [
          '#ef4444',
          '#f97316',
          '#f59e0b',
          '#3b82f6',
          '#64748b',
          '#a855f7',
          '#ec4899',
          '#22c55e',
        ];
        const backgroundColor = labels.map(
          (_, idx) => palette[idx % palette.length]
        );

        const chart = new Chart(ctx, {
          type: 'pie',
          data: {
            labels,
            datasets: [
              {
                data: values,
                backgroundColor,
              },
            ],
          },
          options: {
            plugins: {
              legend: { position: 'top' },
              datalabels: {
                anchor: 'center',
                align: 'center',
                offset: 0,
                clamp: true,
                clip: false,
                color: '#ffffff',
                font: { weight: 'bold', size: 10 },
                formatter: (value: any, pluginCtx: any) => {
                  const dataArr = pluginCtx.chart.data.datasets[0].data;
                  const total = dataArr.reduce(
                    (acc: number, val: number) => acc + val,
                    0
                  );
                  const percent = total
                    ? ((value / total) * 100).toFixed(1)
                    : '0';
                  const label =
                    pluginCtx.chart.data.labels?.[pluginCtx.dataIndex] ?? '';
                  return label
                    ? `${label}: ${value}\n(${percent}%)`
                    : `${value}\n(${percent}%)`;
                },
              },
            },
          },
          plugins: [ChartDataLabels],
        });

        this.charts.set('errorStatus', chart);
      }, 100);
    }
  }

  renderLLMEvaluation(evalScores: Record<string, number[]>) {
    if (!evalScores) {
      console.warn('⚠️ No evaluation data available from backend.');
      this.llmRadarHasData.set(false);
      const existingChart = this.charts.get('llmRadar');
      if (existingChart) existingChart.destroy();
      this.charts.delete('llmRadar');
      this.llmWeightedSummary = [];
      return;
    }

    const labels = [
      'Functional & Endpoint Coverage',
      'Negative & Error Handling',
      'Validation Accuracy (Schema / Data)',
      'Authentication & Authorization Testing',
      'Security Testing (SQLi, XSS, Payload Sanitization)',
      'Performance & Rate Limiting',
      'Integration / Workflow Scenarios',
      'Overall Test Coverage',
      'Schema Reuse & Maintainability',
      'Response Validation & Consistency',
    ];

    if (!this.llmRadarChartRef) return;
    const ctx = this.llmRadarChartRef.nativeElement.getContext('2d');
    if (!ctx) return;

    const bgColors = [
      'rgba(37, 99, 235, 0.2)',
      'rgba(22, 163, 74, 0.2)',
      'rgba(239, 68, 68, 0.2)',
      'rgba(234, 179, 8, 0.2)',
    ];
    const borderColors = [
      'rgba(37, 99, 235, 1)',
      'rgba(22, 163, 74, 1)',
      'rgba(239, 68, 68, 1)',
      'rgba(234, 179, 8, 1)',
    ];

    const models = Object.keys(evalScores);
    const hasData =
      models.length > 0 &&
      models.some(
        (model) =>
          Array.isArray(evalScores[model]) &&
          evalScores[model].some((value) => Number.isFinite(value))
      );
    this.llmRadarHasData.set(hasData);

    const existing = this.charts.get('llmRadar');
    if (!hasData) {
      if (existing) existing.destroy();
      this.charts.delete('llmRadar');
      this.llmWeightedSummary = [];
      return;
    }

    if (existing) existing.destroy();

    const datasets = models.map((model, idx) => ({
      label: model,
      data: evalScores[model],
      backgroundColor: bgColors[idx % bgColors.length],
      borderColor: borderColors[idx % borderColors.length],
      pointBackgroundColor: borderColors[idx % borderColors.length],
      fill: true,
    }));

    const chart = new Chart(ctx, {
      type: 'radar',
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: 20 },
        plugins: {
          legend: { position: 'top' },
          datalabels: { display: false },
        },
        scales: {
          r: {
            beginAtZero: true,
            max: 5,
            pointLabels: { padding: 10, font: { size: 13 } },
          },
        },
      },
    });

    this.charts.set('llmRadar', chart);
    this.updateWeightedScoreSummary(evalScores);
  }

  updateWeightedScoreSummary(evalScores: Record<string, number[]>) {
    // Corresponding metric weights (sum = 100%)
    const weights = [20, 15, 15, 10, 10, 10, 5, 5, 5, 5];

    // Compute Technical (1–5) = 70% and Practical (6–10) = 30%
    const technicalIndices = [0, 1, 2, 3, 4];
    const practicalIndices = [5, 6, 7, 8, 9];

    const summary: {
      model: string;
      technical: number;
      practical: number;
      total: number;
    }[] = [];

    for (const model in evalScores) {
      const scores = evalScores[model];

      // Weighted technical score
      const technical = technicalIndices.reduce(
        (acc, i) => acc + scores[i] * (weights[i] / 100),
        0
      );

      // Weighted practical score
      const practical = practicalIndices.reduce(
        (acc, i) => acc + scores[i] * (weights[i] / 100),
        0
      );

      const total = (technical + practical) * 20; // Convert 0–5 weighted scale to /100

      summary.push({
        model,
        technical: Number((technical * 20).toFixed(1)), // scale /100
        practical: Number((practical * 20).toFixed(1)),
        total: Number(total.toFixed(1)),
      });
    }

    // Sort models by total descending (optional)
    summary.sort((a, b) => b.total - a.total);

    // Bind to your template
    this.llmWeightedSummary = summary;
  }

  openTab(tab: string) {
    this.activeTab = tab;
    const report = this.testReport();
    if (!report) return;

    // Re-render charts when switching tabs
    setTimeout(() => {
      if (tab === 'Overview') {
        const categories = report.categories || {};
        const categoryNames = Object.keys(categories);
        const passedCounts: number[] = [];
        const failedCounts: number[] = [];
        const skippedCounts: number[] = [];

        categoryNames.forEach((cat) => {
          const subcats = categories[cat];
          let catPassed = 0,
            catFailed = 0,
            catSkipped = 0;
          Object.values(subcats).forEach((subcat: any) => {
            catPassed += subcat.passed || 0;
            catFailed += subcat.failed || 0;
            catSkipped += subcat.skipped || 0;
          });
          passedCounts.push(catPassed);
          failedCounts.push(catFailed);
          skippedCounts.push(catSkipped);
        });
        this.renderOverviewChart(
          categoryNames,
          passedCounts,
          failedCounts,
          skippedCounts
        );
      } else if (tab === 'APIAnalysis') {
        const { endpointsMap, methodsMap } = this.analyzeAPITests(
          report.categories
        );
        this.renderAPIAnalysisCharts(report, endpointsMap, methodsMap);
      } else if (tab === 'PerformanceMetrics') {
        this.renderPerformanceMetrics(report);
      } else if (tab === 'LLMEvaluation') {
        this.renderLLMEvaluation(this.llmEvaluation);
      }
    }, 100);
  }

  openPerfTab(tab: string) {
    this.activePerfTab = tab;
    if (tab === 'PerfMain' && this.testReport()) {
      setTimeout(() => {
        this.renderPerformanceMetrics(this.testReport()!);
      }, 100);
    } else if (tab === 'ErrorInsightsSub' && this.testReport()) {
      // Ensure error insights charts render when tab becomes visible
      this.renderErrorInsightsWhenReady();
    }
  }

  onAPISectionChange() {
    const report = this.testReport();
    if (report) {
      const { endpointsMap, methodsMap } = this.analyzeAPITests(
        report.categories
      );
      setTimeout(() => {
        this.renderAPIAnalysisCharts(report, endpointsMap, methodsMap);
      }, 100);
    }
  }

  // Robust renderer that waits for canvases to exist before drawing Error & Failure charts
  private renderErrorInsightsWhenReady(tries: number = 10) {
    if (!this.testReport()) return;
    const haveRefs =
      !!this.errorTypeChartRef?.nativeElement &&
      !!this.errorStatusChartRef?.nativeElement;
    if (haveRefs) {
      this.renderPerformanceMetrics(this.testReport()!);
      return;
    }
    if (tries <= 0) return;
    setTimeout(() => this.renderErrorInsightsWhenReady(tries - 1), 100);
  }

  // Pagination controls
  nextPage() {
    if (this.page() < this.totalPages()) {
      this.page.set(this.page() + 1);
      this.applyFilters();
    }
  }

  prevPage() {
    if (this.page() > 1) {
      this.page.set(this.page() - 1);
      this.applyFilters();
    }
  }

  getStatusColor(status: string): string {
    switch (status) {
      case 'passed':
        return '#28a745';
      case 'failed':
        return '#dc3545';
      case 'skipped':
        return '#ffc107';
      default:
        return '#1e293b';
    }
  }

  goBack() {
    this.router.navigate([''], { queryParams: { step: 'test-runner' } });
  }

  // Details view handlers
  selectedTest = signal<any | null>(null);
  viewTestDetails(test: any) {
    this.selectedTest.set(test);
  }
  closeDetails() {
    this.selectedTest.set(null);
  }
}
