# The only file that imports google-generativeai. 
# It handles configuring the API key, picking the model, sending the message, and returning the text. 
# If you ever swap Gemini for GPT-4 or Claude, you only change this one file nothing else breaks.

from google import genai
from google.genai import types
from django.conf import settings
import httpx

class GeminiLLM:

    def __init__(self):
        api_key = settings.GEMINI_API_KEY


        self.client = genai.Client(api_key=api_key)
        self.async_client = self.client.aio
        self.model= getattr(settings, 'GEMINI_MODEL', 'gemini-3-flash-preview')

    def generate(self, message, max_tokens=None):
        """
        send a message and get a response from gemini
        max_tokens: hard cap on the reply's length (and so its cost); None keeps the model default
        """
        try:
           response = self.client.models.generate_content(
            model=self.model,
            contents=message,
            config=types.GenerateContentConfig(max_output_tokens=max_tokens) if max_tokens else None,
           )

           return response.text
        except httpx.HTTPStatusError as e:
            # Log specific API errors (e.g., 429 Too Many Requests, 401 Unauthorized)
            print(f"API Error: {e.response.status_code} - {e.response.text}")
            raise
        except Exception as e:
            print(f"General Error: {str(e)}")
            raise

    async def close(self):
        await self.async_client.aclose()


       