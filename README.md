# Tokenz

Tokenz shortens prompts before they are sent to an AI model, so the same request uses fewer tokens. It offers three methods and shows the results side by side, with token counts and the exact changes made to the text.

**Live site:** [creyvc.github.io/tokenz](https://creyvc.github.io/tokenz/)

Tokenz was developed in 2026 as a group academic project.

## Contents

- [The three methods](#the-three-methods)
- [How it works](#how-it-works)
- [Repository structure](#repository-structure)
- [Getting started](#getting-started)
- [Testing](#testing)
- [Deployment](#deployment)
- [Privacy](#privacy)
- [Limitations](#limitations)
- [Documentation](#documentation)
- [Team](#team)
- [License](#license)

## The three methods

| Method | What it does | Best suited to | Outside AI service |
| --- | --- | --- | --- |
| **NLP** | Tidies the wording: removes polite openings and repeated sentences. Four strengths, from Conservative to Maximum. | Any prompt | None |
| **TF-IDF** | Keeps the sentences most relevant to the main task, within a token budget, and removes the rest. | Longer prompts with background text | None |
| **AI rewrite** | Asks AI models to rewrite the whole prompt: Qwen and GPT-OSS 120B on Groq, and Gemini Flash on Google. | The shortest version | Groq and Google |

Each result is checked before it is offered. If a shorter version loses protected content, such as a number, or saves no tokens, the original prompt is kept. "No change" is a valid result.

## How it works

```mermaid
flowchart LR
    A[Website<br/>frontend/] -->|prompt| B[Engine<br/>backend/web_api.py]
    B --> C[NLP]
    B --> D[TF-IDF]
    B --> E[AI rewrite<br/>backend/optimizer/]
    E --> F[Groq<br/>Qwen, GPT-OSS]
    E --> G[Google<br/>Gemini]
```

- **Website:** plain HTML, CSS and JavaScript, with no framework and no build step.
- **Engine:** a Python web API that runs the three methods and counts tokens with `tiktoken` (`o200k_base` by default).
- **AI rewrite:** runs in its own process and is the only part that contacts an outside AI service.

## Repository structure

```text
tokenz/
├── frontend/             The website, published as is
│   ├── *.html            One file per page
│   ├── css/styles.css    All styles
│   ├── js/               One script per feature; api.js connects to the engine
│   └── assets/           Images, audio and video
├── backend/              The engine (Python)
│   ├── web_api.py        Web API used by the website
│   ├── compressors/      NLP, TF-IDF and an optional Qwen method
│   ├── optimizer/        AI rewrite, with its own dashboard and tests
│   ├── tests/            Engine tests
│   └── docs/             Report, architecture and evaluation
├── film/                 Source of the promotional films
├── tools/                Script that generates the About page's audio
├── render.yaml           Deployment of the public engine on Render
└── .github/workflows/    Deployment of the website to GitHub Pages
```

## Getting started

### Requirements

- Python 3.13
- An internet connection for the first setup
- A Groq and a Google Gemini API key, only if you want to use the AI rewrite

### macOS and Linux

```sh
cd backend
python3.13 -m venv .venv
.venv/bin/python -m pip install -r requirements-lock.txt
./start-web.sh
```

### Windows

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-lock.txt
powershell -ExecutionPolicy Bypass -File .\Start-TokenzWeb.ps1
```

Then open <http://127.0.0.1:8000/>. The same command serves both the website and the engine. NLP and TF-IDF work straight away.

### Enabling the AI rewrite

1. Copy `backend/optimizer/.env.example` to `backend/optimizer/.env`.
2. Add `GROQ_API_KEY` and `GEMINI_API_KEY`.
3. Check that both accounts are on free plans with billing disabled, then set `TOKENZ_GROQ_FREE_TIER_CONFIRMED` and `TOKENZ_GEMINI_FREE_TIER_CONFIRMED` to `true`.
4. Restart the engine.

The `.env` file is ignored by Git. Never commit API keys or place them in `frontend/`.

## Testing

From `backend/`, on macOS or Linux:

```sh
.venv/bin/python -m pytest -q                        # Engine
cd optimizer && ../.venv/bin/python -m pytest -q     # AI rewrite
```

The tests use simulated responses, so they need no API keys and send nothing to an AI service.

## Deployment

| Part | Host | Deployed when |
| --- | --- | --- |
| Website (`frontend/`) | GitHub Pages | Every push to `main` |
| Engine (`backend/`) | Render, using `render.yaml` and `backend/Dockerfile` | A push to `main` that changes `backend/` |

The public engine accepts requests only from the published website and limits how often each visitor can use it. It runs on Render's free plan, which sleeps after 15 minutes without visitors, so the first request can take up to a minute. The [engine documentation](backend/README.md#in-public-render) covers setup, limits and monitoring.

## Privacy

- The engine does not log or store prompts.
- NLP and TF-IDF run on the engine itself. When you run Tokenz locally, those prompts stay on your computer.
- The AI rewrite sends the prompt to Groq and Google.
- Recent runs are kept in the browser for the current tab only and can be cleared from History on the Compare page.
- The website sets one cookie, which remembers the visitor's cookie choice. It does no tracking.

## Limitations

- The automatic checks protect items such as numbers and negations. They cannot prove that a shorter prompt keeps its full meaning, so review each result before using it.
- Token counts cover the prompt text only. An AI provider's own count, and its billing, may differ.
- Short or already concise prompts often cannot be reduced.

## Documentation

| Document | Contents |
| --- | --- |
| [backend/README.md](backend/README.md) | Engine setup, API, public deployment and limits |
| [backend/optimizer/README.md](backend/optimizer/README.md) | AI rewrite and its dashboard |
| [backend/docs/REPORT.md](backend/docs/REPORT.md) | Project report |
| [backend/docs/ARCHITECTURE.md](backend/docs/ARCHITECTURE.md) | Engine architecture |
| [backend/docs/evaluation/summary.md](backend/docs/evaluation/summary.md) | Results of the local experiment |
| [film/README.md](film/README.md) | How the promotional films are made |

## Team

- Vuthy Cheam
- Timila Maharjan
- Vila Manivong

## License

Released under the [MIT License](LICENSE).
