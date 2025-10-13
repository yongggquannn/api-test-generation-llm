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
  generatedCases = signal<any[] | null>(null);

  setUpload(payload: UploadedConfig) {
    this.uploaded.set(payload);
    this.isValid.set(payload.errors.length === 0 && !!payload.asJson);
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
