import { Component, computed } from '@angular/core';
import { Router } from '@angular/router';
import { WizardStateService } from '../wizard-state.service';
import { CommonModule } from '@angular/common';

interface ValidationCheck {
  label: string;
  status: 'passed' | 'failed';
  description: string;
}

interface FileInfo {
  fileName: string;
  fileSize: string;
  version: string;
  testSuite: string;
}

interface ConfigSummary {
  apiEndpoints: number;
  assertions: number;
  apiVersion: string;
  type: string;
}

@Component({
  standalone: true,
  selector: 'app-validate-step',
  imports: [CommonModule],
  template: `
    <div class="validation-container">
      <h2 class="section-title">File Status & Validation</h2>
      <p class="section-subtitle">
        Review the parsed configuration and validation results
      </p>

      <!-- Status Banner -->
      <div [class]="'status-banner ' + (valid() ? 'success' : 'error')">
        <div class="status-icon">
          <span *ngIf="valid()">✓</span>
          <span *ngIf="!valid()">✕</span>
        </div>
        <div class="status-content">
          <h3 class="status-title">
            {{ valid() ? 'File Successfully Parsed' : 'Validation Failed' }}
          </h3>
          <p class="status-message">
            {{
              valid()
                ? fileInfo().fileName +
                  ' has been validated and is ready for test generation'
                : getFailureMessage()
            }}
          </p>
        </div>
      </div>

      <!-- Main Content Grid -->
      <div class="content-grid">
        <!-- File Information -->
        <div class="info-card">
          <h3 class="card-title">File Information</h3>
          <p class="card-subtitle">Basic file details and metadata</p>

          <div class="info-row">
            <span class="info-label">File Name</span>
            <span class="info-value">
              <span class="file-icon">📄</span>
              {{ fileInfo().fileName }}
            </span>
          </div>

          <div class="info-row">
            <span class="info-label">File Size</span>
            <span class="info-value">{{ fileInfo().fileSize }}</span>
          </div>

          <div class="info-row">
            <span class="info-label">Version</span>
            <span class="info-value">{{ fileInfo().version }}</span>
          </div>

          <div class="info-row">
            <span class="info-label">Test Suite</span>
            <span class="info-value">{{ fileInfo().testSuite }}</span>
          </div>
        </div>

        <!-- Configuration Summary -->
        <div class="info-card">
          <h3 class="card-title">Configuration Summary</h3>
          <p class="card-subtitle">Overview of test configuration</p>

          <div class="info-row">
            <span class="info-label">API Endpoints</span>
            <span class="badge">{{ configSummary().apiEndpoints }}</span>
          </div>

          <div class="info-row">
            <span class="info-label">Assertions</span>
            <span class="badge">{{ configSummary().assertions }}</span>
          </div>

          <div class="info-row">
            <span class="info-label">API Version</span>
            <span class="info-value">{{ configSummary().apiVersion }}</span>
          </div>

          <div class="info-row">
            <span class="info-label">Type</span>
            <span class="type-badge">{{ configSummary().type }}</span>
          </div>
        </div>
      </div>

      <!-- Validation Results -->
      <div class="validation-card">
        <h3 class="card-title">Validation Results</h3>
        <p class="card-subtitle">Automated validation checks</p>

        <div class="validation-list">
          <div
            *ngFor="let check of validationChecks()"
            [class]="'validation-item ' + check.status"
          >
            <div class="validation-icon">
              <span *ngIf="check.status === 'passed'">✓</span>
              <span *ngIf="check.status === 'failed'">✕</span>
            </div>
            <div class="validation-content">
              <div class="validation-header">
                <span class="validation-label">{{ check.label }}</span>
                <span [class]="'validation-status-badge ' + check.status">
                  {{ check.status }}
                </span>
              </div>
              <p class="validation-description">{{ check.description }}</p>
            </div>
          </div>
        </div>
      </div>

      <!-- Action Buttons -->
      <div class="action-buttons">
        <button class="btn btn-secondary" (click)="back()">← Back</button>
        <button
          class="btn btn-primary"
          (click)="next()"
          [disabled]="!valid()"
          [title]="
            !valid()
              ? 'Fix validation errors before proceeding'
              : 'Generate test cases'
          "
        >
          Generate Tests →
        </button>
      </div>
    </div>
  `,
  styles: [
    `
      .validation-container {
        max-width: 900px;
        margin: 0 auto;
        padding: 2rem;
      }

      .section-title {
        font-size: 1.5rem;
        font-weight: 600;
        margin-bottom: 0.5rem;
        color: #1f2937;
      }

      .section-subtitle {
        color: #6b7280;
        margin-bottom: 2rem;
      }

      .status-banner {
        display: flex;
        gap: 1rem;
        padding: 1.25rem;
        border-radius: 0.5rem;
        margin-bottom: 2rem;
        border: 1px solid;
      }

      .status-banner.success {
        background-color: #f0fdf4;
        border-color: #86efac;
      }

      .status-banner.error {
        background-color: #fef2f2;
        border-color: #fca5a5;
      }

      .status-icon {
        flex-shrink: 0;
        width: 1.5rem;
        height: 1.5rem;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 1.25rem;
      }

      .status-banner.success .status-icon {
        color: #16a34a;
      }

      .status-banner.error .status-icon {
        color: #dc2626;
      }

      .status-content {
        flex: 1;
      }

      .status-title {
        font-size: 1rem;
        font-weight: 600;
        margin: 0 0 0.25rem 0;
        color: #1f2937;
      }

      .status-message {
        margin: 0;
        font-size: 0.875rem;
        color: #6b7280;
      }

      .content-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
        gap: 1.5rem;
        margin-bottom: 2rem;
      }

      .info-card {
        background: #fff;
        border: 1px solid #e5e7eb;
        border-radius: 0.5rem;
        padding: 1.5rem;
      }

      .card-title {
        font-size: 1rem;
        font-weight: 600;
        margin: 0 0 0.25rem 0;
        color: #1f2937;
      }

      .card-subtitle {
        font-size: 0.875rem;
        color: #6b7280;
        margin: 0 0 1.5rem 0;
      }

      .info-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 0.75rem 0;
        border-bottom: 1px solid #f3f4f6;
      }

      .info-row:last-child {
        border-bottom: none;
      }

      .info-label {
        font-size: 0.875rem;
        color: #6b7280;
      }

      .info-value {
        font-size: 0.875rem;
        color: #1f2937;
        font-weight: 500;
        display: flex;
        align-items: center;
        gap: 0.5rem;
      }

      .file-icon {
        font-size: 1rem;
      }

      .badge {
        background: #1f2937;
        color: white;
        padding: 0.25rem 0.625rem;
        border-radius: 9999px;
        font-size: 0.75rem;
        font-weight: 600;
      }

      .type-badge {
        background: #f3f4f6;
        color: #1f2937;
        padding: 0.25rem 0.625rem;
        border-radius: 0.25rem;
        font-size: 0.75rem;
        font-weight: 500;
      }

      .validation-card {
        background: #fff;
        border: 1px solid #e5e7eb;
        border-radius: 0.5rem;
        padding: 1.5rem;
        margin-bottom: 2rem;
      }

      .validation-list {
        display: flex;
        flex-direction: column;
        gap: 1rem;
      }

      .validation-item {
        display: flex;
        gap: 1rem;
        padding: 1rem;
        border-radius: 0.375rem;
        border: 1px solid;
      }

      .validation-item.passed {
        background-color: #f0fdf4;
        border-color: #86efac;
      }

      .validation-item.failed {
        background-color: #fef2f2;
        border-color: #fca5a5;
      }

      .validation-icon {
        flex-shrink: 0;
        width: 1.25rem;
        height: 1.25rem;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      .validation-item.passed .validation-icon {
        color: #16a34a;
      }

      .validation-item.failed .validation-icon {
        color: #dc2626;
      }

      .validation-content {
        flex: 1;
      }

      .validation-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 0.25rem;
      }

      .validation-label {
        font-weight: 600;
        font-size: 0.875rem;
        color: #1f2937;
      }

      .validation-status-badge {
        padding: 0.125rem 0.5rem;
        border-radius: 0.25rem;
        font-size: 0.75rem;
        font-weight: 600;
        text-transform: lowercase;
      }

      .validation-status-badge.passed {
        background: #16a34a;
        color: white;
      }

      .validation-status-badge.failed {
        background: #dc2626;
        color: white;
      }

      .validation-description {
        margin: 0;
        font-size: 0.875rem;
        color: #6b7280;
      }

      .action-buttons {
        display: flex;
        justify-content: space-between;
        gap: 1rem;
      }

      .btn {
        padding: 0.625rem 1.25rem;
        border-radius: 0.375rem;
        font-weight: 500;
        font-size: 0.875rem;
        cursor: pointer;
        border: none;
        transition: all 0.2s;
      }

      .btn-secondary {
        background: #f3f4f6;
        color: #1f2937;
      }

      .btn-secondary:hover {
        background: #e5e7eb;
      }

      .btn-primary {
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

      .btn-primary:hover:not(:disabled) {
        background: #059669;
        border-color: #059669;
      }

      .btn-primary:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
    `,
  ],
})
export class ValidateStepComponent {
  valid = computed(() => this.state.canGenerate());

  // Get upload data from state
  private uploadData = computed(() => this.state.getUpload());

  fileInfo = computed(() => {
    const data = this.uploadData();
    const config = data?.asJson;

    // Calculate file size from raw text length
    const fileSize = data?.rawText
      ? this.formatFileSize(data.rawText.length)
      : 'Unknown';

    // Get filename from state - it should always be there if file was uploaded
    const fileName = data?.fileName || 'Unknown';

    return {
      fileName,
      fileSize,
      version: config?.version || config?.info?.version || 'N/A',
      testSuite:
        config?.testSuite || config?.info?.title || config?.name || 'N/A',
    };
  });

  configSummary = computed(() => {
    const data = this.uploadData();
    const config = data?.asJson;

    // Handle different config structures (OpenAPI, custom test config, etc.)
    const endpoints = config?.paths
      ? Object.keys(config.paths).length
      : config?.endpoints?.length || 0;

    const assertions = config?.assertions?.length || 0;

    const apiVersion =
      config?.apiVersion ||
      config?.info?.version ||
      config?.openapi ||
      config?.swagger ||
      'N/A';

    const type = config?.openapi
      ? 'OpenAPI'
      : config?.swagger
      ? 'Swagger'
      : config?.type || 'TestSuite';

    return {
      apiEndpoints: endpoints,
      assertions,
      apiVersion,
      type,
    };
  });

  validationChecks = computed((): ValidationCheck[] => {
    const data = this.uploadData();
    const config = data?.asJson;
    const errors = data?.errors || [];
    const analyserValidation = data?.analyserValidation;

    const checks: ValidationCheck[] = [];

    // File Format Check
    const hasParseErrors = errors.length > 0;
    checks.push({
      label: 'File Format',
      status: hasParseErrors ? 'failed' : 'passed',
      description: hasParseErrors ? errors[0] : 'Valid JSON/YAML structure',
    });

    // Schema Validation - Use CLI diagnostics
    const cliDiagnostics = analyserValidation?.diagnostics || [];
    const hasCliErrors = cliDiagnostics.length > 0;
    const cliSuccess = analyserValidation?.success === true;

    if (!analyserValidation && !hasParseErrors) {
      checks.push({
        label: 'Schema Validation',
        status: 'failed',
        description:
          'CLI validation not available. Please ensure the app is running in Electron.',
      });
    } else if (analyserValidation?.error) {
      checks.push({
        label: 'Schema Validation',
        status: 'failed',
        description: analyserValidation.error,
      });
    } else if (!cliSuccess && !hasCliErrors) {
      checks.push({
        label: 'Schema Validation',
        status: 'failed',
        description: 'Validation failed - no specific error details available',
      });
    } else if (hasCliErrors) {
      // Show all diagnostic errors
      const errorMessages = cliDiagnostics.map((d) => d.message).join('; ');
      checks.push({
        label: 'Schema Validation',
        status: 'failed',
        description: errorMessages,
      });
    } else if (cliSuccess) {
      checks.push({
        label: 'Schema Validation',
        status: 'passed',
        description: `Valid ${
          analyserValidation?.specType || 'spec'
        } - all required fields present`,
      });
    } else {
      checks.push({
        label: 'Schema Validation',
        status: 'failed',
        description: 'Unknown validation state',
      });
    }

    // Endpoint Configuration
    const endpointCount = config?.paths
      ? Object.keys(config.paths).length
      : config?.endpoints?.length || 0;
    checks.push({
      label: 'Endpoint Configuration',
      status: endpointCount > 0 ? 'passed' : 'failed',
      description:
        endpointCount > 0
          ? `${endpointCount} endpoint${endpointCount !== 1 ? 's' : ''} found`
          : 'No endpoints defined',
    });

    // Assertion Rules
    const assertionCount = config?.assertions?.length || 0;
    checks.push({
      label: 'Assertion Rules',
      status: assertionCount >= 0 ? 'passed' : 'failed',
      description:
        assertionCount > 0
          ? `${assertionCount} assertion${
              assertionCount !== 1 ? 's' : ''
            } defined`
          : 'No assertions defined (optional)',
    });

    return checks;
  });

  private formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  }

  constructor(private state: WizardStateService, private router: Router) {}

  back() {
    this.router.navigate([''], { queryParams: { step: 'upload' } });
  }

  next() {
    if (this.valid()) {
      this.router.navigate([''], { queryParams: { step: 'generate' } });
    }
  }

  getFailureMessage(): string {
    const checks = this.validationChecks();
    const failedChecks = checks.filter((c) => c.status === 'failed');

    if (failedChecks.length === 0) {
      return 'Please review the validation results below';
    }

    const failedNames = failedChecks.map((c) => c.label).join(', ');
    return `Failed: ${failedNames}. Please fix these issues before generating tests.`;
  }
}
