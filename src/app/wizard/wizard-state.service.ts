import { Injectable, signal, effect } from '@angular/core';

export type ValidationDiagnostic = {
  message: string;
};

export type UploadedConfig = {
  rawText: string;
  asJson: any | null;
  errors: string[];
  fileName?: string;
  analyserValidation?: {
    success: boolean;
    specType?: string;
    diagnostics?: ValidationDiagnostic[];
    error?: string;
  };
};

// Define the structure for a test case
export interface TestCase {
  title: string; // The name/title of the test case (used for Jest pattern matching)
  description?: string; // Optional description
  // Add other properties as needed, e.g., file path, category, etc.
}

@Injectable({ providedIn: 'root' })
export class WizardStateService {
  uploaded = signal<UploadedConfig | null>(null);
  isValid = signal(false);
  canGenerate = signal(false); // New signal for validation step
  generatedCases = signal<any[] | null>(null);

  // LLM test generation state
  selectedModel = signal<string>('5'); // Default to GPT-5
  generatedTestFile = signal<string | null>(null);
  generatedMockServerFile = signal<string | null>(null);
  testFilePath = signal<string>('generated-api.test.js'); // Default test file path
  isGenerating = signal(false);
  modelId = signal<string | null>(null);
  // Signal to hold the list of *all* generated test cases (from LLM generation step)
  private generatedTestCases = signal<TestCase[]>([]);
  public getGeneratedTestCases = this.generatedTestCases.asReadonly();

  // Signal to hold the list of *selected* test cases (from user selection step)
  private selectedTestCases = signal<TestCase[]>([]);
  public getSelectedTestCases = this.selectedTestCases.asReadonly();

  // Test report state
  testReport = signal<any | null>(null);
  testReportPath = signal<string | null>(null);

  private readonly STORAGE_KEY = 'wizard-state';

  constructor() {
    // Restore state from localStorage on initialization
    this.restoreState();

    // Persist state changes to localStorage
    effect(() => {
      const state = {
        uploaded: this.uploaded(),
        isValid: this.isValid(),
        canGenerate: this.canGenerate(),
        generatedCases: this.generatedCases(),
        selectedModel: this.selectedModel(),
        generatedTestFile: this.generatedTestFile(),
        generatedMockServerFile: this.generatedMockServerFile(),
        testFilePath: this.testFilePath(),
        generatedTestCases: this.generatedTestCases(),
        selectedTestCases: this.selectedTestCases(),
        testReportPath: this.testReportPath(),
      };
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(state));
    });
  }

  setUpload(payload: UploadedConfig) {
    this.uploaded.set(payload);

    // Can proceed to validation step if ANY file was uploaded (even with parse errors)
    this.isValid.set(true); // Always allow going to step 2 if file uploaded

    // Can generate tests only if CLI validation passes with no diagnostics
    const hasParseErrors = payload.errors.length > 0;
    const analyserValidation = payload.analyserValidation;
    const analyserPassed =
      analyserValidation?.success === true &&
      (!analyserValidation.diagnostics ||
        analyserValidation.diagnostics.length === 0);

    // Only can generate if no parse errors AND CLI validation passed
    this.canGenerate.set(!hasParseErrors && analyserPassed);

    // Clear generated cases and test file when new file is uploaded
    this.generatedCases.set(null);
    this.generatedTestFile.set(null);
    this.generatedMockServerFile.set(null);
    this.generatedTestCases.set([]);
    this.selectedTestCases.set([]);
  }

  // Helper method for validate step to get upload data
  getUpload(): UploadedConfig | null {
    return this.uploaded();
  }

  // Optional: Get filename if stored
  getFileName(): string | null {
    return this.uploaded()?.fileName || null;
  }

  // Optional: Get parsed configuration
  getConfiguration(): any | null {
    return this.uploaded()?.asJson || null;
  }

  // Method to set the generated test cases (called after LLM generation)
  setGeneratedTestCases(testCases: TestCase[]): void {
    this.generatedTestCases.set(testCases);
    // Optionally, clear previous selections if new tests are generated
    this.selectedTestCases.set([]);
  }

  // Method to set the selected test cases (called after user selects them)
  setSelectedTestCases(selected: TestCase[]): void {
    this.selectedTestCases.set(selected);
  }

  // Method to update selections
  updateSelectedTestCases(selected: TestCase[]): void {
    this.setSelectedTestCases(selected);
  }

  // Convenience method to get the titles of selected tests (for runner.js)
  getSelectedTestNames(): string[] {
    return this.selectedTestCases().map(tc => tc.title);
  }

  private restoreState() {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      if (stored) {
        const state = JSON.parse(stored);
        if (state.uploaded) {
          this.uploaded.set(state.uploaded);
        }
        if (typeof state.isValid === 'boolean') {
          this.isValid.set(state.isValid);
        }
        if (typeof state.canGenerate === 'boolean') {
          this.canGenerate.set(state.canGenerate);
        }
        if (state.generatedCases) {
          this.generatedCases.set(state.generatedCases);
        }
        if (state.selectedModel) {
          this.selectedModel.set(state.selectedModel);
        }
        if (state.generatedTestFile) {
          this.generatedTestFile.set(state.generatedTestFile);
        }
        if (state.generatedMockServerFile) {
          this.generatedMockServerFile.set(state.generatedMockServerFile);
        }
        if (state.testFilePath) {
          this.testFilePath.set(state.testFilePath);
        }
        if (state.generatedTestCases) {
          this.generatedTestCases.set(state.generatedTestCases);
        }
        if (state.selectedTestCases) {
          this.selectedTestCases.set(state.selectedTestCases);
        }
        if (state.testReportPath) {
          this.testReportPath.set(state.testReportPath);
        }
      }
    } catch (error) {
      console.warn('Failed to restore wizard state from localStorage:', error);
    }
  }

  // Methods to manage test reports
  setTestReport(report: any, reportPath: string | null = null) {
    this.testReport.set(report);
    if (reportPath) {
      this.testReportPath.set(reportPath);
    }
  }

  getTestReport() {
    return this.testReport();
  }

  getTestReportPath() {
    return this.testReportPath();
  }

  // Clear all state (useful for restart)
  clearState() {
    this.uploaded.set(null);
    this.isValid.set(false);
    this.canGenerate.set(false);
    this.generatedCases.set(null);
    this.selectedModel.set('5');
    this.generatedTestFile.set(null);
    this.generatedMockServerFile.set(null);
    this.testFilePath.set('generated-api.test.js');
    this.isGenerating.set(false);
    this.generatedTestCases.set([]);
    this.selectedTestCases.set([]);
    this.testReport.set(null);
    this.testReportPath.set(null);
    localStorage.removeItem(this.STORAGE_KEY);
  }
}