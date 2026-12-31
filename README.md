# Unmask: Dark Pattern Detector

A Chrome extension that finds tricks on shopping sites, such as fake timers, hidden fees, pre-ticked extras and guilt-trip buttons, and explains each one in plain English.

**Live demo:** add your link here

![Highlights on the test shop](docs/highlights.png)

## What it does

- Scans the open page in one click and outlines each possible trick
- Explains why it was flagged, which words gave it away, and what to do
- **Timer memory:** remembers when a countdown said it would end, and catches it if it restarts
- Runs on your device. Page text is not sent anywhere unless you press "Ask AI"
- Copies a ready-made report you can use in a complaint
- Comes with a made-up test shop, with a trick version and an honest version

## Results

| Test | Result |
| --- | --- |
| Precision | 98.7% |
| Recall | 91.4% |
| Data | 2,340 labelled lines from 1,232 pages |
| False alarms on 60 lines of ordinary shop text | 27 before, 5 after adding everyday text to the training |

Method: 5-fold cross-validation, grouped by page. Phrases that also appear in the test fold are removed from training, so the model can't score by memory. Run `python ml/train.py` to get the same numbers.

**Limits:** the public dataset is balanced and in English, while real pages hold far more ordinary text, so expect more false alarms in daily use. The 60-line check was written by hand and is small. The tool can't know if "2 left" is true, so results say "possible".

## How it works

```
page ─> scanner reads visible text, tick boxes, timers and button styles
     ─> rules     (structure: pre-ticked, late fees, pale "no" buttons, live clocks)
     ─> ML model  (wording: urgency, scarcity, social pressure, hard to cancel)
     ─> highlights + reasons
     ─> optional: LLM second opinion, shared statistics
```

| Part | Built with |
| --- | --- |
| Extension | React, Manifest V3, Vite |
| Model | scikit-learn (TF-IDF + logistic regression), exported to JSON and run in JavaScript |
| API | FastAPI, SQLAlchemy, PostgreSQL |
| Home page | React |
| Optional LLM | Llama 3.3 70B on Cloudflare Workers AI |
| Quality | pytest, node:test, Playwright, GitHub Actions, Docker |

### Design choices

- **A small model instead of an LLM for scanning.** It is free, instant and private, and it can show which words mattered. The LLM is only a second opinion.
- **Rules and ML together.** A pre-ticked box can't be found from words alone, and wording can't be fully covered by rules.
- **Few permissions.** The extension can only read a tab after you click its icon.
- **One model, two languages.** Tests check that the JavaScript and Python versions match the scikit-learn scores.

## Try the extension (no build needed)

1. Open `chrome://extensions` and turn on **Developer mode**
2. Choose **Load unpacked** and select the `extension/dist` folder
3. Open a shopping site and click the Unmask icon

## Run the full project

You need Python 3.11+ and Node 22+.

```bash
npm install
npm run build

cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload
```

- Home page: http://localhost:8000
- Shared results: http://localhost:8000/api/stats
- Test shop: http://localhost:8000/demo/
- API docs: http://localhost:8000/docs

With Docker and PostgreSQL: `docker compose up --build`

## Tests

```bash
npm test                              # detection rules and model
cd backend && python -m pytest        # API
npx playwright install chromium       # once
npm run test:e2e                      # real browser, including the extension
```

If `python` isn't the one with the packages installed, set `PYTHON` to its full path before the last command.

## Deploy on Render

1. Push this folder to GitHub
2. On https://render.com choose **New > Blueprint** and pick the repository
3. Set `DATABASE_URL` to a PostgreSQL link (Neon has a free plan). You can leave it empty to try things out, but shared results are then lost on restart
4. Leave the Cloudflare values empty, or add them to turn on "Ask AI"
5. Open the extension's settings and enter your Render address

## Retrain

```bash
pip install -r ml/requirements.txt
python ml/train.py
npm run build
```

## Patterns covered

7 of the 13 in India's Guidelines for Prevention and Regulation of Dark Patterns, 2023: false urgency, basket sneaking, confirm shaming, drip pricing, subscription trap, forced action and interface interference. This is an automated aid, not legal advice.

## Credits

Training data: [ec-darkpattern](https://github.com/yamanalab/ec-darkpattern) by Yamana Laboratory, Apache License 2.0 (see `ml/data/LICENSE-dataset`). `everyday_train.txt` and `everyday_test.tsv` were written for this project.

The title uses [Archivo](https://github.com/Omnibus-Type/Archivo) by Omnibus-Type, SIL Open Font License 1.1.
