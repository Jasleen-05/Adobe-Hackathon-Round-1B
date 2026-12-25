import { useMemo, useState } from "react";

const MAX_FILES = 20;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

export default function App() {
  const [persona, setPersona] = useState("Travel Planner");
  const [task, setTask] = useState(
    "Plan a four-day trip for a group of 10 college friends.",
  );
  const [files, setFiles] = useState([]);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const sections = useMemo(() => {
    if (!result) return [];
    return (result.extracted_sections || []).map((section, index) => {
      const detail = (result.subsection_analysis || [])[index];
      return { ...section, refinedText: detail?.refined_text || "" };
    });
  }, [result]);

  function addFiles(fileList) {
    const picked = Array.from(fileList || []);
    if (!picked.length) return;

    const invalid = picked.find(
      (file) =>
        !file.name.toLowerCase().endsWith(".pdf") ||
        file.type === "application/x-msdownload",
    );
    if (invalid) {
      setError(invalid.name + " is not a PDF file.");
      return;
    }

    const oversized = picked.find((file) => file.size > MAX_FILE_BYTES);
    if (oversized) {
      setError(oversized.name + " is larger than the 20 MB limit.");
      return;
    }

    const nextFiles = [...files];
    for (const file of picked) {
      const duplicate = nextFiles.some(
        (existing) =>
          existing.name === file.name &&
          existing.size === file.size &&
          existing.lastModified === file.lastModified,
      );
      if (!duplicate) nextFiles.push(file);
    }

    if (nextFiles.length > MAX_FILES) {
      setError("Choose up to " + MAX_FILES + " PDFs.");
      return;
    }

    setFiles(nextFiles);
    setError("");
    setResult(null);
  }

  function removeFile(indexToRemove) {
    setFiles((current) =>
      current.filter((_, index) => index !== indexToRemove),
    );
    setResult(null);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setResult(null);

    if (!persona.trim() || !task.trim()) {
      setError("Add a persona and a task before analyzing.");
      return;
    }
    if (!files.length) {
      setError("Choose at least one PDF to analyze.");
      return;
    }

    const body = new FormData();
    body.append("persona", persona.trim());
    body.append("task", task.trim());
    files.forEach((file) => body.append("files", file));

    setLoading(true);
    try {
      const response = await fetch(API_BASE + "/api/analyze", {
        method: "POST",
        body,
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof payload.detail === "string"
            ? payload.detail
            : "The analysis could not be completed.",
        );
      }
      setResult(payload);
    } catch (requestError) {
      setError(
        requestError.message ||
          "Could not reach the analyzer. Check that the API is running.",
      );
    } finally {
      setLoading(false);
    }
  }

  function downloadJson() {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], {
      type: "application/json",
    });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = "analysis.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  return (
    <main className="page-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Round 1B home">
          <span className="brand-mark">R1</span>
          <span>Round 1B</span>
        </a>
        <span className="topbar-note">
          <span className="status-dot" />
          Document intelligence demo
        </span>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">PERSONA-DRIVEN PDF ANALYSIS</div>
          <h1>Find the pages that matter.</h1>
          <p>
            Tell the analyzer who is looking and what they need to do. It will
            rank relevant sections across your PDFs.
          </p>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="doc-stack">
            <div className="doc-page">
              <span className="doc-line doc-line-short" />
              <span className="doc-line" />
              <span className="doc-line" />
              <span className="doc-highlight" />
              <span className="doc-line doc-line-mid" />
              <span className="doc-line" />
            </div>
            <div className="doc-badge">PDF</div>
          </div>
        </div>
      </section>

      <section className="workspace">
        <form className="panel setup-panel" onSubmit={handleSubmit}>
          <div className="panel-heading">
            <div>
              <div className="step-label">STEP 01</div>
              <h2>Set the context</h2>
            </div>
            <span className="heading-icon" aria-hidden="true">✦</span>
          </div>

          <label className="field-label" htmlFor="persona">
            Persona
          </label>
          <input
            id="persona"
            className="text-input"
            value={persona}
            maxLength={200}
            onChange={(event) => setPersona(event.target.value)}
            placeholder="For example, Travel Planner"
          />
          <p className="field-hint">
            Describe the person who will use the information.
          </p>

          <label className="field-label task-label" htmlFor="task">
            What needs to get done?
          </label>
          <textarea
            id="task"
            className="text-input task-input"
            value={task}
            maxLength={5000}
            onChange={(event) => setTask(event.target.value)}
            placeholder="Describe the outcome you need from these documents."
            rows={4}
          />
          <p className="field-hint">
            A specific task helps the ranking focus on useful sections.
          </p>

          <div className="section-divider" />

          <div className="upload-heading">
            <div>
              <div className="step-label">STEP 02</div>
              <h2>Add your PDFs</h2>
            </div>
            <span className="file-count">
              {files.length} / {MAX_FILES}
            </span>
          </div>
          <label className="upload-zone" htmlFor="pdf-files">
            <span className="upload-icon" aria-hidden="true">↑</span>
            <span className="upload-title">Choose PDF files</span>
            <span className="upload-description">
              Up to 20 PDFs · 20 MB each · 60 MB total
            </span>
            <input
              id="pdf-files"
              className="file-input"
              type="file"
              accept=".pdf,application/pdf"
              multiple
              onChange={(event) => {
                addFiles(event.target.files);
                event.target.value = "";
              }}
            />
          </label>

          {files.length > 0 && (
            <ul className="file-list" aria-label="Selected PDFs">
              {files.map((file, index) => (
                <li className="file-item" key={file.name + "-" + index}>
                  <span className="file-type">PDF</span>
                  <span className="file-info">
                    <span className="file-name">{file.name}</span>
                    <span className="file-size">{formatBytes(file.size)}</span>
                  </span>
                  <button
                    className="remove-button"
                    type="button"
                    onClick={() => removeFile(index)}
                    aria-label={"Remove " + file.name}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}

          {error && (
            <div className="error-message" role="alert">
              <span aria-hidden="true">!</span>
              {error}
            </div>
          )}

          <button className="submit-button" type="submit" disabled={loading}>
            {loading ? (
              <>
                <span className="spinner" />
                Analyzing documents...
              </>
            ) : (
              <>
                Analyze documents
                <span aria-hidden="true">→</span>
              </>
            )}
          </button>
          <p className="privacy-note">
            Uploaded PDFs are processed for this request and then removed.
          </p>
        </form>

        <section className="panel results-panel" aria-live="polite">
          <div className="panel-heading results-heading">
            <div>
              <div className="step-label">YOUR ANALYSIS</div>
              <h2>{result ? "Relevant sections" : "Results appear here"}</h2>
            </div>
            {result && (
              <button
                className="download-button"
                type="button"
                onClick={downloadJson}
              >
                <span aria-hidden="true">↓</span>
                Download JSON
              </button>
            )}
          </div>

          {!result && !loading && (
            <div className="empty-state">
              <div className="empty-illustration" aria-hidden="true">
                <div className="empty-sheet sheet-back" />
                <div className="empty-sheet sheet-front">
                  <span />
                  <span />
                  <span />
                </div>
                <div className="empty-search">⌕</div>
              </div>
              <h3>Ready when you are</h3>
              <p>
                Add a persona, describe the task, and choose PDFs to see ranked
                sections and excerpts.
              </p>
              <div className="empty-tip">
                <span aria-hidden="true">↳</span>
                Try: “Travel Planner” + “Plan a four-day group trip”
              </div>
            </div>
          )}

          {loading && (
            <div className="loading-state">
              <span className="large-spinner" />
              <h3>Reading your documents</h3>
              <p>Extracting sections and ranking them for your task.</p>
            </div>
          )}

          {result && (
            <>
              <div className="result-summary">
                <div>
                  <strong>{sections.length}</strong>
                  <span>ranked sections</span>
                </div>
                <div>
                  <strong>{result.metadata?.input_documents?.length || 0}</strong>
                  <span>PDFs analyzed</span>
                </div>
                <div className="result-task">
                  <span>FOR</span>
                  <strong>{result.metadata?.persona}</strong>
                </div>
              </div>

              <div className="section-results">
                {sections.map((section) => (
                  <article
                    className="result-card"
                    key={
                      section.importance_rank +
                      "-" +
                      section.document +
                      "-" +
                      section.page_number
                    }
                  >
                    <div className="result-rank">
                      {String(section.importance_rank).padStart(2, "0")}
                    </div>
                    <div className="result-content">
                      <div className="result-meta">
                        <span className="result-document">
                          <span className="mini-pdf">PDF</span>
                          {section.document}
                        </span>
                        <span className="page-number">
                          Page {section.page_number}
                        </span>
                      </div>
                      <h3>{section.section_title}</h3>
                      {section.refinedText && (
                        <p className="result-excerpt">{section.refinedText}</p>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      </section>

      <footer className="footer">
        <span>Adobe Hackathon · Round 1B</span>
        <span>Sections ranked for your persona and task</span>
      </footer>
    </main>
  );
}
