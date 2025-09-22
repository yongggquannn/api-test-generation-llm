#!/usr/bin/env node
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const index_js_1 = require("./index.js");
function printUsage() {
    console.log('Usage: xapi-analyze <spec-file> [--format json|pretty]');
}
async function main() {
    var _a;
    const args = process.argv.slice(2);
    if (args.length === 0) {
        printUsage();
        process.exit(1);
    }
    const file = args[0];
    const formatIdx = args.indexOf('--format');
    const format = formatIdx !== -1 ? args[formatIdx + 1] : 'pretty';
    const fullPath = path_1.default.resolve(process.cwd(), file);
    if (!fs_1.default.existsSync(fullPath)) {
        console.error(`File not found: ${fullPath}`);
        process.exit(1);
    }
    const content = fs_1.default.readFileSync(fullPath, 'utf8');
    const result = await (0, index_js_1.analyzeSpec)(content);
    if (format === 'json') {
        console.log(JSON.stringify(result, null, 2));
    }
    else {
        console.log('Spec type:', result.specType);
        console.log('Diagnostics count:', result.diagnostics.length);
        for (const d of result.diagnostics)
            console.log('-', d.message, (_a = d.path) !== null && _a !== void 0 ? _a : '');
        if (result.uiModel) {
            console.log('UI model keys:', Object.keys(result.uiModel));
        }
    }
}
main();
