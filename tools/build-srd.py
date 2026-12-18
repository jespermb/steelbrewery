#!/usr/bin/env python3
"""
Build the Draw Steel rules reference from Steel Compendium Markdown.

    git clone --depth 1 https://github.com/SteelCompendium/data-rules-md.git /tmp/data-rules-md
    python3 tools/build-srd.py /tmp/data-rules-md

Writes:
  srd/heroes/NN-slug.md   the chapter Markdown, as published (front matter kept)
  srd/heroes/index.js     chapter list + heading outline (loaded up front)
  srd/heroes/js/slug.js   one script per chapter, loaded on demand

Chapters are wrapped in .js files (not fetched as .md) so the reference also
works when index.html is opened straight from disk (file://).
"""
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "srd" / "heroes"

FRONT = re.compile(r"\A---\n(.*?)\n---\n", re.S)
HEAD = re.compile(r"^(?:>[ ]?)*(#{1,6})[ ]+(.+?)[ ]*#*[ ]*$")
FENCE = re.compile(r"^(?:>[ ]?)*(```|~~~)")


def slugify(text):
    text = re.sub(r"<[^>]+>", "", text)
    text = re.sub(r"[*_`\[\]]", "", text).lower()
    text = re.sub(r"[^a-z0-9]+", "-", text).strip("-")
    return text or "section"


def front_matter(md):
    m = FRONT.match(md)
    meta = {}
    if m:
        for line in m.group(1).splitlines():
            if ":" in line and not line.startswith((" ", "-")):
                k, v = line.split(":", 1)
                meta[k.strip()] = v.strip().strip("'\"")
        md = md[m.end():]
    return meta, md.lstrip("\n")


# ---------------------------------------------------------------------------
# Corrections to the source text.
#
# Found by comparing data-rules-md (3b6c84b) word for word with the Steel
# Compendium's newer data-unified Heroes book (9638b88, 2026-12-12). Only real
# text and layout errors are fixed here; data-unified also has its own
# auto-linking damage (e.g. Devil's Bargain "choose to not make you prone"),
# so it isn't used as the source. Every fix must match exactly once, so the
# build stops if the source changes underneath it.

class FixError(Exception):
    pass


def _find_once(text, needle, after=None):
    start = 0
    if after is not None:
        if text.count(after) != 1:
            raise FixError(f"anchor {after!r} found {text.count(after)} times")
        start = text.index(after)
        i = text.find(needle, start)
        if i < 0:
            raise FixError(f"{needle!r} not found after {after!r}")
        return i
    if text.count(needle) != 1:
        raise FixError(f"{needle!r} found {text.count(needle)} times")
    return text.index(needle)


def replace(old, new, after=None):
    def fix(text):
        i = _find_once(text, old, after)
        return text[:i] + new + text[i + len(old):]
    return fix


def move(start, stop, before):
    """Cut the text from `start` up to (not including) `stop`; put it in front of `before`."""
    def fix(text):
        i = _find_once(text, start)
        j = text.index(stop, i)
        block, text = text[i:j], text[:i] + text[j:]
        k = _find_once(text, before)
        return text[:k] + block + text[k:]
    return fix


FIXES = {
    "Classes": [
        # Talent introduction: missing space.
        replace("Arare few people", "A rare few people"),
        # Talent advancement table: missing comma between features.
        replace("Mind Recovery, Perk, Skill Suspensor Field", "Mind Recovery, Perk, Skill, Suspensor Field"),
        # Talent psi boosts are paid with clarity (discipline is the null's resource).
        replace("you can spend additional discipline to apply a psi boost",
                "you can spend additional clarity to apply a psi boost", after="\n## Talent\n"),
        # Gravitic Well targets enemies, not every creature.
        replace("Each creature and object in the area", "Each enemy and object in the area",
                after="###### Gravitic Well"),
        # Troubadour advancement table, 7th level: the 3-cost ability was dropped.
        replace("| Signature, 5, 7, 9        |", "| Signature, 3, 5, 7, 9     |",
                after="A Muse's Muse, Equal Billing"),
        # Image-description text left behind by the PDF conversion.
        replace("There is no visible text in the image provided. The image appears to show a decorative "
                "or scalloped edge pattern, but contains no recognizable letters, words, or symbols.\n\n", ""),
    ],
    "Combat": [
        # Free strike keywords: typo.
        replace("Charge, Melee, Stike, Weapon", "Charge, Melee, Strike, Weapon"),
        replace("Ranged, Stike, Weapon", "Ranged, Strike, Weapon"),
    ],
    "Negotiation": [
        # The attitudes table belongs to Starting Stats; it had split an
        # Uncovering Motivations sentence in two ("In response, the | NPC can").
        move("###### Negotiation Starting Attitudes Table", "NPC can willingly", before="\n### Uncovering Motivations\n"),
        replace("In response, the\n\nNPC can willingly", "In response, the NPC can willingly"),
    ],
    "Making a Hero": [
        # Word split by a line break in the PDF.
        replace("Each complica tion grants", "Each complication grants"),
    ],
    "Tests": [
        replace("eavesdrop on conver sations", "eavesdrop on conversations"),
    ],
    "Downtime Projects": [
        # The road renown table sat under Build Airship.
        move("###### Build or Repair Road Renown Table", "#### Build or Repair Road\n",
             before="###### Build or Repair Roads Events Table"),
    ],
}


def apply_fixes(name, body):
    for n, fix in enumerate(FIXES.get(name, []), 1):
        try:
            body = fix(body)
        except FixError as e:
            sys.exit(f"Source fix {n} for {name} no longer applies: {e}\nUpdate FIXES in tools/build-srd.py.")
    return body


# Abilities outside the Classes chapter are written without the "> " quote the
# Classes chapter uses, so they didn't render as ability cards or embed as
# :::ability blocks. Quote them the same way.
ABILITY_HEAD = re.compile(r"^###### \S")
ABILITY_LABEL = re.compile(
    r"^\*\*(Power Roll\b[^*]*|Effect|Trigger|Special|Strained|Persistent\b[^*]*|Spend\b[^*]*)\*\*"
    r"|^\*\*(Power Roll\b[^*]*|Effect|Trigger|Special|Strained|Persistent\b[^*]*|Spend\b[^*]*):"
)


def quote_abilities(md):
    lines = md.split("\n")
    out = []
    i = 0
    count = 0
    while i < len(lines):
        line = lines[i]
        nxt = lines[i + 1 : i + 9]
        if not (ABILITY_HEAD.match(line) and any(l.startswith("|") and ("📏" in l or "🎯" in l) for l in nxt)):
            out.append(line)
            i += 1
            continue
        # Collect paragraphs until a heading or a paragraph that isn't part of an ability.
        j = i + 1
        end = j
        last_label = None
        while j < len(lines):
            if re.match(r"^#{1,6} ", lines[j]):
                break
            if not lines[j].strip():
                j += 1
                continue
            k = j
            while k < len(lines) and lines[k].strip():
                k += 1
            para = lines[j]
            if para.startswith(("|", "- ", "* ")) or re.match(r"^\*[^*]", para):
                pass  # table, power-roll tiers, flavor text
            elif para.startswith("**"):
                if not ABILITY_LABEL.match(para):
                    break  # e.g. the next armor enhancement in a list
                last_label = para
            elif not (last_label and re.match(r"^\*\*Effect", last_label)):
                break  # plain text only continues an Effect
            end = j = k
        out.extend(("> " + l).rstrip() if l.strip() else ">" for l in lines[i:end])
        out.append("")
        count += 1
        i = end
        while i < len(lines) and not lines[i].strip():
            i += 1
    return "\n".join(out), count


def outline(md, chapter_slug):
    """Every heading, in document order, with a unique id. The page assigns
    these ids to the rendered headings in the same order."""
    seen = {}
    heads = []
    in_fence = False
    for line in md.splitlines():
        if FENCE.match(line):
            in_fence = not in_fence
            continue
        if in_fence:
            continue
        m = HEAD.match(line)
        if not m:
            continue
        level = len(m.group(1))
        text = re.sub(r"[*_`]", "", m.group(2)).strip()
        base = slugify(text)
        n = seen.get(base, 0) + 1
        seen[base] = n
        hid = base if n == 1 else f"{base}-{n}"
        heads.append([level, text, hid])
    return heads


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    src = Path(sys.argv[1])
    chapters_dir = src / "Chapters"
    if not chapters_dir.is_dir():
        sys.exit(f"No Chapters/ folder in {src}")

    try:
        commit = subprocess.run(
            ["git", "-C", str(src), "log", "-1", "--format=%h %cs"],
            capture_output=True, text=True, check=True,
        ).stdout.strip()
    except Exception:
        commit = "unknown"

    (OUT / "js").mkdir(parents=True, exist_ok=True)
    for old in list(OUT.glob("*.md")) + list((OUT / "js").glob("*.js")):
        old.unlink()

    chapters = []
    quoted_total = 0
    for f in sorted(chapters_dir.glob("*.md")):
        if f.name.startswith("_"):
            continue
        raw = f.read_text(encoding="utf-8")
        meta, body = front_matter(raw)
        num = int(meta.get("chapter_num", "99"))
        name = meta.get("item_name") or f.stem
        slug = slugify(name)
        fixed_body, n_quoted = quote_abilities(apply_fixes(name, body))
        quoted_total += n_quoted
        if fixed_body != body:
            raw = raw[: len(raw) - len(body)] + fixed_body
            body = fixed_body
        chapters.append({
            "slug": slug,
            "num": num,
            "name": name,
            "title": meta.get("title") or name,
            "file": f"{num:02d}-{slug}.md",
            "heads": outline(body, slug),
            "body": body,
            "raw": raw,
        })

    chapters.sort(key=lambda c: c["num"])
    print(f"abilities quoted as cards: {quoted_total}")

    # The PDF conversion left page links like [Maneuvers](#page-287-0).
    # Point them at the named chapter or heading, or drop the link.
    def norm(t):
        return re.sub(r"[^a-z0-9]+", " ", t.lower()).strip()

    by_head = {}
    for c in chapters:
        for h in c["heads"]:
            by_head.setdefault(norm(h[1]), []).append((h[0], c, h))

    def chapter_link(text):
        m = re.match(r"^chapter\s+(\d+)\b", text, re.I)
        if m:
            return next((c for c in chapters if c["num"] == int(m.group(1))), None)
        return next((c for c in chapters if norm(c["name"]) == norm(text)), None)

    # The page numbers in the old links tell us which chapter a link meant.
    # Links to whole chapters give each chapter's first page.
    LINK = re.compile(r"\[([^\]\n]+)\]\(#page-(\d+)[^)]*\)")
    first_page = {}
    for c in chapters:
        for m in LINK.finditer(c["body"]):
            ch = chapter_link(m.group(1))
            if ch:
                first_page[ch["num"]] = min(first_page.get(ch["num"], 10**6), int(m.group(2)))

    def chapters_for_page(page):
        """Chapters that can hold `page`: from the last chapter known to start at
        or before it, up to (not including) the next chapter known to start after it."""
        lo = max((n for n, p in first_page.items() if p <= page), default=None)
        hi = min((n for n, p in first_page.items() if p > page), default=None)
        return {c["num"] for c in chapters
                if (lo is None or c["num"] >= lo) and (hi is None or c["num"] < hi)}

    def target(text, page, here):
        ch = chapter_link(text)
        if ch:
            return f"#/{ch['slug']}"
        k = norm(text)
        near = chapters_for_page(page)
        hits = by_head.get(k) or by_head.get(k.rstrip("s")) or by_head.get(k + "s") or []
        if not any(c["num"] in near for _, c, _ in hits):
            # e.g. "Hide" on a Tests page means the "Hide and Sneak" section there.
            hits += [(h[0], c, h) for c in chapters if c["num"] in near
                     for h in c["heads"] if norm(h[1]).startswith(k + " ")]
        if not hits:
            return None
        hits = sorted(hits, key=lambda x: (x[1]["num"] not in near, x[1] is not here, x[0]))
        _, c, h = hits[0]
        return f"#/{c['slug']}/{h[2]}"

    fixed = dropped = 0
    for c in chapters:
        def repl(m):
            nonlocal fixed, dropped
            t = target(m.group(1), int(m.group(2)), c)
            if t:
                fixed += 1
                return f"[{m.group(1)}]({t})"
            dropped += 1
            return m.group(1)
        c["body"] = LINK.sub(repl, c["body"])
        # Any other in-page link left over from the conversion: keep the text.
        c["body"], n = re.subn(r"\[([^\]\n]+)\]\(#(?!/)[^)]*\)", r"\1", c["body"])
        dropped += n
    print(f"internal links: {fixed} linked, {dropped} made plain text")
    for c in chapters:
        (OUT / c["file"]).write_text(c["raw"], encoding="utf-8")
        js = (
            "/* Generated by tools/build-srd.py. Draw Steel rules text: DRAW STEEL Creator License. */\n"
            f"window.SteelbinderSRD.add({json.dumps(c['slug'])}, {json.dumps(c['body'], ensure_ascii=False)});\n"
        )
        (OUT / "js" / f"{c['slug']}.js").write_text(js, encoding="utf-8")

    index = {
        "book": "Draw Steel: Heroes",
        "source": "SteelCompendium/data-rules-md",
        "commit": commit,
        "chapters": [
            {k: c[k] for k in ("slug", "num", "name", "title", "file", "heads")} for c in chapters
        ],
    }
    (OUT / "index.js").write_text(
        "/* Generated by tools/build-srd.py. */\n"
        f"window.SteelbinderSRDIndex = {json.dumps(index, ensure_ascii=False, separators=(',', ':'))};\n",
        encoding="utf-8",
    )
    total = sum(len(c["heads"]) for c in chapters)
    print(f"{len(chapters)} chapters, {total} headings, source {commit} -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
