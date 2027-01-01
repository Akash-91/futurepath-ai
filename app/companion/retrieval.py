from dataclasses import dataclass
from pathlib import Path
import re


KNOWLEDGE_DIR = Path(__file__).with_name("knowledge")
ALLOWED_FILES = (
    "futurepath-overview.md",
    "architecture-and-workflows.md",
    "implementation-map.md",
)


@dataclass(frozen=True)
class KnowledgeChunk:
    text: str
    source_path: str
    title: str
    score: int


def _tokens(value: str) -> set[str]:
    return {token for token in re.findall(r"[a-z0-9][a-z0-9+#._-]{1,}", value.lower())}


def retrieve_knowledge(question: str, limit: int = 4) -> list[KnowledgeChunk]:
    """Retrieve bounded excerpts only from the reviewed, bundled project corpus."""
    query = _tokens(question)
    if not query:
        return []
    matches: list[KnowledgeChunk] = []
    for filename in ALLOWED_FILES:
        path = KNOWLEDGE_DIR / filename
        if not path.is_file():
            continue
        raw = path.read_text(encoding="utf-8")
        sections = re.split(r"(?=^#{1,3} )", raw, flags=re.MULTILINE)
        for section in sections:
            text = section.strip()
            if not text:
                continue
            heading = text.splitlines()[0].lstrip("# ").strip()[:160]
            words = _tokens(text)
            overlap = query & words
            if not overlap:
                continue
            score = len(overlap) * 3
            # A matching section heading is a strong relevance signal. Without
            # this boost, broad infrastructure terms (e.g. PostgreSQL/Redis)
            # can push the explicitly requested backend/architecture section
            # below the retrieval cutoff.
            heading_tokens = _tokens(heading)
            score += sum(8 for term in query if term in heading_tokens)
            if score:
                matches.append(KnowledgeChunk(text=text[:4200], source_path=f"app/companion/knowledge/{filename}", title=heading, score=score))
    matches.sort(key=lambda item: item.score, reverse=True)
    return matches[:max(1, min(limit, 6))]
