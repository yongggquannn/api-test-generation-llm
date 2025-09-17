import '@angular/compiler';
import { type IBackendApiMetaData, type AbstractSpecificationSymbol } from '@x-venture/xapi-grammar';
import type { Specification } from '@x-venture/project-api';
export interface AnalyzeOptions {
    backend?: IBackendApiMetaData;
    languageId?: string;
}
export interface AnalyzeResult {
    spec: Specification;
    diagnostics: unknown[];
    ast: AbstractSpecificationSymbol<any> | null;
    oas31?: {
        uiModel: any;
    };
    oas31Data?: any;
}
export declare function analyzeSpec(content: string, opts?: AnalyzeOptions): AnalyzeResult;
