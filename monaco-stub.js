// Monaco Editor stub for bundling
// This stub is used to replace monaco-editor-core during the build process
// when monaco editor functionality is not needed in the bundled output

export const editor = {};
export const languages = {};
export const Range = class Range {};
export const Selection = class Selection {};
export const Position = class Position {};
export const MarkerSeverity = {
  Hint: 1,
  Info: 2,
  Warning: 4,
  Error: 8
};

// Default export for compatibility
export default {
  editor,
  languages,
  Range,
  Selection,
  Position,
  MarkerSeverity
};
