#!/bin/bash

echo "=== OpenAPI 3.1 Analyzer Test Examples ==="
echo ""

echo "1. Testing valid OpenAPI 3.1.0 YAML spec:"
echo "----------------------------------------"
node build/cli.js sample-openapi.yaml --format pretty
echo ""

echo "2. Testing valid OpenAPI 3.1.0 JSON spec:"
echo "----------------------------------------"
node build/cli.js sample-openapi.json --format pretty
echo ""

echo "3. Testing invalid OpenAPI spec (missing required fields):"
echo "--------------------------------------------------------"
node build/cli.js invalid-openapi.yaml --format pretty
echo ""

echo "4. Testing JSON output format:"
echo "------------------------------"
echo "Sample output (truncated for readability):"
node build/cli.js sample-openapi.json --format json | head -20
echo "... (output truncated)"
echo ""

echo "5. Testing file not found error:"
echo "--------------------------------"
node build/cli.js non-existent-file.yaml --format pretty
echo ""

echo "=== Test Complete ==="
