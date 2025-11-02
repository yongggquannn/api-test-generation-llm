import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { WizardStateService } from '../wizard-state.service';
import { CommonModule } from '@angular/common';

/**
 * TODO: Dashboard Step Component
 *
 * This component will serve as the final dashboard view showing:
 * - Test execution results and metrics
 * - Code coverage reports
 * - Test success/failure statistics
 * - Integration with CI/CD pipeline status
 *
 * Future integration tasks:
 * - Connect to test runner service
 * - Display real-time test execution progress
 * - Show detailed error logs for failed tests
 * - Export test reports in various formats
 */
@Component({
  standalone: true,
  selector: 'app-dashboard-step',
  imports: [CommonModule],
  template: `
    <div class="dashboard-container">
      <h2>Dashboard</h2>
      <div class="placeholder">
        <p>Dashboard view - To be implemented</p>
        <p class="hint">This will show test execution results, metrics, and reports.</p>
      </div>
      <div class="action-footer">
        <button class="secondary-button" (click)="goBack()">← Back to Test Runner</button>
      </div>
    </div>
  `,
  styles: [
    `
      .dashboard-container {
        max-width: 1200px;
        margin: 0 auto;
        padding: 20px;
      }

      h2 {
        margin-bottom: 20px;
        color: #1f2937;
      }

      .placeholder {
        text-align: center;
        padding: 60px 20px;
        background: #f9fafb;
        border: 2px dashed #d1d5db;
        border-radius: 12px;
        color: #6b7280;
        margin-bottom: 20px;
      }

      .placeholder p {
        margin: 10px 0;
      }

      .hint {
        font-size: 14px;
        color: #9ca3af;
      }

      .action-footer {
        display: flex;
        gap: 12px;
        justify-content: center;
      }

      .restart-button {
        padding: 12px 24px;
        border-radius: 8px;
        border: 1px solid #e5e7eb;
        background: #111827;
        color: #fff;
        cursor: pointer;
        font-size: 16px;
        font-weight: 500;
        transition: background 0.2s;
      }

      .restart-button:hover {
        background: #1f2937;
      }

      .secondary-button {
        padding: 12px 24px;
        border-radius: 8px;
        border: 1px solid #d1d5db;
        background: white;
        color: #374151;
        cursor: pointer;
        font-size: 16px;
        font-weight: 500;
        transition: all 0.2s;
      }

      .secondary-button:hover {
        background: #f9fafb;
        border-color: #9ca3af;
      }

      .next-button {
        padding: 12px 24px;
        border-radius: 8px;
        border: 1px solid #10b981;
        background: #10b981;
        color: white;
        cursor: pointer;
        font-size: 16px;
        font-weight: 500;
        transition: background 0.2s;
      }

      .next-button:hover {
        background: #059669;
        border-color: #059669;
      }
    `,
  ],
})
export class DashboardStepComponent {
  constructor(
    private state: WizardStateService,
    private router: Router
  ) {}

  goBack() {
    this.router.navigate([''], { queryParams: { step: 'test-runner' } });
  }
}
