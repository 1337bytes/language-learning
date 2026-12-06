"""Regenerate only the ranks used by the starter pack (wordfreq==3.1.1)."""
import json
import re
from pathlib import Path
from wordfreq import top_n_list

root = Path(__file__).resolve().parent.parent
source = (root / "src/data/spanish.ts").read_text()
words = re.findall(r"^  \['([^']+)',", source, flags=re.MULTILINE)
ranks = {word: rank for rank, word in enumerate(top_n_list("es", 100_000), 1)}
result = {word: ranks[word] for word in words}
(root / "src/data/spanish-frequency.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
print(f"Wrote ranks for {len(result)} words from wordfreq 3.1.1 (Spanish, best list).")
