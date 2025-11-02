import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  RouterLink,
  RouterOutlet,
  Router,
  NavigationEnd,
} from '@angular/router';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-wizard',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterOutlet],
  template: `
    <div class="wizard">
      <!-- Header Section -->
      <div class="wizard-header">
        <h2 class="wizard-title">Test Case Generator &amp; Runner</h2>
        <p class="wizard-subtitle">
          Upload, validate, generate, and execute test cases with comprehensive
          reporting
        </p>
      </div>

      <!-- Progress Steps -->
      <div class="steps-container">
        <!-- Step 1 -->
        <div
          class="step"
          [class.active]="currentStep >= 1"
          [class.completed]="currentStep > 1"
        >
          <a
            [routerLink]="canAccessStep(1) ? [''] : null"
            [queryParams]="{ step: 'upload' }"
            [class.disabled]="!canAccessStep(1)"
            class="step-link"
          >
            <div class="step-number">1</div>
            <div class="step-content">
              <div class="step-title">Upload File</div>
              <div class="step-description">Parse<br />JSON/YAML</div>
            </div>
          </a>
        </div>

        <div class="step-connector" [class.active]="currentStep >= 2"></div>

        <!-- Step 2 -->
        <div
          class="step"
          [class.active]="currentStep >= 2"
          [class.completed]="currentStep > 2"
        >
          <a
            [routerLink]="canAccessStep(2) ? [''] : null"
            [queryParams]="{ step: 'validate' }"
            [class.disabled]="!canAccessStep(2)"
            class="step-link"
          >
            <div class="step-number">2</div>
            <div class="step-content">
              <div class="step-title">File Status</div>
              <div class="step-description">Validate<br />Configuration</div>
            </div>
          </a>
        </div>

        <div class="step-connector" [class.active]="currentStep >= 3"></div>

        <!-- Step 3 -->
        <div
          class="step"
          [class.active]="currentStep >= 3"
          [class.completed]="currentStep > 3"
        >
          <a
            [routerLink]="canAccessStep(3) ? [''] : null"
            [queryParams]="{ step: 'generate' }"
            [class.disabled]="!canAccessStep(3)"
            class="step-link"
          >
            <div class="step-number">3</div>
            <div class="step-content">
              <div class="step-title">Generate Tests</div>
              <div class="step-description">Create Test<br />Cases</div>
            </div>
          </a>
        </div>

        <div class="step-connector" [class.active]="currentStep >= 4"></div>

        <!-- Step 4 -->
        <div
          class="step"
          [class.active]="currentStep >= 4"
          [class.completed]="currentStep > 4"
        >
          <a
            [routerLink]="canAccessStep(4) ? [''] : null"
            [queryParams]="{ step: 'test-cases' }"
            [class.disabled]="!canAccessStep(4)"
            class="step-link"
          >
            <div class="step-number">4</div>
            <div class="step-content">
              <div class="step-title">Test Cases</div>
              <div class="step-description">Review<br />Cases</div>
            </div>
          </a>
        </div>

        <div class="step-connector" [class.active]="currentStep >= 5"></div>

        <!-- Step 5 -->
        <div
          class="step"
          [class.active]="currentStep >= 5"
          [class.completed]="currentStep > 5"
        >
          <a
            [routerLink]="canAccessStep(5) ? [''] : null"
            [queryParams]="{ step: 'test-runner' }"
            [class.disabled]="!canAccessStep(5)"
            class="step-link"
          >
            <div class="step-number">5</div>
            <div class="step-content">
              <div class="step-title">Run Tests</div>
              <div class="step-description">Execute &<br />Report</div>
            </div>
          </a>
        </div>

        <div class="step-connector" [class.active]="currentStep >= 6"></div>

        <!-- Step 6 -->
        <div
          class="step"
          [class.active]="currentStep >= 6"
          [class.completed]="currentStep > 6"
        >
          <a
            [routerLink]="canAccessStep(6) ? [''] : null"
            [queryParams]="{ step: 'dashboard' }"
            [class.disabled]="!canAccessStep(6)"
            class="step-link"
          >
            <div class="step-number">6</div>
            <div class="step-content">
              <div class="step-title">Dashboard</div>
              <div class="step-description">Full Test<br />File</div>
            </div>
          </a>
        </div>
      </div>

      <!-- Router Outlet -->
      <div class="wizard-content">
        <router-outlet></router-outlet>
      </div>
    </div>
  `,
  styles: [
    `
      .wizard {
        min-height: 100vh;
        background: #f9fafb;
        justify-content: center;
        margin: 0;
        padding: 0;
      }

      .wizard-header {
        text-align: center;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        margin: 0 auto;
        padding: 1rem 0;
      }

      .wizard-title {
        font-size: 1.75rem;
        font-weight: 600;
        color: #111827;
        margin-bottom: 0.5rem;
      }

      .wizard-subtitle {
        font-size: 1rem;
        color: #6b7280;
        margin-bottom: 1rem;
      }

      .steps-container {
        display: flex;
        align-items: flex-start;
        justify-content: center;
        padding: 32px 20px;
        background: #ffffff;
        border-bottom: 1px solid #e5e7eb;
        gap: 0;
      }

      .step {
        display: flex;
        flex-direction: column;
        align-items: center;
        position: relative;
        flex: 0 0 auto;
      }

      .step-link {
        display: flex;
        flex-direction: column;
        align-items: center;
        text-decoration: none;
        cursor: pointer;
        transition: opacity 0.3s;
      }

      .step-link.disabled {
        pointer-events: none;
        opacity: 0.5;
        cursor: default;
      }

      .step-number {
        width: 56px;
        height: 56px;
        border-radius: 50%;
        background: #e5e7eb;
        color: #9ca3af;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 1.5rem;
        font-weight: 600;
        transition: all 0.3s ease;
        margin-bottom: 12px;
        z-index: 2;
        position: relative;
      }

      .step.active .step-number,
      .step.completed .step-number {
        background: #10b981;
        color: #ffffff;
      }

      .step-link:hover:not(.disabled) .step-number {
        transform: scale(1.05);
      }

      .step-content {
        display: flex;
        flex-direction: column;
        gap: 4px;
        text-align: center;
        max-width: 140px;
      }

      .step-title {
        font-size: 0.95rem;
        font-weight: 600;
        color: #111827;
        white-space: nowrap;
      }

      .step-description {
        font-size: 0.8rem;
        color: #9ca3af;
        line-height: 1.4;
      }

      .step-connector {
        width: 120px;
        height: 2px;
        background: #e5e7eb;
        position: relative;
        top: 28px;
        transition: background 0.3s ease;
        flex-shrink: 0;
      }

      .step-connector.active {
        background: #10b981;
      }

      .wizard-content {
        max-width: 1200px;
        margin: 0 auto;
        padding: 0;
      }

      @media (max-width: 768px) {
        .wizard-header {
          text-align: center;
        }

        .wizard-title {
          font-size: 1.5rem;
        }
        .wizard-subtitle {
          font-size: 0.9rem;
        }
        .steps-container {
          overflow-x: auto;
          justify-content: flex-start;
          padding: 24px 16px;
        }
        .step-connector {
          width: 60px;
        }
        .step-number {
          width: 48px;
          height: 48px;
          font-size: 1.25rem;
        }
        .step-content {
          max-width: 100px;
        }
        .step-title {
          font-size: 0.85rem;
        }
        .step-description {
          font-size: 0.7rem;
        }
      }
    `,
  ],
})
export class WizardComponent {
  currentStep = 1;

  constructor(private router: Router) {
    this.router.events
      .pipe(
        filter(
          (event): event is NavigationEnd => event instanceof NavigationEnd
        )
      )
      .subscribe((event) => {
        this.updateCurrentStep(event.url);
      });

    this.updateCurrentStep(this.router.url);
  }

  private updateCurrentStep(url: string): void {
    if (url.includes('upload')) {
      this.currentStep = Math.max(this.currentStep, 1);
    } else if (url.includes('validate')) {
      this.currentStep = Math.max(this.currentStep, 2);
    } else if (url.includes('generate')) {
      this.currentStep = Math.max(this.currentStep, 3);
    } else if (url.includes('test-cases')) {
      this.currentStep = Math.max(this.currentStep, 4);
    } else if (url.includes('test-runner')) {
      this.currentStep = Math.max(this.currentStep, 5);
    } else if (url.includes('dashboard')) {
      this.currentStep = Math.max(this.currentStep, 6);
    }
  }

  canAccessStep(stepNumber: number): boolean {
    return stepNumber <= this.currentStep;
  }
}
