# Adobe Hackathon Round 1B — Smart PDF Section Analyzer

This project analyzes a collection of PDFs and ranks the sections that best match a persona and task using TF-IDF. It includes the original Docker based challenge workflow and a React + FastAPI web interface for uploading PDFs, viewing ranked sections, and downloading the result as JSON.

## Web interface

Try the live app: [Round 1B Document Intelligence](https://adobe-hackathon-round-1-b.vercel.app/).

The browser app sends the selected PDFs and the persona/task to the FastAPI service. It returns ranked sections with source filenames, page numbers, and excerpts. Uploaded files are temporary and removed after each request.

### Run locally on Windows

Requirements: Python 3.14 and Node.js 20.19+ or 22.12+.

1. From the repository root, create the Python environment and install API dependencies:

   ```powershell
   py -3.14 -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
   ```

2. Start the API from the repository root:

   ```powershell
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --port 8000
   ```

   The health check is at [http://localhost:8000/api/health](http://localhost:8000/api/health), and the interactive API docs are at [http://localhost:8000/docs](http://localhost:8000/docs).

3. Open a second terminal at the repository root and start the frontend:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

   Open the local URL printed by Vite. It is usually [http://localhost:5173](http://localhost:5173). If that port is already occupied, Vite will print another port, such as 5174.

### Check each included collection in the browser

For each run, enter the matching persona and task below, then choose **only** the PDFs from that collection's `input` folder. Click **Analyze documents**. The page should show ranked sections and excerpts; use **Download JSON** to save the response.

| Folder | Persona | Task | PDFs to select |
| --- | --- | --- | ---: |
| `Collection1` | `Travel Planner` | `Plan a trip of 4 days for a group of 10 college friends.` | 7 |
| `Collection2` | `HR professional` | `Create and manage fillable forms for onboarding and compliance.` | 15 |
| `Collection3` | `Food Contractor` | `Prepare a vegetarian buffet-style dinner menu for a corporate gathering, including gluten-free items.` | 9 |

To choose a collection's files, open its `input` folder in the file picker, select the PDFs in that folder, and confirm. The interface accepts up to 20 PDFs, 20 MB per PDF, and 60 MB total.

Example result for Collection1:

![Round 1B web interface showing ranked PDF sections for the Travel Planner example](docs/images/round1b-results-sample.png)

## Original Docker challenge workflow

Each `CollectionX` folder contains an `input.json`, an `input` folder with its PDFs, and an `output` folder for `analysis.json`. To run a collection with Docker, from the repository root:

```powershell
Set-Location Collection3
docker build -t pdfanalyzer .
docker run --rm -v "${PWD}/input:/app/input" -v "${PWD}/output:/app/output" -v "${PWD}/input.json:/app/input.json" pdfanalyzer
```

Replace `Collection3` with `Collection1` or `Collection2` to run another challenge collection. Each collection's `input.json` contains its own persona, task, and document list.

## Deployment

Deploy the frontend and API as separate services.

For Render, create a Web Service from the repository with the repository root as the Root Directory, `pip install -r backend/requirements.txt` as the Build Command, and this Start Command:

```sh
uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT
```

After deploying the frontend, set `FRONTEND_ORIGINS` to its Vercel origin, without a trailing slash. For Vercel, set the Root Directory to `frontend` and `VITE_API_URL` to the Render service origin. Separate multiple allowed frontend origins with commas. Keep the upload limits in `backend/app/main.py` within the host's request-size limit.

## Project structure

- `Collection1/`, `Collection2/`, `Collection3/`: challenge inputs, configuration, Docker setup, and output folders.
- `backend/`: FastAPI upload and analysis API.
- `frontend/`: React + Vite user interface.
- `docs/images/`: README screenshots.

The web API uses the analyzer in `Collection1/src`. The original per-collection Docker/CLI workflow continues to use the selected collection's own analyzer and configuration.

## Features

- TF-IDF based section ranking for a supplied persona and task.
- PDF section and subsection extraction with PyMuPDF.
- Ranked excerpts with source document and page details.
- JSON download from the web interface.
- Local Docker workflow for each challenge collection.

## Tech stack

Python, FastAPI, React, Vite, PyMuPDF, scikit-learn, and Docker.

## Authors

- Jasleen Kaur Matharoo — jasleenkaur11rps@gmail.com
- Arhasi Soni — arhasisoni@gmail.com

## License

MIT. See [LICENSE](LICENSE).

