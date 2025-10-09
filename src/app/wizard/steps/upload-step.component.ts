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

        <div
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
            <svg
              class="file-icon"
              width="48"
              height="48"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <path
                d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"
              ></path>
              <polyline points="14 2 14 8 20 8"></polyline>
              <path d="M12 18v-6"></path>
              <path d="m9 15 3 3 3-3"></path>
            </svg>
            <svg
              class="file-icon"
              width="48"
              height="48"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <path
                d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"
              ></path>
              <polyline points="14 2 14 8 20 8"></polyline>
              <line x1="16" y1="13" x2="8" y2="13"></line>
              <line x1="16" y1="17" x2="8" y2="17"></line>
              <polyline points="10 9 9 9 8 9"></polyline>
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
        background: #6366f1;
        color: #ffffff;
        font-size: 1rem;
        font-weight: 500;
        cursor: pointer;
        transition: background 0.2s ease;
      }

      .continue-btn:hover:not(:disabled) {
        background: #4f46e5;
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

    try {
      if (/\.(ya?ml)$/i.test(file.name)) parsed = yaml.load(text);
      else parsed = JSON.parse(text);
    } catch (e: any) {
      errors.push(`Parse error: ${e?.message ?? 'Unknown'}`);
    }

    this.state.setUpload({ rawText: text, asJson: parsed, errors });
    this.hasError.set(errors.length > 0);
    this.message.set(errors.length ? errors[0] : `✓ Loaded ${file.name}`);
  }

  canContinue() {
    return this.state.isValid();
  }

  next() {
    this.router.navigate(['validate']);
  }
}
