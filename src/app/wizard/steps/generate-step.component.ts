import { Component, effect } from '@angular/core';
import { Router } from '@angular/router';
import { WizardStateService } from '../wizard-state.service';
import { CommonModule } from '@angular/common';

@Component({
  standalone: true,
  selector: 'app-generate-step',
  imports: [CommonModule],
  template: `
    <h2>Generate Tests</h2>
    <p>Generating from uploaded configuration…</p>
  `,
})
export class GenerateStepComponent {
  constructor(private state: WizardStateService, private router: Router) {
    effect(() => {
      const cfg = this.state.uploaded();
      if (!cfg?.asJson) {
        this.router.navigate([''], { queryParams: { step: 'upload' } });
        return;
      }
      const cases = Array.isArray(cfg.asJson)
        ? cfg.asJson.map((v: any, i: number) => ({
            id: i + 1,
            name: `Case ${i + 1}`,
            value: v,
          }))
        : Object.keys(cfg.asJson)
            .slice(0, 5)
            .map((k: string, i: number) => ({
              id: i + 1,
              name: k,
              value: (cfg.asJson as any)[k],
            }));
      this.state.generatedCases.set(cases);
      setTimeout(() => this.router.navigate([''], { queryParams: { step: 'dashboard' } }), 400);
    });
  }
}
