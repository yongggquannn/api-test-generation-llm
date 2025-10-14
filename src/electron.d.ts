export interface ElectronAPI {
  validateSpec: (content: string) => Promise<{
    success: boolean;
    specType?: string;
    diagnostics?: Array<{ message: string}>;
    error?: string;
  }>;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
