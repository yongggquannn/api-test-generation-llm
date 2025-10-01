import os
from pathlib import Path
from dotenv import load_dotenv
from openai import AzureOpenAI

# Load environment variables
load_dotenv()

# Initialize Azure OpenAI client
client = AzureOpenAI(
    api_key=os.getenv("AZURE_OPENAI_KEY"),
    api_version=os.getenv("AZURE_OPENAI_API_VERSION"),
    azure_endpoint=os.getenv("AZURE_OPENAI_ENDPOINT")
)

def generate_jest_tests(openapi_spec: str) -> str:
    """
    Sends the OpenAPI spec to Azure OpenAI and asks it to
    generate a complete Jest test file.
    """
    prompt = f"""
You are an expert API QA engineer and JavaScript developer.

Using the OpenAPI specification below, generate a **single Jest test file** (`api.test.js`)
that thoroughly tests every endpoint and method. The Jest tests should:

1. Use `supertest` (or `fetch` if easier) to call the API endpoints.
2. Cover these categories for each endpoint:
   - Happy Path / Functional
   - Negative & Validation
   - Boundary & Edge Cases
   - Security & Authentication (missing or invalid credentials)
   - Integration/Workflow where appropriate
3. Include clear `describe` and `test` blocks.
4. Use placeholders for secrets or base URL such as `process.env.BASE_URL`
   and `process.env.API_KEY` (do **not** include any real keys).
5. Do not add quotations to the content that you generate

OpenAPI specification:
{openapi_spec}
    """

    response = client.chat.completions.create(
        model=os.getenv("AZURE_OPENAI_DEPLOYMENT"),
        messages=[
            {"role": "system", "content": "You are a helpful QA assistant."},
            {"role": "user", "content": prompt}
        ],
        temperature=0.3
    )

    return response.choices[0].message.content


def main():
    spec_path = Path("tests.yaml")             # Input OpenAPI spec
    output_path = Path("api.test.js")            # Output Jest test file

    with open(spec_path, "r", encoding="utf-8") as f:
        spec_text = f.read()

    print("Generating Jest test file...")
    jest_tests = generate_jest_tests(spec_text)

    output_path.write_text(jest_tests, encoding="utf-8")
    print(f"\n Jest tests saved to {output_path.resolve()}")


if __name__ == "__main__":
    main()
