from google import genai
import os
from config import Config 

# 1. Initialize the client using your Config
client = genai.Client(api_key=Config.API_KEY)

print("Checking models that support embedding...")

# 2. List all models and filter for embedding support
for model in client.models.list():
    # In the new SDK, we check 'supported_actions'
    if 'embedContent' in model.supported_actions:
        print(f"Model Name: {model.name}")
