from openapi_parser.parser import parse

# Replace with your OpenAPI YAML or JSON file
spec_file = 'petstore.yaml'
spec = parse(spec_file)

# --- Info ---
print("=== API Info ===")
print("Title:", getattr(spec.info, 'title', 'N/A'))
print("Version:", getattr(spec.info, 'version', 'N/A'))
print("Description:", getattr(spec.info, 'description', 'N/A'))
print()

# --- Servers ---
print("=== Servers ===")
if hasattr(spec, 'servers') and spec.servers:
    for server in spec.servers:
        print("URL:", getattr(server, 'url', 'N/A'))
        print("Description:", getattr(server, 'description', 'N/A'))
else:
    print("No servers defined.\n")

# --- Tags ---
print("=== Tags ===")
if hasattr(spec, 'tags') and spec.tags:
    for tag in spec.tags:
        print("Tag name:", getattr(tag, 'name', 'N/A'))
        print("Description:", getattr(tag, 'description', 'N/A'))
else:
    print("No tags defined.\n")

# --- Paths and Operations ---
print("=== Paths & Operations ===")
if hasattr(spec, 'paths') and spec.paths:
    for path_item in spec.paths:
        print("Path:", getattr(path_item, 'url', 'N/A'))
        if hasattr(path_item, 'operations') and path_item.operations:
            for operation in path_item.operations:
                summary = getattr(operation, 'summary', 'N/A')
                method = getattr(operation.method, 'name', str(operation.method))
                print(f"  {method}: {summary}")
        else:
            print("  No operations defined.")
else:
    print("No paths defined.\n")

# --- Components ---
print("=== Components ===")
if hasattr(spec, 'components') and spec.components:
    # Schemas
    schemas = getattr(spec.components, 'schemas', None)
    print("-- Schemas --")
    if schemas:
        for name in schemas:
            print("Schema name:", name)
    else:
        print("No schemas defined.")
    print()

    # Responses
    responses = getattr(spec.components, 'responses', None)
    print("-- Responses --")
    if responses:
        for name in responses:
            print("Response name:", name)
    else:
        print("No responses defined.")
    print()

    # Parameters
    parameters = getattr(spec.components, 'parameters', None)
    print("-- Parameters --")
    if parameters:
        for name in parameters:
            print("Parameter name:", name)
    else:
        print("No parameters defined.")
    print()

    # Security Schemes
    security = getattr(spec.components, 'security_schemes', None)
    print("-- Security Schemes --")
    if security:
        for name in security:
            print("Security Scheme name:", name)
    else:
        print("No security schemes defined.")
    print()
else:
    print("No components defined.\n")
