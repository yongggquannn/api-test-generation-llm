import '@angular/compiler'; // Required for JIT compilation of Angular dependencies
import { LanguageServiceBuilder } from '@x-venture/language-server';
import { SourceType, type IBackendApiMetaData, type AbstractSpecificationSymbol } from '@x-venture/xapi-grammar';
import type { Specification } from '@x-venture/project-api';
import {mapFromOas31Ast} from '@x-venture/xapi-editor-core';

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

export function analyzeSpec(content: string, opts: AnalyzeOptions = {}): AnalyzeResult {
  const sourceType = isJsonContent(content) ? SourceType.JSON : SourceType.YAML;

  const builder = LanguageServiceBuilder.getBuilder();
  builder
    .setBasicEditor({
      languageId: opts.languageId ?? 'xapi-lang',
      backendApiMetadata: opts.backend ?? { remoteReferences: { enabled: false, authToken: '', baseUrl: '' } },
      sourceType,
    })
    .setDefaultSource(content);

  const ls = builder.build();
  const ws = ls.getWorkspaceManager();
  const project = ws.getProject();

  //from here we a getting the ast for given specification
  const ast = project.getAST() as AbstractSpecificationSymbol<any>;

  //this will store the diagnostics for given specification
  const diagnostics = project.getDiagnostics() as unknown[];
  const spec = project.getSpecMetaData();

  //this will map the specification data and return the uiModel for given specification
  const oas31Data = mapFromOas31Ast(ast);

  const result: AnalyzeResult = { spec, diagnostics, ast, oas31Data };
  return result;
}

function isJsonContent(content: string): boolean {
  const trimmed = content.trim();
  if (!trimmed) return true;
  const first = trimmed[0];
  return first === '{' || first === '[';
}


