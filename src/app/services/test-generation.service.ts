import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

export interface LLMModel {
  id: string;
  name: string;
}

export interface GenerateTestsRequest {
  openapiSpec: string | object;
  modelId: string;
}

export interface GenerateTestsResponse {
  success: boolean;
  testFile: string;
  mockServerFile?: string;
  model: string;
  filePath?: string; // Path to saved test file in generated-tests/
}

export interface LlmEvaluationResponse {
  success: boolean;
  fileName: string;
  evaluation: Record<string, number[]>; // key = model name, value = score array
}

@Injectable({
  providedIn: 'root'
})
export class TestGenerationService {
  private apiUrl = 'http://localhost:3000/api';

  constructor(private http: HttpClient) {}

  /**
   * Get available LLM models
   */
  getAvailableModels(): Observable<LLMModel[]> {
    return this.http.get<{ models: LLMModel[] }>(`${this.apiUrl}/models`).pipe(
      map(response => response.models),
      catchError(this.handleError)
    );
  }

  /**
   * Generate Jest test file using specified LLM model
   */
  generateTests(request: GenerateTestsRequest): Observable<GenerateTestsResponse> {
    return this.http.post<GenerateTestsResponse>(`${this.apiUrl}/generate-tests`, request).pipe(
      catchError(this.handleError)
    );
  }

  /**
   * Save generated test file to disk
   */
  saveTestFile(testFile: string, modelId: string): Observable<{ success: boolean; filePath: string }> {
    return this.http.post<{ success: boolean; filePath: string }>(`${this.apiUrl}/save-test-file`, {
      testFile,
      modelId,
    }).pipe(
      catchError(this.handleError)
    );
  }

  // llm eval
  evaluateLLM(fileName: string) {
    return this.http.post<LlmEvaluationResponse>(`${this.apiUrl}/evaluate-llm`, { fileName });
  }


  /**
   * Check if API server is running
   */
  healthCheck(): Observable<boolean> {
    return this.http.get<{ status: string }>('http://localhost:3000/health').pipe(
      map(response => response.status === 'ok'),
      catchError(() => {
        console.warn('Test generation API server is not running');
        return throwError(() => new Error('API server not available'));
      })
    );
  }

  private handleError(error: HttpErrorResponse) {
    let errorMessage = 'An error occurred';

    if (error.error instanceof ErrorEvent) {
      // Client-side error
      errorMessage = `Error: ${error.error.message}`;
    } else {
      // Server-side error
      errorMessage = error.error?.message || error.message || `Error Code: ${error.status}`;
    }

    console.error('Test Generation API Error:', errorMessage);
    return throwError(() => new Error(errorMessage));
  }
}
