"""Build offline expansion packs from licensed, cached corpus snapshots.

Requires wordfreq==3.1.1. See docs/corpus.md for sources and review limitations.
The existing authored foundations are kept separately, with unchanged IDs.
"""
import argparse
from collections import Counter, defaultdict
import csv
import hashlib
import json
from importlib.metadata import version
import re
from pathlib import Path
from urllib.parse import quote
from wordfreq import top_n_list
from fetch import SOURCES

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "src/data/corpus"
OVERRIDES = json.loads((Path(__file__).parent / "overrides.json").read_text())
COMMON_FORMS_PATH = Path(__file__).parent / "common-forms.json"
COMMON_FORMS = json.loads(COMMON_FORMS_PATH.read_text())
EXCLUSIONS_PATH = Path(__file__).parent / "sentence-exclusions.json"
EXCLUSIONS = json.loads(EXCLUSIONS_PATH.read_text())
SENSE_REVIEWS_PATH = Path(__file__).parent / "sense-reviews.json"
SENSE_REVIEWS = json.loads(SENSE_REVIEWS_PATH.read_text())
BAD_SENSE = re.compile(r"archaic|obsolete|misspelling|vulgar|derogatory|offensive|устар|бранн|вульг|обсцен", re.I)
FORM_SENSE = re.compile(r"(?:form|plural|singular|participle|spelling|diminutive) of|letter:|Greek letter|форма .*падеж|форма .*наклонен|букв[аыу]|имя собственное", re.I)


def clean(text):
    return re.sub(r"\s+", " ", text.replace("\u0301", "").replace("\u00ad", "")).strip()


def stable_id(prefix, text):
    return prefix + hashlib.sha256(text.encode()).hexdigest()[:16]


def word_entry(lang, word, gloss, rank, attribution, pos=""):
    if word in OVERRIDES[lang]:
        gloss = OVERRIDES[lang][word]
        attribution += " Lilt editorial gloss adjustment (CC0)."
    return dict(id=stable_id(f"{lang}-lex-", word), modes=["word"], word=word,
                meaning=gloss, sentence="", translation="",
                note="Словарное значение; перевод зависит от контекста." if lang == "uk" else "Dictionary meaning; the translation depends on context.",
                frequencyRank=rank, attribution=attribution)


def spanish_words(cache, ranks):
    dictionary = {}
    for block in (cache / "es-dictionary.data").read_text().split("_____\n"):
        lines = block.strip().splitlines()
        if not lines or lines[0] not in ranks:
            continue
        word = lines[0]
        pos = next((s[5:] for s in lines if s.startswith("pos: ")), "")
        if pos in ("prop", "letter", "symbol", "suffix", "prefix"):
            continue
        glosses = [clean(s[9:]) for s in lines if s.startswith("  gloss: ")]
        glosses = [re.sub(r'^inflection of "[^"]+"[:;] *', '', s) for s in glosses]
        glosses = [s for s in glosses if 1 < len(s) <= 140 and not BAD_SENSE.search(s) and not FORM_SENSE.search(s) and "{{" not in s and "\\n" not in s]
        if glosses:
            dictionary.setdefault(word, (glosses[0], pos))
    return [word_entry("es", w, *[dictionary[w][0], rank],
            f"English Wiktionary contributors · CC BY-SA 4.0 · https://en.wiktionary.org/wiki/{quote(w)}#Spanish ; extracted by doozan/spanish_data. Frequency: wordfreq 3.1.1, CC BY-SA 4.0.", dictionary[w][1])
            for w, rank in ranks.items() if w in dictionary and w.isalpha() and w.islower()][:1400]


def ukrainian_words(cache, ranks):
    dictionary = {}
    for line in (cache / "uk-ru-dictionary.jsonl").open():
        row = json.loads(line)
        word = clean(row["word"])
        if row["lang_code"] != "uk" or word not in ranks or row.get("pos") in ("name", "character", "suffix", "prefix"):
            continue
        for sense in row.get("senses", []):
            if set(sense.get("tags", [])) & {"archaic", "obsolete", "vulgar", "offensive", "form-of"}:
                continue
            glosses = [clean(s) for s in sense.get("glosses", [])]
            for gloss in glosses:
                if not 0 < len(gloss) <= 140 or BAD_SENSE.search(gloss) or FORM_SENSE.search(gloss):
                    continue
                gloss = re.sub(r"\s*\(аналогично русск[^)]*\)|\s*\[\d+\]", "", gloss)
                dictionary.setdefault(word, (gloss, row.get("pos", "")))
                break
    return [word_entry("uk", w, dictionary[w][0], rank,
            f"Русский Викисловарь · CC BY-SA 4.0 · https://ru.wiktionary.org/wiki/{quote(w)}#Украинский ; Kaikki/Wiktextract. Частотность: wordfreq 3.1.1, CC BY-SA 4.0.", dictionary[w][1])
            for w, rank in ranks.items() if w in dictionary and w.islower() and all(c.isalpha() or c in "'’" for c in w)][:1400]


def common_words(lang, ranks, groups=None):
    """Fill dictionary-filter gaps with explicit, attributed forms, never guessed inflections."""
    groups = COMMON_FORMS.get(lang, []) if groups is None else groups
    if not groups:
        return []
    languages = {"uk": ("Ukrainian", r"[а-щьюяєіїґ]+"), "es": ("Spanish", r"[a-záéíóúüñ]+"), "ka": ("Georgian", r"[ა-ჰ]+")}
    if lang not in languages:
        raise ValueError(f"Unsupported common-form language: {lang}")
    language, alphabet = languages[lang]
    result, seen = [], set()
    for group in groups:
        source = group["source"]
        if not re.fullmatch(rf"https://en\.wiktionary\.org/w/index\.php\?title=[^&#]+&oldid=[1-9]\d*#{language}", source):
            raise ValueError(f"Common forms need a pinned {language} source: {source}")
        lemma = group.get("frequencyLemma")
        if lang == "ka":
            if not isinstance(lemma, str) or not re.fullmatch(alphabet, lemma) or lemma not in ranks:
                raise ValueError("Georgian forms need a frequency lemma from the source snapshot")
        elif lemma is not None:
            raise ValueError("Wordfreq supplements require exact form ranks")
        for form in group["forms"]:
            word = form["word"]
            if word in seen or word != clean(word) or not re.fullmatch(alphabet, word):
                raise ValueError(f"Invalid or duplicate common form: {word}")
            rank = ranks.get(lemma if lang == "ka" else word)
            if not isinstance(rank, int) or rank < 1:
                raise ValueError(f"Missing frequency rank for common form: {word}")
            if not form["meaning"].strip() or not form["note"].strip():
                raise ValueError(f"Missing teaching gloss or note: {word}")
            credit = ("Russian glosses and notes adapted from the cited entry. Частотность: " if lang == "uk"
                      else "English glosses and notes adapted from the cited entry. Frequency: ")
            frequency = (f"EasyGeorgian Research, Lasse N. and Tamar N. · Spoken Georgian Frequency List v2026.07 · CC BY 4.0 · https://easygeorgian.com/spoken-georgian-frequency/ . Ordering uses source lemma {lemma}, rank {rank}; not an independently measured form rank."
                         if lang == "ka" else "wordfreq 3.1.1, CC BY-SA 4.0.")
            entry = word_entry(lang, word, form["meaning"], rank,
                f"English Wiktionary contributors · CC BY-SA 4.0 · {source} . Lilt: selected forms, {credit}{frequency}")
            if lang == "ka":
                entry["frequencyLemma"] = lemma
            entry["note"] = form["note"]
            result.append(entry)
            seen.add(word)
    return sorted(result, key=lambda e: (e["frequencyRank"], e["word"]))


def georgian_words(cache):
    entries = []
    for row in csv.DictReader((cache / "ka-frequency.csv").open()):
        word, gloss = row["lemma"], row["gloss_en"]
        if row["is_proper"] != "0" or not all('\u10d0' <= c <= '\u10ff' for c in word) or not gloss or BAD_SENSE.search(gloss):
            continue
        entries.append(word_entry("ka", word, gloss, int(row["rank"]),
            "EasyGeorgian Research, Lasse N. and Tamar N. · Spoken Georgian Frequency List v2026.07 · CC BY 4.0 · https://easygeorgian.com/spoken-georgian-frequency/", row["pos"]))
        if len(entries) == 1400:
            break
    return entries


def pairs(cache, lang):
    if lang == "es":
        for row in csv.reader((cache / "es-sentences.tsv").open(), delimiter="\t"):
            if len(row) < 6:
                continue
            source, target, attribution, source_rating, target_rating = row[:5]
            # The upstream export includes contributor language proficiency, not a quality score.
            if int(source_rating) < 4 or int(target_rating) < 4:
                continue
            ids = re.findall(r"#(\d+)", attribution)
            if len(ids) == 2:
                yield ids[1], ids[0], target, source, attribution
    else:
        prefix = "kat-eng" if lang == "ka" else "ukr-rus"
        for path in sorted(cache.glob(f"{prefix}*-pairs.json")):
            for row in json.loads(path.read_text()):
                trans = row["translations"][0]
                attribution = f"Tatoeba #{row['id']} ({row['owner']}, {row['license']}) → #{trans['id']} ({trans['owner']}, {trans['license']}); direct translation. https://tatoeba.org/en/sentences/show/{row['id']}"
                yield str(row["id"]), str(trans["id"]), row["text"], trans["text"], attribution


def sentence_allowed(lang, target_id, translation_id):
    excluded = EXCLUSIONS.get(lang, {})
    return (target_id not in excluded.get("targetIds", {})
            and translation_id not in excluded.get("translationIds", {})
            and f"{lang}-tatoeba-{target_id}" not in excluded.get("retiredEntries", {}))


def sentences(cache, lang, words, ranks):
    vocabulary = {e["word"].lower(): e for e in words}
    seen = set()
    candidates = []
    for sid, source_id, target, source, attribution in pairs(cache, lang):
        if not sentence_allowed(lang, sid, source_id):
            continue
        target, source = clean(target), clean(source)
        tokens = re.findall(r"[^\W\d_]+(?:['’][^\W\d_]+)*", target.lower())
        identity = " ".join(tokens)
        if not 3 <= len(tokens) <= 12 or len(target) > 140 or len(source) > 180 or identity in seen:
            continue
        if re.search(r"\b(Tom|Mary|John|Boston|Том|Тома|Мері|Джон|Бостон)\b|https?://|\d", target + " " + source):
            continue
        if any(not (('\u10d0' <= c <= '\u10ff') if lang == 'ka' else (c.isalpha() and (ord(c) < 600 if lang == 'es' else '\u0400' <= c <= '\u04ff'))) for token in tokens for c in token if c not in "'’"):
            continue
        known = [w for w in tokens if w in vocabulary]
        if not known:
            continue
        # Test a useful content word where available, rather than repeatedly blanking "I"/"and".
        answer = max(known, key=lambda w: vocabulary[w]["frequencyRank"])
        word = vocabulary[answer]
        difficulty = sum(min(ranks.get(w, 10000), 10000) for w in tokens) / len(tokens) + len(tokens) * 60
        candidates.append((difficulty, dict(id=f"{lang}-tatoeba-{sid}", modes=["cloze", "sentence"], word=answer,
            meaning=word["meaning"], sentence=target, translation=source,
            note="Прямой перевод из Tatoeba." if lang == "uk" else "Direct translation from Tatoeba.",
            cloze={"answer": answer}, attribution=attribution,
            sentenceSource={"targetId": sid, "translationId": source_id})))
        seen.add(identity)
    candidates.sort(key=lambda pair: (pair[0], pair[1]["id"]))
    # Interleave targets so a run of near-identical prompts cannot dominate a course.
    selected, selected_ids, counts = [], set(), Counter()
    for repetition in range(6):
        for _, entry in candidates:
            if counts[entry["word"]] == repetition and entry["id"] not in selected_ids:
                selected.append(entry)
                selected_ids.add(entry["id"])
                counts[entry["word"]] += 1
                if len(selected) == 1200:
                    return selected, [entry for _, entry in candidates]
    return selected, [entry for _, entry in candidates]


def preserve_cards(previous, proposed):
    """New selections may add cards; they cannot remove or repurpose published ones."""
    replacements = {entry["id"]: entry for entry in proposed}
    result = []
    for old in previous:
        new = replacements.pop(old["id"], None)
        if old["modes"] == ["word"]:
            if new and new["word"] != old["word"]:
                raise ValueError(f"Word answer changed for {old['id']}")
            # A new dictionary sense is a different question even when the
            # spelling stays the same. Only explicit sense reviews may edit it.
            entry = dict(old)
            if new and "frequencyRank" in new:
                entry["frequencyRank"] = new["frequencyRank"]
            result.append(entry)
        else:
            # Keep the original sentence, prompt, and cloze target even if a
            # newer source/ranking would select a different form for this ID.
            entry = dict(old)
            if new and new["sentence"] == old["sentence"] and new["translation"] == old["translation"]:
                entry["sentenceSource"] = new["sentenceSource"]
            result.append(entry)
    existing_text = {clean(e["sentence"]).lower() for e in result if "sentence" in e["modes"]}
    for entry in replacements.values():
        if "sentence" in entry["modes"] and clean(entry["sentence"]).lower() in existing_text:
            continue
        result.append(entry)
        if "sentence" in entry["modes"]:
            existing_text.add(clean(entry["sentence"]).lower())
    return result


def apply_sense_reviews(entries, lang, reviews=None):
    """Apply an auditable, idempotent gloss update without changing card identity."""
    reviews = SENSE_REVIEWS.get(lang, []) if reviews is None else reviews
    result = [dict(entry) for entry in entries]
    by_id = {entry["id"]: entry for entry in result}
    language = {"es": "Spanish", "uk": "Ukrainian", "ka": "Georgian"}.get(lang)
    review_ids, histories = set(), defaultdict(list)
    for review in reviews:
        name = review["id"]
        if not re.fullmatch(r"[a-z0-9-]+", name) or name in review_ids or not review["reason"].strip():
            raise ValueError(f"Invalid or duplicate sense review: {name}")
        review_ids.add(name)
        changed_ids = set()
        for change in review["changes"]:
            identifier = change["entryId"]
            if identifier in changed_ids:
                raise ValueError(f"Duplicate sense review entry: {identifier}")
            changed_ids.add(identifier)
            entry = by_id.get(identifier)
            if entry is None or entry["word"] != change["word"] or entry["modes"] != change["modes"]:
                raise ValueError(f"Sense review identity mismatch: {identifier}")
            before, after = change["before"], change["after"]
            if set(before) != {"meaning", "note"} or set(after) != {"meaning", "note"}:
                raise ValueError(f"Sense reviews may only change meanings and notes: {identifier}")
            if any(not isinstance(value, str) or not value.strip() or len(value) > 2000 for value in [*before.values(), *after.values()]):
                raise ValueError(f"Invalid sense review text: {identifier}")
            source = change["source"]
            if language is None or not re.fullmatch(rf"https://en\.wiktionary\.org/w/index\.php\?title=[^&#]+&oldid=[1-9]\d*#{language}", source):
                raise ValueError(f"Sense review needs a pinned source: {identifier}")
            history = histories[identifier]
            if history and history[-1]["after"] != before:
                raise ValueError(f"Discontinuous sense review history: {identifier}")
            credit = f" Lilt sense review {name}: English Wiktionary contributors, CC BY-SA 4.0, {source}."
            history.append({"before": before, "after": after, "credit": credit})
    for identifier, history in histories.items():
        entry = by_id[identifier]
        current = {field: entry.get(field) for field in ("meaning", "note")}
        if current not in [history[0]["before"], *[step["after"] for step in history]]:
            raise ValueError(f"Sense review baseline mismatch: {identifier}")
        entry.update(history[-1]["after"])
        for step in history:
            if step["credit"] not in entry["attribution"]:
                entry["attribution"] += step["credit"]
        if len(entry["attribution"]) > 2000:
            raise ValueError(f"Sense review attribution exceeds course limit: {identifier}")
    return result


def apply_retirements(entries, lang, reviews=None):
    reviews = EXCLUSIONS.get(lang, {}).get("retiredEntries", {}) if reviews is None else reviews
    result = [dict(entry) for entry in entries]
    by_id = {entry["id"]: entry for entry in result}
    for identifier, review in reviews.items():
        entry = by_id.get(identifier)
        expected = review["expected"]
        if not entry or set(expected) != {"word", "sentence", "translation", "modes"} or any(entry.get(field) != value for field, value in expected.items()):
            raise ValueError(f"Retirement baseline mismatch: {identifier}")
        reason = review["reason"]
        if not isinstance(reason, str) or not reason.strip() or len(reason) > 2000:
            raise ValueError(f"Invalid retirement reason: {identifier}")
        if entry.get("retired") not in (None, reason):
            raise ValueError(f"Retirement reason changed: {identifier}")
        entry["retired"] = reason
    return result


def add_translation_variants(entries, candidates, lang):
    groups = defaultdict(list)
    for candidate in candidates:
        identity = candidate["sentenceSource"]["translationId"], candidate["translation"]
        groups[identity].append(candidate)
    for entry in entries:
        if "sentence" not in entry["modes"]:
            continue
        if "sentenceSource" not in entry:
            ids = re.findall(r"#(\d+)", entry["attribution"])
            if len(ids) >= 2:
                entry["sentenceSource"] = {"targetId": ids[1 if lang == "es" else 0], "translationId": ids[0 if lang == "es" else 1]}
        source = entry.get("sentenceSource")
        if not source:
            continue
        identity = source["translationId"], entry["translation"]
        alternatives = list(entry.get("alternatives", []))
        attribution = entry["attribution"]
        for candidate in groups[identity]:
            answer = candidate["sentence"]
            if answer == entry["sentence"] or answer in alternatives or len(alternatives) >= 5:
                continue
            credit = " Alternative translation: " + candidate["attribution"]
            if len(attribution + credit) > 1900:
                continue
            alternatives.append(answer)
            attribution += credit
        if alternatives:
            entry["alternatives"] = alternatives
            entry["attribution"] = attribution
    return entries


def main():
    if version("wordfreq") != "3.1.1":
        raise SystemExit("Rebuilds require wordfreq==3.1.1; changing frequency snapshots is a reviewed migration.")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, required=True)
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    report = {}
    for lang in ("es", "uk", "ka"):
        ranks = {w: i + 1 for i, w in enumerate(top_n_list(lang, 30000))} if lang != "ka" else {r["lemma"]: int(r["rank"]) for r in csv.DictReader((args.cache / "ka-frequency.csv").open())}
        words = {"es": spanish_words, "uk": ukrainian_words}.get(lang, lambda c, r: georgian_words(c))(args.cache, ranks)
        # Explicit supplements take precedence if a future dictionary extract
        # begins including the same form; the stable word ID stays unchanged.
        words = list({e["word"]: e for e in words + common_words(lang, ranks)}.values())
        examples, candidates = sentences(args.cache, lang, words, ranks)
        output = OUT / f"{lang}.json"
        previous = json.loads(output.read_text()) if output.exists() else []
        entries = apply_sense_reviews(preserve_cards(previous, words + examples), lang)
        entries = add_translation_variants(entries, candidates, lang)
        entries = apply_retirements(entries, lang)
        output.write_text(json.dumps(entries, ensure_ascii=False, indent=2) + "\n")
        active = [e for e in entries if not e.get("retired")]
        report[lang] = {"words": sum(e["modes"] == ["word"] for e in active), "sentences": sum("sentence" in e["modes"] for e in active), "withSentenceAlternatives": sum(bool(e.get("alternatives")) for e in active), "maximumWordRank": max(e["frequencyRank"] for e in words), "sha256": hashlib.sha256(output.read_bytes()).hexdigest()}
        if len(entries) != len(active):
            report[lang]["retiredEntries"] = len(entries) - len(active)
    (OUT / "manifest.json").write_text(json.dumps(report, indent=2) + "\n")
    sources = {name: {"url": url, "sha256": hashlib.sha256((args.cache / name).read_bytes()).hexdigest()} for name, url in SOURCES.items()}
    sources["common-forms.json"] = {"path": "scripts/corpus/common-forms.json", "license": "CC BY-SA 4.0", "sha256": hashlib.sha256(COMMON_FORMS_PATH.read_bytes()).hexdigest()}
    sources["sentence-exclusions.json"] = {"path": "scripts/corpus/sentence-exclusions.json", "sha256": hashlib.sha256(EXCLUSIONS_PATH.read_bytes()).hexdigest()}
    sources["sense-reviews.json"] = {"path": "scripts/corpus/sense-reviews.json", "license": "CC BY-SA 4.0", "sha256": hashlib.sha256(SENSE_REVIEWS_PATH.read_bytes()).hexdigest()}
    for path in sorted(args.cache.glob("*-pairs.json")):
        sources[path.name] = {"url": "https://api.tatoeba.org/v1/sentences", "sha256": hashlib.sha256(path.read_bytes()).hexdigest()}
    (OUT / "sources.json").write_text(json.dumps(sources, indent=2) + "\n")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
