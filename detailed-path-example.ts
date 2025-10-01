import { 
  analyzeSpec, 
  getDetailedPathInfo,
  getPathDetailsByPath,
  getAllPathDetails,
  ComprehensiveUiModel,
  DetailedPathInfo
} from './src/index';
import fs from 'fs';

// Enhanced example showing detailed path information
async function demonstrateDetailedPathExtraction() {
  try {
    // Load a sample OpenAPI spec
    const yamlContent = fs.readFileSync('./sample-openapi.yaml', 'utf8');
    
    console.log('=== Detailed Path Information Extraction Demo ===\n');
    
    // Analyze the spec
    const result = await analyzeSpec(yamlContent);
    const uiModel = result.uiModel as ComprehensiveUiModel;
    
    if (!uiModel) {
      console.error('Failed to build UI model');
      return;
    }
    
    console.log(`API: ${uiModel.info.title} v${uiModel.info.version}\n`);
    
    // Get all detailed path information
    const allPathDetails = getAllPathDetails(uiModel);
    
    console.log('=== ALL PATHS DETAILS ===\n');
    
    allPathDetails.forEach((pathInfo, index) => {
      console.log(`${index + 1}. PATH: ${pathInfo.path}`);
      console.log(`   Summary: ${pathInfo.summary || 'N/A'}`);
      console.log(`   Description: ${pathInfo.description || 'N/A'}`);
      
      if (pathInfo.globalParameters && pathInfo.globalParameters.length > 0) {
        console.log(`   Global Parameters:`);
        pathInfo.globalParameters.forEach(param => {
          console.log(`     - ${param.name} (${param.in}): ${param.description || 'N/A'} ${param.required ? '[REQUIRED]' : '[OPTIONAL]'}`);
        });
      }
      
      console.log(`   Operations:`);
      pathInfo.operations.forEach(operation => {
        console.log(`     ${operation.method} ${operation.operationId || 'N/A'}`);
        console.log(`       Summary: ${operation.summary || 'N/A'}`);
        console.log(`       Description: ${operation.description || 'N/A'}`);
        console.log(`       Tags: ${operation.tags?.join(', ') || 'N/A'}`);
        console.log(`       Deprecated: ${operation.deprecated ? 'Yes' : 'No'}`);
        
        // Parameters
        if (operation.parameters.length > 0) {
          console.log(`       Parameters:`);
          operation.parameters.forEach(param => {
            console.log(`         - ${param.name} (${param.in}): ${param.description || 'N/A'}`);
            console.log(`           Required: ${param.required ? 'Yes' : 'No'}`);
            console.log(`           Deprecated: ${param.deprecated ? 'Yes' : 'No'}`);
            if (param.schema) {
              console.log(`           Schema: ${JSON.stringify(param.schema, null, 2)}`);
            }
            if (param.example) {
              console.log(`           Example: ${JSON.stringify(param.example)}`);
            }
          });
        } else {
          console.log(`       Parameters: None`);
        }
        
        // Request Body
        if (operation.requestBody) {
          console.log(`       Request Body:`);
          console.log(`         Description: ${operation.requestBody.description || 'N/A'}`);
          console.log(`         Required: ${operation.requestBody.required ? 'Yes' : 'No'}`);
          console.log(`         Content Types: ${Object.keys(operation.requestBody.content).join(', ')}`);
          
          // Show content schemas
          Object.entries(operation.requestBody.content).forEach(([contentType, content]) => {
            console.log(`         ${contentType}:`);
            if (content.schema) {
              console.log(`           Schema: ${JSON.stringify(content.schema, null, 2)}`);
            }
            if (content.example) {
              console.log(`           Example: ${JSON.stringify(content.example, null, 2)}`);
            }
          });
        }
        
        // Responses
        if (operation.responses.length > 0) {
          console.log(`       Responses:`);
          operation.responses.forEach(response => {
            console.log(`         ${response.statusCode}: ${response.description || 'N/A'}`);
            
            if (response.content) {
              console.log(`           Content Types: ${Object.keys(response.content).join(', ')}`);
              
              Object.entries(response.content).forEach(([contentType, content]) => {
                console.log(`           ${contentType}:`);
                if (content.schema) {
                  console.log(`             Schema: ${JSON.stringify(content.schema, null, 2)}`);
                }
                if (content.example) {
                  console.log(`             Example: ${JSON.stringify(content.example, null, 2)}`);
                }
              });
            }
            
            if (response.headers) {
              console.log(`           Headers: ${Object.keys(response.headers).join(', ')}`);
            }
          });
        }
        
        // Security
        if (operation.security && operation.security.length > 0) {
          console.log(`       Security:`);
          operation.security.forEach(security => {
            Object.entries(security).forEach(([scheme, scopes]) => {
              console.log(`         ${scheme}: ${scopes.join(', ')}`);
            });
          });
        }
        
        console.log(); // Empty line between operations
      });
      
      console.log('─'.repeat(80));
      console.log(); // Empty line between paths
    });
    
    // Example: Get specific path details
    console.log('\n=== SPECIFIC PATH EXAMPLE ===\n');
    
    const petsPathDetails = getPathDetailsByPath(uiModel, '/pets');
    if (petsPathDetails) {
      console.log(`Path: ${petsPathDetails.path}`);
      console.log(`Summary: ${petsPathDetails.summary || 'N/A'}`);
      console.log(`Description: ${petsPathDetails.description || 'N/A'}`);
      
      console.log('\nOperations in this path:');
      petsPathDetails.operations.forEach(operation => {
        console.log(`\n${operation.method} - ${operation.operationId}`);
        console.log(`Summary: ${operation.summary}`);
        console.log(`Description: ${operation.description}`);
        
        // Show parameters with more detail
        if (operation.parameters.length > 0) {
          console.log('\nParameters:');
          operation.parameters.forEach(param => {
            console.log(`  • ${param.name}`);
            console.log(`    Location: ${param.in}`);
            console.log(`    Required: ${param.required ? 'Yes' : 'No'}`);
            console.log(`    Description: ${param.description || 'N/A'}`);
            if (param.schema) {
              console.log(`    Type: ${param.schema.type || 'N/A'}`);
              if (param.schema.enum) {
                console.log(`    Allowed Values: ${param.schema.enum.join(', ')}`);
              }
              if (param.schema.minimum !== undefined) {
                console.log(`    Minimum: ${param.schema.minimum}`);
              }
              if (param.schema.maximum !== undefined) {
                console.log(`    Maximum: ${param.schema.maximum}`);
              }
            }
            if (param.example) {
              console.log(`    Example: ${JSON.stringify(param.example)}`);
            }
            console.log();
          });
        }
        
        // Show responses with more detail
        if (operation.responses.length > 0) {
          console.log('Responses:');
          operation.responses.forEach(response => {
            console.log(`  • ${response.statusCode}: ${response.description || 'N/A'}`);
            
            if (response.content) {
              Object.entries(response.content).forEach(([contentType, content]) => {
                console.log(`    Content-Type: ${contentType}`);
                if (content.schema) {
                  console.log(`    Schema: ${JSON.stringify(content.schema, null, 4)}`);
                }
                if (content.example) {
                  console.log(`    Example: ${JSON.stringify(content.example, null, 2)}`);
                }
              });
            }
            console.log();
          });
        }
      });
    }
    
    console.log('\n=== Demo Complete ===');
    
  } catch (error) {
    console.error('Error during detailed path extraction:', error);
  }
}

// Run the demonstration
demonstrateDetailedPathExtraction();
