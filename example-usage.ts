import { 
  analyzeSpec, 
  buildComprehensiveUiModel,
  extractInfo,
  extractServers,
  extractPaths,
  extractSchemas,
  extractSecuritySchemes,
  extractTags,
  extractWebhooks,
  getOperationsByTag,
  getOperationsByMethod,
  getSchemaByName,
  getSecuritySchemeByName,
  getPathByOperationId,
  getAllOperationIds,
  getRequiredSchemas,
  getDeprecatedOperations,
  getDetailedPathInfo,
  getPathDetailsByPath,
  getAllPathDetails,
  ComprehensiveUiModel,
  DetailedPathInfo
} from './src/index';
import fs from 'fs';

// Example usage of all OpenAPI 3.1.0 extraction functions
async function demonstrateExtraction() {
  try {
    // Load a sample OpenAPI spec
    const yamlContent = fs.readFileSync('./sample-openapi.yaml', 'utf8');
    
    console.log('=== OpenAPI 3.1.0 Comprehensive Extraction Demo ===\n');
    
    // 1. Main analysis function
    console.log('1. Main Analysis:');
    const result = await analyzeSpec(yamlContent);
    console.log(`Spec Type: ${result.specType}`);
    console.log(`Diagnostics: ${result.diagnostics.length} issues found`);
    if (result.diagnostics.length > 0) {
      result.diagnostics.forEach(diag => console.log(`  - ${diag.message}`));
    }
    console.log();
    
    // 2. Comprehensive UI Model
    console.log('2. Comprehensive UI Model:');
    const uiModel = result.uiModel as ComprehensiveUiModel;
    if (uiModel) {
      console.log(`API: ${uiModel.info.title} v${uiModel.info.version}`);
      console.log(`Description: ${uiModel.info.description}`);
      console.log(`OpenAPI Version: ${uiModel.openapi}`);
      console.log(`Statistics:`);
      console.log(`  - Total Paths: ${uiModel.statistics.totalPaths}`);
      console.log(`  - Total Operations: ${uiModel.statistics.totalOperations}`);
      console.log(`  - Total Schemas: ${uiModel.statistics.totalSchemas}`);
      console.log(`  - Total Security Schemes: ${uiModel.statistics.totalSecuritySchemes}`);
      console.log(`  - Total Tags: ${uiModel.statistics.totalTags}`);
      console.log(`  - Total Webhooks: ${uiModel.statistics.totalWebhooks}`);
    }
    console.log();
    
    // 3. Individual extraction functions
    console.log('3. Individual Extraction Functions:');
    
    // Extract Info
    const info = extractInfo(result.raw);
    console.log('API Info:');
    console.log(`  Title: ${info.title}`);
    console.log(`  Version: ${info.version}`);
    console.log(`  Contact: ${info.contact?.name} (${info.contact?.email})`);
    console.log(`  License: ${info.license?.name}`);
    console.log();
    
    // Extract Servers
    const servers = extractServers(result.raw);
    console.log('Servers:');
    servers.forEach(server => {
      console.log(`  - ${server.url} (${server.description})`);
    });
    console.log();
    
    // Extract Paths
    const paths = extractPaths(result.raw);
    console.log('Paths:');
    paths.forEach(path => {
      console.log(`  ${path.path}:`);
      if (path.get) console.log(`    GET: ${path.get.summary}`);
      if (path.post) console.log(`    POST: ${path.post.summary}`);
      if (path.put) console.log(`    PUT: ${path.put.summary}`);
      if (path.delete) console.log(`    DELETE: ${path.delete.summary}`);
    });
    console.log();
    
    // Extract Schemas
    const schemas = extractSchemas(result.raw);
    console.log('Schemas:');
    schemas.forEach(schema => {
      console.log(`  - ${schema.name}: ${schema.type} (${schema.description})`);
      if (schema.required && schema.required.length > 0) {
        console.log(`    Required: ${schema.required.join(', ')}`);
      }
    });
    console.log();
    
    // Extract Security Schemes
    const securitySchemes = extractSecuritySchemes(result.raw);
    console.log('Security Schemes:');
    securitySchemes.forEach(scheme => {
      console.log(`  - ${scheme.name}: ${scheme.type} (${scheme.description})`);
    });
    console.log();
    
    // Extract Tags
    const tags = extractTags(result.raw);
    console.log('Tags:');
    tags.forEach(tag => {
      console.log(`  - ${tag.name}: ${tag.description}`);
    });
    console.log();
    
    // Extract Webhooks
    const webhooks = extractWebhooks(result.raw);
    console.log('Webhooks:');
    if (Object.keys(webhooks).length > 0) {
      Object.values(webhooks).forEach(webhook => {
        console.log(`  - ${webhook.name}: ${webhook.operation.summary}`);
      });
    } else {
      console.log('  No webhooks found');
    }
    console.log();
    
    // 4. Utility functions
    console.log('4. Utility Functions:');
    
    if (uiModel) {
      // Get operations by tag
      const petOperations = getOperationsByTag(uiModel, 'pets');
      console.log('Operations tagged "pets":');
      petOperations.forEach(op => {
        console.log(`  - ${op.operationId}: ${op.summary}`);
      });
      console.log();
      
      // Get operations by method
      const getOperations = getOperationsByMethod(uiModel, 'get');
      console.log('GET operations:');
      getOperations.forEach(op => {
        console.log(`  - ${op.operationId}: ${op.summary}`);
      });
      console.log();
      
      // Get schema by name
      const petSchema = getSchemaByName(uiModel, 'Pet');
      if (petSchema) {
        console.log('Pet Schema Details:');
        console.log(`  Type: ${petSchema.type}`);
        console.log(`  Required: ${petSchema.required?.join(', ')}`);
        console.log(`  Properties: ${Object.keys(petSchema.properties || {}).join(', ')}`);
      }
      console.log();
      
      // Get security scheme by name
      const apiKeyScheme = getSecuritySchemeByName(uiModel, 'api_key');
      if (apiKeyScheme) {
        console.log('API Key Security Scheme:');
        console.log(`  Type: ${apiKeyScheme.type}`);
        console.log(`  In: ${apiKeyScheme.in}`);
      }
      console.log();
      
      // Get path by operation ID
      const petByIdPath = getPathByOperationId(uiModel, 'getPetById');
      if (petByIdPath) {
        console.log('Path for getPetById:');
        console.log(`  Path: ${petByIdPath.path}`);
        console.log(`  Method: ${petByIdPath.method.toUpperCase()}`);
        console.log(`  Summary: ${petByIdPath.operation.summary}`);
      }
      console.log();
      
      // Get all operation IDs
      const allOperationIds = getAllOperationIds(uiModel);
      console.log('All Operation IDs:');
      allOperationIds.forEach(id => console.log(`  - ${id}`));
      console.log();
      
      // Get required schemas
      const requiredSchemas = getRequiredSchemas(uiModel);
      console.log('Schemas with required fields:');
      requiredSchemas.forEach(schema => {
        console.log(`  - ${schema.name}: ${schema.required?.join(', ')}`);
      });
      console.log();
      
      // Get deprecated operations
      const deprecatedOps = getDeprecatedOperations(uiModel);
      console.log('Deprecated Operations:');
      if (deprecatedOps.length > 0) {
        deprecatedOps.forEach(op => {
          console.log(`  - ${op.operationId}: ${op.summary}`);
        });
      } else {
        console.log('  No deprecated operations found');
      }
    }
    
    // 5. Detailed Path Information
    console.log('5. Detailed Path Information:');
    if (uiModel) {
      const allPathDetails = getAllPathDetails(uiModel);
      
      // Show first few paths as examples
      allPathDetails.slice(0, 2).forEach((pathInfo, index) => {
        console.log(`\nPath ${index + 1}: ${pathInfo.path}`);
        console.log(`  Summary: ${pathInfo.summary || 'N/A'}`);
        console.log(`  Description: ${pathInfo.description || 'N/A'}`);
        
        console.log(`  Operations:`);
        pathInfo.operations.forEach(operation => {
          console.log(`    ${operation.method} - ${operation.operationId || 'N/A'}`);
          console.log(`      Summary: ${operation.summary || 'N/A'}`);
          console.log(`      Parameters: ${operation.parameters.length}`);
          console.log(`      Responses: ${operation.responses.length}`);
          
          // Show parameter details
          if (operation.parameters.length > 0) {
            console.log(`      Parameter Details:`);
            operation.parameters.forEach(param => {
              console.log(`        - ${param.name} (${param.in}): ${param.required ? 'Required' : 'Optional'}`);
              if (param.description) {
                console.log(`          Description: ${param.description}`);
              }
            });
          }
          
          // Show response details
          if (operation.responses.length > 0) {
            console.log(`      Response Details:`);
            operation.responses.forEach(response => {
              console.log(`        - ${response.statusCode}: ${response.description || 'N/A'}`);
              if (response.content) {
                const contentTypes = Object.keys(response.content);
                console.log(`          Content Types: ${contentTypes.join(', ')}`);
              }
            });
          }
        });
      });
      
      console.log(`\n  Total Paths: ${allPathDetails.length}`);
      console.log(`  Total Operations: ${allPathDetails.reduce((sum, path) => sum + path.operations.length, 0)}`);
    }
    
    console.log('\n=== Demo Complete ===');
    
  } catch (error) {
    console.error('Error during extraction:', error);
  }
}

// Run the demonstration
demonstrateExtraction();
