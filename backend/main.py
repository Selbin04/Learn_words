import json
import logging
from collections.abc import AsyncIterator
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, Field

logger = logging.getLogger(__name__)
MODEL_ID = "@cf/meta/llama-4-scout-17b-16e-instruct"

app = FastAPI(title="Learn Word")


class WordRequest(BaseModel):
    sentence: str = Field(min_length=1, max_length=4000)
    word: str = Field(min_length=1, max_length=100)


async def stream_ai_response(readable_stream: Any) -> AsyncIterator[bytes]:
    reader = readable_stream.getReader()
    try:
        while True:
            chunk = await reader.read()
            if chunk.done:
                break
            yield chunk.value.to_bytes()
    except Exception as exc:
        logger.exception("Workers AI stream failed")
        error_event = json.dumps(
            {"detail": f"Model server stream failed: {exc}"},
            ensure_ascii=False,
        )
        yield f"event: error\ndata: {error_event}\n\n".encode("utf-8")


@app.get("/api/home")
def home_check():
    return {"status": "ok"}


@app.post("/api/explain")
async def explain_word(payload: WordRequest, request: Request):
    env = request.scope.get("env")
    if env is None:
        raise HTTPException(
            status_code=503,
            detail="Workers AI is only available in the Cloudflare Worker runtime.",
        )

    prompt = f"""
Sentence: {payload.sentence}
Selected word: {payload.word}

Explain the meaning of the selected word based on the given sentence and the context of the sentence.
"""
    stream_requested = "text/event-stream" in request.headers.get("accept", "").lower()
    options = {
        "messages": [{"role": "user", "content": prompt}],
    }
    if stream_requested:
        options["stream"] = True

    try:
        from js import Object
        from pyodide.ffi import to_js

        ai_result = await env.AI.run(
            MODEL_ID,
            to_js(options, dict_converter=Object.fromEntries),
        )
    except Exception as exc:
        logger.exception("Workers AI request failed")
        raise HTTPException(
            status_code=502,
            detail=f"Model server request failed: {exc}",
        ) from exc

    if stream_requested:
        return StreamingResponse(
            stream_ai_response(ai_result),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache"},
        )

    explanation = ai_result.response
    if not isinstance(explanation, str) or not explanation:
        raise HTTPException(
            status_code=502,
            detail="The model server returned no explanation.",
        )
    return {"explanation": explanation}


@app.get("/{path:path}")
async def serve_frontend(path: str, request: Request):
    env = request.scope.get("env")
    if env is None:
        raise HTTPException(status_code=404, detail="Not found.")

    asset_path = path or "index.html"
    try:
        asset_response = await env.ASSETS.fetch(
            f"https://assets.local/{asset_path}"
        )
        asset_content = await asset_response.bytes()
    except Exception as exc:
        logger.exception("Static asset request failed")
        raise HTTPException(
            status_code=502,
            detail=f"Could not serve the requested static asset: {exc}",
        ) from exc

    return Response(
        content=asset_content,
        status_code=asset_response.status,
        headers=asset_response.headers,
    )
