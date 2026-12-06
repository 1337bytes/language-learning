"""Fetch attributed, direct Tatoeba pairs. No audio or indirect translations.

Usage: python3 scripts/corpus/fetch.py --cache /tmp/lilt-corpus
Raw responses are cached so interrupted downloads resume without repeating pages.
"""
import argparse
import concurrent.futures
import hashlib
import gzip
import json
from pathlib import Path
import subprocess
from urllib.parse import urlencode

SOURCES = {
    "es-dictionary.data": "https://raw.githubusercontent.com/doozan/spanish_data/master/es-en.data",
    "es-sentences.tsv": "https://raw.githubusercontent.com/doozan/spanish_data/master/sentences.tsv",
    "ka-frequency.csv": "https://easygeorgian.com/data/spoken-georgian-frequency/spoken-georgian-frequency-v2026-07.csv",
    "ru-dictionary.jsonl.gz": "https://kaikki.org/dictionary/downloads/ru/ru-extract.jsonl.gz",
}


def fetch_sources(cache):
    for name, url in SOURCES.items():
        destination = cache / name
        if not destination.exists():
            temporary = destination.with_suffix(destination.suffix + ".part")
            subprocess.run(["curl", "-LsSf", "--retry", "3", "--max-time", "600", url, "-o", str(temporary)], check=True)
            temporary.rename(destination)
    dictionary = cache / "uk-ru-dictionary.jsonl"
    if not dictionary.exists():
        temporary = dictionary.with_suffix(".part")
        with gzip.open(cache / "ru-dictionary.jsonl.gz", "rt") as source, temporary.open("w") as out:
            for line in source:
                if '"lang_code": "uk"' in line and json.loads(line)["lang_code"] == "uk":
                    out.write(line)
        temporary.rename(dictionary)


def fetch_pairs(cache, target, source, maximum, word_count="2-12"):
    query = dict(lang=target, word_count=word_count, sort="words", limit=100,
                 is_unapproved="no", is_orphan="no", showtrans="matching")
    query.update({"trans:lang": source, "trans:is_direct": "yes",
                  "trans:is_unapproved": "no", "trans:is_orphan": "no"})
    url = "https://api.tatoeba.org/v1/sentences?" + urlencode(query)
    pairs = []
    while url and len(pairs) < maximum:
        page = cache / (hashlib.sha256(url.encode()).hexdigest() + ".json")
        if not page.exists():
            temporary = page.with_suffix(".part")
            subprocess.run(["curl", "-LsSf", "--retry", "3", "--max-time", "60", url, "-o", str(temporary)], check=True)
            json.loads(temporary.read_text())
            temporary.rename(page)
        response = json.loads(page.read_text())
        for sentence in response["data"]:
            if sentence["lang"] != target or sentence.get("is_unapproved") or not sentence.get("owner"):
                continue
            translations = [t for t in sentence["translations"] if t["lang"] == source and t.get("is_direct") and not t.get("is_unapproved") and t.get("owner")]
            if translations:
                pairs.append({**sentence, "translations": translations})
        url = response["paging"].get("next") if response["paging"].get("has_next") else None
        print(f"{target}-{source}: {len(pairs)} direct pairs", flush=True)
    suffix = "" if word_count == "2-12" else f"-{word_count}"
    output = cache / f"{target}-{source}{suffix}-pairs.json"
    output.write_text(json.dumps(pairs, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, required=True)
    parser.add_argument("--language", choices=["all", "uk", "ka"], default="all")
    parser.add_argument("--word-count", default="2-12", choices=["2-12", "5-12"])
    parser.add_argument("--maximum", type=int)
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    fetch_sources(args.cache)
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        jobs = [pool.submit(fetch_pairs, args.cache, target, source, args.maximum or maximum, args.word_count)
                for language, target, source, maximum in [("ka", "kat", "eng", 3000), ("uk", "ukr", "rus", 5000)]
                if args.language in ("all", language)]
        for job in jobs:
            job.result()
