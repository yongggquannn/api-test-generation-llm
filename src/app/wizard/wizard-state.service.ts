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

@Injectable({ providedIn: 'root' })
export class WizardStateService {
  uploaded = signal<UploadedConfig | null>(null);
  isValid = signal(false);
  canGenerate = signal(false); // New signal for validation step
  generatedCases = signal<any[] | null>(null);

  // LLM test generation state
  selectedModel = signal<string>('5'); // Default to GPT-5
  generatedTestFile = signal<string | null>(null);
  blobUrl = signal<string | null>(null);
  isGenerating = signal(false);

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
        blobUrl: this.blobUrl(),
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
    this.blobUrl.set(null);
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
        if (state.blobUrl) {
          this.blobUrl.set(state.blobUrl);
        }
      }
    } catch (error) {
      console.warn('Failed to restore wizard state from localStorage:', error);
    }
  }

  // Clear all state (useful for restart)
  clearState() {
    this.uploaded.set(null);
    this.isValid.set(false);
    this.canGenerate.set(false);
    this.generatedCases.set(null);
    this.selectedModel.set('5');
    this.generatedTestFile.set(null);
    this.blobUrl.set(null);
    this.isGenerating.set(false);
    localStorage.removeItem(this.STORAGE_KEY);
  }
}
