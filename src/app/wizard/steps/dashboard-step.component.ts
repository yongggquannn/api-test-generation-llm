import { Component, computed } from '@angular/core';
import { Router } from '@angular/router';
import { WizardStateService } from '../wizard-state.service';
import { NgFor, NgIf } from '@angular/common';
import { CommonModule } from '@angular/common';

@Component({
  standalone: true,
  selector: 'app-dashboard-step',
  imports: [NgFor, NgIf, CommonModule],
  template: `
    <h2>Dashboard</h2>
    <ng-container *ngIf="cases()?.length; else emptyTpl">
      <ul>
        <li *ngFor="let c of cases()">
          <strong>{{ c.name }}</strong>
          <pre>{{ c.value | json }}</pre>
        </li>
      </ul>
      <button (click)="restart()">Start Over</button>
    </ng-container>
    <ng-template #emptyTpl>
      <p>No generated cases found.</p>
      <button (click)="restart()">Go to Upload</button>
    </ng-template>
  `,
  styles: [
    `
      ul {
        padding: 0;
        list-style: none;
        display: grid;
        gap: 12px;
      }
      li {
        border: 1px solid #e5e7eb;
        border-radius: 8px;
        padding: 12px;
      }
      pre {
        background: #f8fafc;
        padding: 8px;
        border-radius: 6px;
        overflow: auto;
      }
      button {
        margin-top: 12px;
        padding: 8px 14px;
        border-radius: 8px;
        border: 1px solid #e5e7eb;
        background: #111827;
        color: #fff;
      }
    `,
  ],
})
export class DashboardStepComponent {
  cases = computed(() => this.state.generatedCases() ?? []);
  constructor(private state: WizardStateService, private router: Router) {}
  restart() {
    this.state.uploaded.set(null);
    this.state.isValid.set(false);
    this.state.generatedCases.set(null);
    this.router.navigate(['upload']);
  }
}
