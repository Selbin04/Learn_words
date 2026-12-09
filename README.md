# Learn Words

Learn Words is a web app for exploring vocabulary in context. Enter a sentence,
select a word, and request an explanation of what it means in that sentence.
Explanations are streamed into the page as they are generated.

## Features

- Split a sentence into selectable words.
- Ask for a selected word's contextual meaning.
- Stream explanations from Workers AI using Server-Sent Events (SSE).
- Serve the frontend and API together from a Cloudflare Worker.

## Tech stack

- **Frontend:** React 19 and Vite
- **Backend:** FastAPI running on Cloudflare Python Workers
- **Deployed AI model:** Meta Llama 4 Scout 17B (16E Instruct), hosted through
  Cloudflare Workers AI (`@cf/meta/llama-4-scout-17b-16e-instruct`)

## Model development workflow

Before deploying to Cloudflare, LM Studio was used during development to build
and test the LLM API with `llama-3.2-3b-instruct`.

The deployed app uses a different model and integration: `backend/main.py`
calls the Cloudflare Workers AI `AI` binding with Meta Llama 4 Scout 17B (16E
Instruct). LM Studio is not a runtime dependency of the deployed Worker, and
the current backend does not call the LM Studio API. When running the Worker
locally with Wrangler, AI requests use the configured remote Workers AI
binding.

## Prerequisites

- Python 3.13 or newer
- Node.js and npm
- [uv](https://docs.astral.sh/uv/)
- A Cloudflare account with access to Workers AI

## Run locally

Install the Python and frontend dependencies, then build the static frontend
assets used by the Worker:

```powershell
uv sync
npm --prefix frontend ci
npm --prefix frontend run build
```

Log in to Cloudflare and start the Worker:

```powershell
uv run pywrangler login
uv run pywrangler dev
```

The app is served at `http://127.0.0.1:8787`. The AI binding is configured as
remote, so local model requests use Workers AI on Cloudflare and may incur
usage charges.

For frontend hot reload, run Vite in a second terminal:

```powershell
npm --prefix frontend run dev
```

Open the URL printed by Vite. Its `/api` requests are proxied to the Worker on
port `8787`.

## API

### `GET /api/home`

Health check:

```json
{"status":"ok"}
```

### `POST /api/explain`

Request body:

```json
{
  "sentence": "She chose to abandon the plan.",
  "word": "abandon"
}
```

Both fields are required. The sentence can contain up to 4,000 characters and
the selected word up to 100 characters.

By default, the endpoint returns a JSON explanation:

```json
{"explanation":"Here, abandon means to give up or leave the plan."}
```

Send `Accept: text/event-stream` to receive the explanation as an SSE stream.
The frontend requests this format and displays text chunks as they arrive.
Stream failures are sent as SSE `error` events.

## Project structure

```text
backend/
  main.py       FastAPI endpoints and Workers AI integration
  worker.py     Cloudflare Python Worker entry point
frontend/
  src/          React application and styles
  public/       Static public assets
  vite.config.js
pyproject.toml  Python project and dependency configuration
wrangler.jsonc  Cloudflare Worker, AI binding, and static asset configuration
```

## Build and lint

Build the frontend:

```powershell
npm --prefix frontend run build
```

Lint the frontend:

```powershell
npm --prefix frontend run lint
```

## Deploy

After building the frontend and authenticating with Wrangler, deploy with:

```powershell
uv run pywrangler deploy
```

## Local API smoke tests

With the Worker running, check its health endpoint:

```powershell
curl.exe http://127.0.0.1:8787/api/home
```

Request a streamed explanation:

```powershell
curl.exe -N -X POST http://127.0.0.1:8787/api/explain `
  -H "Content-Type: application/json" `
  -H "Accept: text/event-stream" `
  -d '{"sentence":"She chose to abandon the plan.","word":"abandon"}'
```

## Configuration and secrets

Workers AI is accessed through the `AI` binding in `wrangler.jsonc`; the
application does not need an AI API token. Wrangler commands still require
Cloudflare authentication. Keep local environment files such as `backend/.env`
out of version control; the Worker does not use that file.
