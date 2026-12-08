import os
from fastapi import FastAPI,HTTPException
from openai import APIError,OpenAI
from pydantic import BaseModel,Field

client = OpenAI(
    base_url = os.getenv("LLAMA_URL")
)