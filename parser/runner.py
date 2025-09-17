import os
from openai import AzureOpenAI


client = AzureOpenAI(
    api_key=os.getenv("AZURE_OPENAI_KEY"),
    api_version=os.getenv("AZURE_OPENAI_API_VERSION"),
    azure_endpoint=os.getenv("AZURE_OPENAI_ENDPOINT")
)

def generate_test_cases(openapi_spec: str) -> str:
    prompt = f"""
    You are an API QA engineer.
    Using the OpenAPI specification below, generate Gherkin test cases
    covering functional, negative, boundary, security, performance,
    workflow, and schema-compliance scenarios.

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

if __name__ == "__main__":
    with open("tests.yaml") as f:
        spec_text = f.read()

    gherkin_tests = generate_test_cases(spec_text)
    print("Generated Test Cases:\n")
    print(gherkin_tests)


