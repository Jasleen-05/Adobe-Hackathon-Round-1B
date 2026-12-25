import json
from datetime import datetime, timezone
from pathlib import Path

if __package__:
    from .utils import extract_sections_from_pdf, rank_sentences
else:
    # Keep the original Docker/CLI invocation working from Collection1.
    from utils import extract_sections_from_pdf, rank_sentences

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

def load_input_config(input_path="input.json"):
    """Load configuration from input.json."""
    try:
        with open(input_path, "r", encoding="utf-8") as f:
            config = json.load(f)
        persona = config.get("persona", {}).get("role", "General Researcher")
        job = config.get("job_to_be_done", {}).get("task", "Summarize key insights from documents")
        documents = [doc["filename"] for doc in config.get("documents", [])]
        return persona, job, documents
    except FileNotFoundError:
        raise FileNotFoundError(f"{input_path} not found")

def semantic_filter(refined_texts, job_description, threshold=0.25, fallback_top_n=5):
    """Filter sections semantically based on job description alone."""
    if not refined_texts:
        return []

    all_texts = [t['refined_text'] for t in refined_texts] + [job_description]
    vectorizer = TfidfVectorizer(stop_words="english", min_df=1).fit(all_texts)
    matrix = vectorizer.transform(all_texts)
    job_vector = matrix[-1]
    doc_vectors = matrix[:-1]

    similarities = cosine_similarity(doc_vectors, job_vector).ravel()

    enriched = [
        refined_texts[i] | {"_similarity": similarities[i]}
        for i in range(len(similarities))
    ]

    # Keep top N most relevant semantically
    sorted_by_similarity = sorted(enriched, key=lambda x: x["_similarity"], reverse=True)
    top_filtered = [x for x in sorted_by_similarity if x["_similarity"] >= threshold]

    return (top_filtered or sorted_by_similarity[:fallback_top_n])[:fallback_top_n]

def analyze_documents(documents, persona, job):
    """Analyze named PDF paths and return the JSON result."""
    persona = persona.strip()
    job = job.strip()
    if not persona:
        raise ValueError("Persona is required")
    if not job:
        raise ValueError("Task description is required")
    if not documents:
        raise ValueError("Upload at least one PDF")

    all_sections = []
    input_files = []

    for file, path in documents:
        path = Path(path)
        if not path.is_file():
            raise ValueError(f"Missing PDF file: {file}")
        input_files.append(file)
        try:
            sections = extract_sections_from_pdf(str(path))
        except Exception as exc:
            raise ValueError(f"Could not read {file} as a PDF.") from exc
        all_sections.extend([(file, s[0], s[1], s[2]) for s in sections])

    if not all_sections:
        raise ValueError("No valid sections extracted from documents")

    ranked = rank_sentences(
        [(section[1], section[2], section[3]) for section in all_sections],
        job,
        top_n=10,
    )

    raw_refined = []
    for item in ranked:
        filename = all_sections[item["section_index"]][0]
        raw_refined.append({
            "document": filename,
            "refined_text": item["text"],
            "page_number": item["page"],
            "title": item["title"],
            "score": item["score"]
        })

    final_refined = semantic_filter(raw_refined, job)

    extracted_sections = []
    subsection_analysis = []

    for i, item in enumerate(final_refined, 1):
        extracted_sections.append({
            "document": item["document"],
            "page_number": item["page_number"],
            "section_title": item["title"],
            "importance_rank": i
        })
        subsection_analysis.append({
            "document": item["document"],
            "refined_text": item["refined_text"],
            "page_number": item["page_number"]
        })

    result = {
        "metadata": {
            "input_documents": input_files,
            "persona": persona,
            "job_to_be_done": job,
            "processing_timestamp": datetime.now(timezone.utc).isoformat()
        },
        "extracted_sections": extracted_sections,
        "subsection_analysis": subsection_analysis
    }

    return result


def analyze_all_pdfs(input_path="input.json"):
    """Run the original challenge-folder workflow and write analysis.json."""
    persona, job, input_files = load_input_config(input_path)
    collection_dir = Path(__file__).resolve().parents[1]

    input_candidates = [Path("input"), Path("/app/input"), collection_dir / "input"]
    input_dir = next((path for path in input_candidates if path.is_dir()), input_candidates[-1])
    output_candidates = [Path("output"), Path("/app/output"), collection_dir / "output"]
    output_dir = next((path for path in output_candidates if path.is_dir()), output_candidates[-1])

    result = analyze_documents(
        [(filename, input_dir / filename) for filename in input_files],
        persona,
        job,
    )

    output_dir.mkdir(parents=True, exist_ok=True)
    with (output_dir / "analysis.json").open("w", encoding="utf-8") as f:
        json.dump(result, f, indent=2, ensure_ascii=False)

if __name__ == "__main__":
    analyze_all_pdfs()
