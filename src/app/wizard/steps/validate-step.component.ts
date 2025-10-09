import { Component, computed } from '@angular/core';
import { Router } from '@angular/router';
import { WizardStateService } from '../wizard-state.service';
import { CommonModule } from '@angular/common';

@Component({
  standalone: true,
  selector: 'app-validate-step',
  imports: [CommonModule],
  template: `
    <h2>File Status</h2>
    <ng-container *ngIf="valid(); else invalidTpl">
      <p>Configuration parsed successfully.</p>
      <button (click)="next()">Generate Tests</button>
    </ng-container>
    <ng-template #invalidTpl>
      <p style="color:#b91c1c">
        Invalid configuration. Please go back and re-upload.
      </p>
      <button (click)="back()">Back</button>
    </ng-template>
  `,
})
export class ValidateStepComponent {
  valid = computed(() => this.state.isValid());
  constructor(private state: WizardStateService, private router: Router) {}
  back() {
    this.router.navigate(['upload']);
  }
  next() {
    this.router.navigate(['generate']);
  }
}
