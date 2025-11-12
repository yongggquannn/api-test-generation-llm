import { Component, signal } from '@angular/core';
import { Router } from '@angular/router';
import { WizardStateService } from '../wizard-state.service';
import * as yaml from 'js-yaml';
import { CommonModule } from '@angular/common';

@Component({
  standalone: true,
  selector: 'app-upload-step',
  imports: [CommonModule],
  template: `
    <div class="upload-container">
      <h2 class="title">Upload Configuration File</h2>
      <p class="subtitle">
        Upload a JSON or YAML file to generate and run test cases
      </p>

      <div class="upload-card">
        <h3 class="card-title">File Upload</h3>
        <p class="card-subtitle">
          Select a JSON or YAML file containing your test configuration
        </p>

        <!-- Show dropzone when no file is uploaded -->
        <div
          *ngIf="!uploadedFileName()"
          class="dropzone"
          (dragover)="onDragOver($event)"
          (dragleave)="isDragging.set(false)"
          (drop)="onDrop($event)"
          [class.dragging]="isDragging()"
          (click)="fileInput.click()"
          tabindex="0"
          (keydown.enter)="fileInput.click()"
          (keydown.space)="fileInput.click()"
          aria-label="Upload area. Click or drop a file."
        >
          <div class="file-icons">
            <!-- JSON Icon with {} -->
            <svg
              class="file-icon json-icon"
              width="48"
              height="48"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
            >
              <path
                d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"
              ></path>
              <polyline points="14 2 14 8 20 8"></polyline>
              <text
                x="12"
                y="16"
                text-anchor="middle"
                font-size="8"
                font-weight="50"
                fill="currentColor"
                font-family="system-ui, -apple-system, sans-serif"
              >
                {{ '{ }' }}
              </text>
            </svg>

            <!-- YAML Icon with <> -->
            <svg
              class="file-icon yaml-icon"
              width="48"
              height="48"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
            >
              <path
                d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"
              ></path>
              <polyline points="14 2 14 8 20 8"></polyline>
              <text
                x="12"
                y="16"
                text-anchor="middle"
                font-size="8"
                font-weight="50"
                fill="currentColor"
                font-family="system-ui, -apple-system, sans-serif"
              >
                {{ '< >' }}
              </text>
            </svg>
          </div>

          <p class="dropzone-text">
            Drag and drop your file here, or click to browse
          </p>
          <p class="dropzone-hint">Supports JSON and YAML files</p>

          <button
            type="button"
            class="choose-file-btn"
            (click)="$event.stopPropagation(); fileInput.click()"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
              <polyline points="17 8 12 3 7 8"></polyline>
              <line x1="12" y1="3" x2="12" y2="15"></line>
            </svg>
            Choose File
          </button>

          <input
            #fileInput
            type="file"
            accept=".json,.yaml,.yml,application/json,text/yaml"
            (change)="onFile($event)"
            hidden
          />
        </div>

        <!-- Show uploaded file status -->
        <div *ngIf="uploadedFileName()" class="uploaded-file-container">
          <div class="uploaded-file-card" [class.error]="hasError()">
            <div class="file-info">
              <div
                class="file-icon-large"
                [class.json-type]="fileType() === 'json'"
                [class.yaml-type]="fileType() === 'yaml'"
              >
                <!-- JSON Icon with {} -->
                <svg
                  *ngIf="fileType() === 'json'"
                  width="40"
                  height="40"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                >
                  <path
                    d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"
                  ></path>
                  <polyline points="14 2 14 8 20 8"></polyline>
                  <text
                    x="12"
                    y="16"
                    text-anchor="middle"
                    font-size="7"
                    font-weight="50"
                    fill="currentColor"
                    font-family="system-ui, -apple-system, sans-serif"
                  >
                    {{ '{ }' }}
                  </text>
                </svg>

                <!-- YAML Icon with <> -->
                <svg
                  *ngIf="fileType() === 'yaml'"
                  width="40"
                  height="40"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                >
                  <path
                    d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"
                  ></path>
                  <polyline points="14 2 14 8 20 8"></polyline>
                  <text
                    x="12"
                    y="16"
                    text-anchor="middle"
                    font-size="7"
                    font-weight="50"
                    fill="currentColor"
                    font-family="system-ui, -apple-system, sans-serif"
                  >
                    {{ '< >' }}
                  </text>
                </svg>
              </div>
              <div class="file-details">
                <div class="file-name">{{ uploadedFileName() }}</div>
                <div class="file-status" [class.error-status]="hasError()">
                  <svg
                    *ngIf="!hasError()"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.5"
                  >
                    <polyline points="20 6 9 17 4 12"></polyline>
                  </svg>
                  <svg
                    *ngIf="hasError()"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.5"
                  >
                    <circle cx="12" cy="12" r="10"></circle>
                    <line x1="15" y1="9" x2="9" y2="15"></line>
                    <line x1="9" y1="9" x2="15" y2="15"></line>
                  </svg>
                  {{
                    hasError()
                      ? 'Error parsing file'
                      : 'File uploaded successfully'
                  }}
                </div>
              </div>
            </div>
            <button
              type="button"
              class="change-file-btn"
              (click)="fileInput.click()"
              title="Change file"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <polyline points="17 8 12 3 7 8"></polyline>
                <line x1="12" y1="3" x2="12" y2="15"></line>
              </svg>
              Change File
            </button>
          </div>

          <input
            #fileInput
            type="file"
            accept=".json,.yaml,.yml,application/json,text/yaml"
            (change)="onFile($event)"
            hidden
          />
        </div>

        <div *ngIf="message()" class="message" [class.error]="hasError()">
          {{ message() }}
        </div>
      </div>

      <div class="actions">
        <button
          class="continue-btn"
          [disabled]="!canContinue()"
          (click)="next()"
        >
          Continue
        </button>
      </div>
    </div>
  `,
  styles: [
    `
      /* Upload Content */
      .upload-container {
        max-width: 800px;
        margin: 0 auto;
        padding: 32px 16px;
      }

      .title {
        font-size: 2rem;
        font-weight: 600;
        color: #111827;
        text-align: center;
        margin: 0 0 12px 0;
      }

      .subtitle {
        font-size: 1rem;
        color: #6b7280;
        text-align: center;
        margin: 0 0 48px 0;
      }

      .upload-card {
        background: #ffffff;
        border: 1px solid #e5e7eb;
        border-radius: 12px;
        padding: 32px;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
      }

      .card-title {
        font-size: 1.25rem;
        font-weight: 600;
        color: #111827;
        margin: 0 0 8px 0;
      }

      .card-subtitle {
        font-size: 0.95rem;
        color: #6b7280;
        margin: 0 0 24px 0;
      }

      .dropzone {
        border: 2px dashed #d1d5db;
        border-radius: 12px;
        padding: 48px 32px;
        text-align: center;
        cursor: pointer;
        transition: all 0.2s ease;
        background: #fafafa;
      }

      .dropzone:hover {
        border-color: #9ca3af;
        background: #f9fafb;
      }

      .dropzone.dragging {
        background: #f0f9ff;
        border-color: #3b82f6;
      }

      .file-icons {
        display: flex;
        justify-content: center;
        gap: 16px;
        margin-bottom: 24px;
      }

      .file-icon {
        color: #9ca3af;
        transition: color 0.2s ease;
      }

      .json-icon {
        color: #f59e0b;
      }

      .yaml-icon {
        color: #8b5cf6;
      }

      .dropzone-text {
        font-size: 1rem;
        color: #374151;
        margin: 0 0 8px 0;
        font-weight: 500;
      }

      .dropzone-hint {
        color: #9ca3af;
        font-size: 0.9rem;
        margin: 0 0 24px 0;
      }

      .choose-file-btn {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 10px 20px;
        border-radius: 8px;
        border: none;
        background: #111827;
        color: #ffffff;
        font-size: 0.95rem;
        font-weight: 500;
        cursor: pointer;
        transition: background 0.2s ease;
      }

      .choose-file-btn:hover {
        background: #1f2937;
      }

      .choose-file-btn svg {
        flex-shrink: 0;
      }

      /* Uploaded File Styles */
      .uploaded-file-container {
        margin-bottom: 16px;
      }

      .uploaded-file-card {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 20px;
        border-radius: 12px;
        border: 2px solid #10b981;
        background: #f0fdf4;
        transition: all 0.2s ease;
      }

      .uploaded-file-card.error {
        border-color: #ef4444;
        background: #fef2f2;
      }

      .file-info {
        display: flex;
        align-items: center;
        gap: 16px;
        flex: 1;
        min-width: 0;
      }

      .file-icon-large {
        flex-shrink: 0;
        color: #10b981;
      }

      .file-icon-large.json-type {
        color: #f59e0b;
      }

      .file-icon-large.yaml-type {
        color: #8b5cf6;
      }

      .uploaded-file-card.error .file-icon-large {
        color: #ef4444;
      }

      .file-details {
        flex: 1;
        min-width: 0;
      }

      .file-name {
        font-size: 1rem;
        font-weight: 600;
        color: #111827;
        margin-bottom: 4px;
        word-break: break-word;
      }

      .file-status {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 0.875rem;
        color: #059669;
        font-weight: 500;
      }

      .file-status.error-status {
        color: #dc2626;
      }

      .file-status svg {
        flex-shrink: 0;
      }

      .change-file-btn {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 10px 20px;
        border-radius: 8px;
        border: 1px solid #d1d5db;
        background: #ffffff;
        color: #374151;
        font-size: 0.9rem;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.2s ease;
        flex-shrink: 0;
      }

      .change-file-btn:hover {
        background: #f9fafb;
        border-color: #9ca3af;
      }

      .change-file-btn svg {
        flex-shrink: 0;
      }

      .message {
        margin-top: 16px;
        padding: 12px 16px;
        border-radius: 8px;
        background: #f0fdf4;
        border: 1px solid #bbf7d0;
        color: #166534;
        font-size: 0.9rem;
      }

      .message.error {
        background: #fef2f2;
        border-color: #fecaca;
        color: #991b1b;
      }

      .actions {
        margin-top: 24px;
        display: flex;
        justify-content: flex-end;
      }

      .continue-btn {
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

      .continue-btn:hover:not(:disabled) {
        background: #059669;
        border-color: #059669;
      }

      .continue-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
    `,
  ],
})
export class UploadStepComponent {
  isDragging = signal(false);
  message = signal<string | null>(null);
  hasError = signal(false);
  uploadedFileName = signal<string | null>(null);
  fileType = signal<'json' | 'yaml' | null>(null);

  constructor(private state: WizardStateService, private router: Router) {}

  onDragOver(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(true);
  }

  onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(false);
    const file = ev.dataTransfer?.files?.[0];
    if (file) {
      this.read(file);
    }
  }

  onFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      this.read(file);
      input.value = '';
    }
  }

  private async read(file: File) {
    const text = await file.text();
    const errors: string[] = [];
    let parsed: any = null;

    // Determine file type
    const isYaml = /\.(ya?ml)$/i.test(file.name);
    this.fileType.set(isYaml ? 'yaml' : 'json');

    try {
      if (isYaml) parsed = yaml.load(text);
      else parsed = JSON.parse(text);
    } catch (e: any) {
      errors.push(`Parse error: ${e?.message ?? 'Unknown'}`);
    }

    // Run CLI validation if file parsed successfully
    let analyserValidation;
    const isDevelopment = window.location.hostname === 'localhost';

    if (isDevelopment) {
      // Bypass validation in development mode
      analyserValidation = {
        success: true,
        specType: 'Unknown',
        diagnostics: [],
      };
    } else if (errors.length === 0 && window.electronAPI) {
      try {
        analyserValidation = await window.electronAPI.validateSpec(text);
      } catch (e: any) {
        console.error('CLI validation error:', e);
        analyserValidation = {
          success: false,
          error: `Validation error: ${e?.message ?? 'Unknown'}`,
        };
      }
    } else if (errors.length === 0) {
      console.warn(
        'electronAPI not available - running without CLI validation'
      );
    }

    this.state.setUpload({
      rawText: text,
      asJson: parsed,
      errors,
      fileName: file.name,
      analyserValidation,
    });

    this.hasError.set(errors.length > 0);
    this.uploadedFileName.set(file.name);
    this.message.set(errors.length ? errors[0] : `✓ Loaded ${file.name}`);
  }

  canContinue() {
    console.log('Debug canContinue:', {
      uploadedFileName: this.uploadedFileName(),
      hasError: this.hasError(),
      stateIsValid: this.state.isValid(),
      stateUploaded: this.state.uploaded(),
    });

    return (
      !!this.uploadedFileName() &&
      !this.hasError() &&
      this.state.isValid() &&
      this.state.uploaded() !== null
    ); // Extra safety check
  }

  next() {
    this.router.navigate([''], { queryParams: { step: 'validate' } });
  }
}
