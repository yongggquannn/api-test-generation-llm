import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./wizard/wizard.component').then((m) => m.WizardComponent),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./wizard/step-host.component').then(
            (m) => m.StepHostComponent
          ),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
