import { Injectable, signal } from '@angular/core';

export type UploadedConfig = {
  rawText: string;
  asJson: any | null;
  errors: string[];
  fileName?: string; // Optional: store the filename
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

    // Can generate tests only if all validations pass
    const hasParseErrors = payload.errors.length > 0;
    const hasParsedData = !!payload.asJson;
    const config = payload.asJson;
    const hasEndpoints = config && (config.endpoints || config.paths);
    const hasVersion =
      config &&
      (config.version ||
        config.info?.version ||
        config.openapi ||
        config.swagger);
    const hasRequiredFields = hasEndpoints && hasVersion;
    const hasValidEndpoints =
      config &&
      ((config.endpoints && config.endpoints.length > 0) ||
        (config.paths && Object.keys(config.paths).length > 0));

    // Only can generate if no errors AND has all required fields AND has endpoints
    this.canGenerate.set(
      !hasParseErrors && hasParsedData && hasRequiredFields && hasValidEndpoints
    );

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
