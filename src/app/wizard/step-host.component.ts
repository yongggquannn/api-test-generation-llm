import { Component, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { UploadStepComponent } from './steps/upload-step.component';
import { ValidateStepComponent } from './steps/validate-step.component';
import { GenerateStepComponent } from './steps/generate-step.component';
import { TestCasesStepComponent } from './steps/test-cases-step.component';
import { DashboardStepComponent } from './steps/dashboard-step.component';

@Component({
  selector: 'app-step-host',
  standalone: true,
  imports: [CommonModule, UploadStepComponent, ValidateStepComponent, GenerateStepComponent, TestCasesStepComponent, DashboardStepComponent],
  template: `
    <ng-container [ngSwitch]="step()">
      <app-upload-step *ngSwitchCase="'upload'"></app-upload-step>
      <app-validate-step *ngSwitchCase="'validate'"></app-validate-step>
      <app-generate-step *ngSwitchCase="'generate'"></app-generate-step>
      <app-test-cases-step *ngSwitchCase="'test-cases'"></app-test-cases-step>
      <app-dashboard-step *ngSwitchCase="'dashboard'"></app-dashboard-step>
      <app-upload-step *ngSwitchDefault></app-upload-step>
    </ng-container>
  `,
})
export class StepHostComponent {
  private stepParam = signal('upload');
  step = computed(() => this.stepParam().toLowerCase());

  constructor(private route: ActivatedRoute, private router: Router) {
    this.route.queryParamMap.subscribe((map) => {
      const s = map.get('step');
      this.stepParam.set(s || 'upload');
    });
  }
}


