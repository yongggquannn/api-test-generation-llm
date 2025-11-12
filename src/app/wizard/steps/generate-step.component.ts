import { Component, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { WizardStateService } from '../wizard-state.service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  TestGenerationService,
  LLMModel,
} from '../../services/test-generation.service';

@Component({
  standalone: true,
  selector: 'app-generate-step',
  imports: [CommonModule, FormsModule],
  template: `
    <div class="generate-container">
      <h2>Generate Tests</h2>

      @if (errorMessage()) {
      <div class="error-banner">
        <strong>Error:</strong> {{ errorMessage() }}
        <p>
          Make sure the API server is running: <code>npm run api:server</code>
        </p>
      </div>
      } @if (!state.isGenerating()) {
      <div class="model-selection">
        <h3>Select LLM Model</h3>
        <div class="model-options">
          @for (model of availableModels(); track model.id) {
          <label class="model-option">
            <input
              type="radio"
              name="model"
              [value]="model.id"
              [(ngModel)]="selectedModelId"
              (change)="onModelChange()"
            />
            <span class="model-name">{{ model.name }}</span>
          </label>
          }
        </div>

        <button class="generate-button" (click)="generateTests()">
          Generate Jest Tests
        </button>
      </div>
      } @else {
      <div class="generating-status">
        <div class="spinner"></div>
        <p>Generating tests with {{ getModelName() }}...</p>
        <p class="status-detail">
          This may take 30-60 seconds depending on the specification size.
        </p>
      </div>
      }
    </div>
  `,
  styles: [
    `
      .generate-container {
        max-width: 600px;
        margin: 0 auto;
        padding: 20px;
      }

      .error-banner {
        background-color: #fee;
        border: 1px solid #fcc;
        border-radius: 4px;
        padding: 15px;
        margin-bottom: 20px;
        color: #c33;
      }

      .error-banner code {
        background: #fff;
        padding: 2px 6px;
        border-radius: 3px;
        font-size: 0.9em;
      }

      .model-selection {
        background: #f9f9f9;
        border-radius: 8px;
        padding: 20px;
        margin-top: 20px;
      }

      .model-selection h3 {
        margin-top: 0;
        margin-bottom: 15px;
        color: #333;
      }

      .model-options {
        display: flex;
        flex-direction: column;
        gap: 12px;
        margin-bottom: 20px;
      }

      .model-option {
        display: flex;
        align-items: center;
        padding: 12px;
        background: white;
        border: 2px solid #ddd;
        border-radius: 6px;
        cursor: pointer;
        transition: all 0.2s;
      }

      .model-option:hover {
        border-color: #4caf50;
        background: #f0f8f0;
      }

      .model-option input[type='radio'] {
        margin-right: 10px;
        cursor: pointer;
      }

      .model-option input[type='radio']:checked + .model-name {
        font-weight: 600;
        color: rgb(101, 86, 198);
      }

      .model-name {
        font-size: 16px;
      }

      .upload-option {
        margin: 20px 0;
        padding: 12px;
        background: white;
        border-radius: 6px;
      }

      .upload-option label {
        display: flex;
        align-items: center;
        cursor: pointer;
      }

      .upload-option input[type='checkbox'] {
        margin-right: 10px;
        cursor: pointer;
      }

      .generate-button {
        width: 100%;
        padding: 20px 24px;
        border-radius: 8px;
        border: none;
        background: #10b981;
        color: #ffffff;
        font-size: 1rem;
        font-weight: 550;
        cursor: pointer;
        transition: background 0.2s ease;
      }

      .generate-button:hover {
        background: #059669;
      }

      .generating-status {
        text-align: center;
        padding: 40px 20px;
      }

      .spinner {
        border: 4px solid #f3f3f3;
        border-top: 4px solid #4caf50;
        border-radius: 50%;
        width: 50px;
        height: 50px;
        animation: spin 1s linear infinite;
        margin: 0 auto 20px;
      }

      @keyframes spin {
        0% {
          transform: rotate(0deg);
        }
        100% {
          transform: rotate(360deg);
        }
      }

      .status-detail {
        color: #666;
        font-size: 14px;
        margin-top: 10px;
      }
    `,
  ],
})
export class GenerateStepComponent implements OnInit {
  availableModels = signal<LLMModel[]>([]);
  selectedModelId = '5'; // Default to GPT-5
  errorMessage = signal<string | null>(null);

  constructor(
    public state: WizardStateService,
    private router: Router,
    private testGenService: TestGenerationService
  ) {}

  ngOnInit() {
    // Check if we have uploaded config
    const cfg = this.state.uploaded();
    if (!cfg?.asJson) {
      this.router.navigate([''], { queryParams: { step: 'upload' } });
      return;
    }

    // Restore selected model from state
    this.selectedModelId = this.state.selectedModel();

    // Load available models
    this.loadModels();
  }

  loadModels() {
    this.testGenService.getAvailableModels().subscribe({
      next: (models) => {
        const sorted = [...models].sort((a, b) =>
          a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
        );
        this.availableModels.set(sorted);
      },
      error: (error) => {
        console.error('Failed to load models:', error);
        this.errorMessage.set(
          'Failed to connect to test generation API. ' + error.message
        );
        // Set default models as fallback
        const defaults = [
          { id: '4.1', name: 'GPT-4.1' },
          { id: '5', name: 'GPT-5' },
          { id: 'grok', name: 'Grok' },
          { id: 'mini', name: 'O3-Mini' },
        ].sort((a, b) =>
          a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
        );
        this.availableModels.set(defaults);
      },
    });
  }

  onModelChange() {
    this.state.selectedModel.set(this.selectedModelId);
  }

  getModelName(): string {
    const model = this.availableModels().find(
      (m) => m.id === this.selectedModelId
    );
    return model?.name || this.selectedModelId;
  }

  generateTests() {
    const cfg = this.state.uploaded();
    if (!cfg?.rawText) {
      this.errorMessage.set('No OpenAPI specification found');
      return;
    }

    this.state.isGenerating.set(true);
    this.errorMessage.set(null);

    this.testGenService
      .generateTests({
        openapiSpec: cfg.rawText,
        modelId: this.selectedModelId,
      })
      .subscribe({
        next: (response) => {
          console.log('Test generation successful:', response.model);

          // Store the generated test file content in state
          this.state.generatedTestFile.set(response.testFile);
          this.state.modelId.set(this.selectedModelId);

          // Store the mock server file if present
          if (response.mockServerFile) {
            this.state.generatedMockServerFile.set(response.mockServerFile);
            // Also store in localStorage for test runner component
            localStorage.setItem('mockServerFile', response.mockServerFile);
          }

          // Also keep the old generatedCases format for backward compatibility
          const cases = [
            {
              id: 1,
              name: 'Generated Jest Test File',
              value: response.testFile,
            },
          ];
          this.state.generatedCases.set(cases);

          // NEW: Save test file to disk
          const modelId = this.state.modelId();
          this.testGenService
            .saveTestFile(response.testFile, modelId!)
            .subscribe({
              next: (saveResponse) => {
                console.log('Test file saved to disk:', saveResponse.filePath);
                // Update wizard state with actual file path
                this.state.testFilePath.set(saveResponse.filePath);

                this.state.isGenerating.set(false);

                // Navigate to test cases view
                setTimeout(() => {
                  this.router.navigate([''], {
                    queryParams: { step: 'test-cases' },
                  });
                }, 500);
              },
              error: (saveError) => {
                console.error('Failed to save test file:', saveError);
                // Still allow navigation but log error
                this.errorMessage.set(
                  'Test file generated but not saved to disk: ' +
                    saveError.message
                );
                this.state.isGenerating.set(false);

                setTimeout(() => {
                  this.router.navigate([''], {
                    queryParams: { step: 'test-cases' },
                  });
                }, 500);
              },
            });
        },
        error: (error) => {
          console.error('Test generation failed:', error);
          this.errorMessage.set('Test generation failed: ' + error.message);
          this.state.isGenerating.set(false);
        },
      });
  }
}
