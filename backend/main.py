import os
from fastapi import FastAPI,HTTPException
from openai import APIError,OpenAI
from pydantic import BaseModel,Field
from dotenv import load_dotenv

load_dotenv()

client = OpenAI(
    base_url = os.getenv("LLAMA_URL"),
    api_key=os.getenv("LLAMA_API_KEY")
)

app = FastAPI(title="Learn Word")
