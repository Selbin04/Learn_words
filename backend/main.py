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

class WordRequest(BaseModel):
    sentence: str = Field(min_length=1, max_length=4000)
    word: str = Field(min_length=1, max_length=100)

@app.get("/api/home")
def home_check():
    return {"status": "ok"}

@app.post("/api/explain")
def explain_word(request: WordRequest):
    try:
        models = client.models.list()
        if not models.data:
            raise HTTPException(
                status_code=503,
                detail="No model is loaded in the local model server.",
            )
        response = client.chat.completions.create(
            model=models.data[0].id,
            messages=[
                {
                    "role": "user",
                    "content": f"""
Sentence: {request.sentence}
Selected word: {request.word}

Explain the meaning of the selected word based on the given sentence.
""",
                }
            ],
        )
        if not response.choices or not response.choices[0].message.content:
            raise HTTPException(
                status_code=502,
                detail="The model server returned no explanation.",
            )
        return {"explanation": response.choices[0].message.content}
    except APIError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Model server request failed: {exc}",
        ) from exc