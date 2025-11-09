import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

export interface TestCategory {
  title: string;
  category: string;
  subcategory: string;
}

export interface CategorizeTestsRequest {
  openapiSpec: string | object;
  testCases: string;
}

export interface CategorizeTestsResponse {
  success: boolean;
  categories: TestCategory[];
}

export interface RunTestsRequest {
  testFilePath: string;
  categorization?: TestCategory[];
  testNamePattern?: string;
}

export interface TestResult {
  title: string;
  status: 'passed' | 'failed' | 'pending';
  duration: number;
  failureMessages: string[];
}

export interface CategoryResults {
  passed: number;
  failed: number;
  skipped: number;
  tests: TestResult[];
}

export interface TestReport {
  summary: {
    totalTests: number;
    passed: number;
    failed: number;
    skipped: number;
    totalExecutionTime: number;
    totalTestTime: number;
    averageTimePerTest: number;
  };
  categories: {
    [category: string]: {
      [subcategory: string]: CategoryResults;
    };
  };
}

export interface RunTestsResponse {
  success: boolean;
  report: TestReport;
  reportPath?: string;
}

export interface MockServerStartRequest {
  mockServerFile: string;
}

export interface MockServerStartResponse {
  success: boolean;
  message: string;
  port: number;
}

export interface MockServerStatusResponse {
  running: boolean;
  pid: number | null;
}

@Injectable({
  providedIn: 'root'
})
export class TestExecutionService {
  private apiUrl = 'http://localhost:3000/api';

  constructor(private http: HttpClient) {}

  /**
   * Categorize test cases using LLM
   */
  categorizeTests(request: CategorizeTestsRequest): Observable<TestCategory[]> {
    return this.http.post<CategorizeTestsResponse>(`${this.apiUrl}/categorize-tests`, request).pipe(
      map(response => response.categories),
      catchError(this.handleError)
    );
  }

  /**
   * Run Jest tests with optional categorization and pattern matching
   */
  runTests(request: RunTestsRequest): Observable<RunTestsResponse> {
    return this.http.post<RunTestsResponse>(`${this.apiUrl}/run-tests`, request).pipe(
      catchError(this.handleError)
    );
  }

  /**
   * Start the mock server
   */
  startMockServer(request: MockServerStartRequest): Observable<MockServerStartResponse> {
    return this.http.post<MockServerStartResponse>(`${this.apiUrl}/mock-server/start`, request).pipe(
      catchError(this.handleError)
    );
  }

  /**
   * Stop the mock server
   */
  stopMockServer(): Observable<{ success: boolean; message: string }> {
    return this.http.post<{ success: boolean; message: string }>(`${this.apiUrl}/mock-server/stop`, {}).pipe(
      catchError(this.handleError)
    );
  }

  /**
   * Get mock server status
   */
  getMockServerStatus(): Observable<MockServerStatusResponse> {
    return this.http.get<MockServerStatusResponse>(`${this.apiUrl}/mock-server/status`).pipe(
      catchError(this.handleError)
    );
  }

  /**
   * Get test report from file
   */
  getTestReport(reportFileName: string): Observable<TestReport> {
    return this.http.get<{ success: boolean; report: TestReport }>(`${this.apiUrl}/test-report/${reportFileName}`).pipe(
      map(response => response.report),
      catchError(this.handleError)
    );
  }

  /**
   * List available test reports
   */
  listTestReports(): Observable<Array<{ fileName: string; path: string; lastModified: Date }>> {
    return this.http.get<{ success: boolean; reports: Array<{ fileName: string; path: string; lastModified: string }> }>(`${this.apiUrl}/test-reports`).pipe(
      map(response => response.reports.map(r => ({ ...r, lastModified: new Date(r.lastModified) }))),
      catchError(this.handleError)
    );
  }

  private handleError(error: HttpErrorResponse) {
    let errorMessage = 'An error occurred';

    if (error.error instanceof ErrorEvent) {
      errorMessage = `Error: ${error.error.message}`;
    } else {
      errorMessage = error.error?.message || error.message || `Error Code: ${error.status}`;
    }

    console.error('Test Execution API Error:', errorMessage);
    return throwError(() => new Error(errorMessage));
  }
}
