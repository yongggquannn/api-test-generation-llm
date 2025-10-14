import { Injectable, signal } from '@angular/core';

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

    // Clear generated cases when new file is uploaded
    this.generatedCases.set(null);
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
}
