import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./wizard/wizard.component').then((m) => m.WizardComponent),
    children: [
      { path: '', redirectTo: 'upload', pathMatch: 'full' },
      {
        path: 'upload',
        loadComponent: () =>
          import('./wizard/steps/upload-step.component').then(
            (m) => m.UploadStepComponent
          ),
      },
      {
        path: 'validate',
        loadComponent: () =>
          import('./wizard/steps/validate-step.component').then(
            (m) => m.ValidateStepComponent
          ),
      },
      {
        path: 'generate',
        loadComponent: () =>
          import('./wizard/steps/generate-step.component').then(
            (m) => m.GenerateStepComponent
          ),
      },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./wizard/steps/dashboard-step.component').then(
            (m) => m.DashboardStepComponent
          ),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
