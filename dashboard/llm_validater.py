from fastapi import FastAPI
from openai import AzureOpenAI
import os
import json

app = FastAPI()

# Initialize Azure OpenAI client
client = AzureOpenAI(
    api_key=os.getenv("AZURE_API_KEY"),
    api_version=os.getenv("AZURE_API_VERSION"),
    azure_endpoint=os.getenv("AZURE_ENDPOINT")
)

@app.get("/evaluate-llm-models")
async def evaluate_models():
    prompt = """
    You are an expert QA evaluator.
    Compare the following API test generation models: GPT 4, GPT 5, Grok, and o3-mini based on the provided json file for each model.
    Evaluate each model across the following metrics (1-5 scale):

    '''
    1. Coverage Depth & Scenario Diversity
    2. Schema Validation & Assertion Robustness
    3. Error Handling & Negative Testing
    4. Performance & Response Metrics
    5. Security Edge Cases
    6. Modularity & Maintainability
    7. Readability & Clarity
    8. Execution Speed / Efficiency
    9. Framework Compatibility
    10. Ease of Extension / Automation Integration
    '''
    
    '''
    Return your response in strict JSON format:
    {
      "GPT 4": [scores],
      "Grok": [scores],
      "GPT 5": [scores],
      "o3-mini": [scores]
    }

    '''
    If the model output for a specific model is missing or unreadable, return scores as NA for that model.

    '''
        Model outputs of various test cases:
        {{GPT_4.1}}
        {{GPT_5}}
        {{Grok}}
        {{o3-mini}}

    '''


    """

    response = client.chat.completions.create(
    model=os.getenv("AZURE_DEPLOYMENT"),  # same as process.env.AZURE_DEPLOYMENT
    messages=[
        {"role": "system", "content": "You are a helpful QA assistant."},
        {"role": "user", "content": prompt}
    ],
    temperature=0.2
    )

    try:
        result = json.loads(response.choices[0].message.content)
        return result
    except json.JSONDecodeError:
        return {"error": "Failed to parse LLM output", "raw_output": response.choices[0].message.content}
