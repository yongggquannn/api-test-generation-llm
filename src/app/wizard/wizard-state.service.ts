import { Injectable, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

export type UploadedConfig = {
  rawText: string;
  asJson: any | null;
  errors: string[];
};

@Injectable({ providedIn: 'root' })
export class WizardStateService {
  uploaded = signal<UploadedConfig | null>(null);
  isValid = signal(false);
  generatedCases = signal<any[] | null>(null);

  setUpload(payload: UploadedConfig) {
    this.uploaded.set(payload);
    this.isValid.set(payload.errors.length === 0 && !!payload.asJson);
  }
}
