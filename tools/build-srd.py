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
    for f in sorted(chapters_dir.glob("*.md")):
        if f.name.startswith("_"):
            continue
        raw = f.read_text(encoding="utf-8")
        meta, body = front_matter(raw)
        num = int(meta.get("chapter_num", "99"))
        name = meta.get("item_name") or f.stem
        slug = slugify(name)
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

    # The PDF conversion left page links like [Maneuvers](#page-287-0).
    # Point them at the named chapter or heading, or drop the link.
    def norm(t):
        return re.sub(r"[^a-z0-9]+", " ", t.lower()).strip()

    by_head = {}
    for c in chapters:
        for h in c["heads"]:
            by_head.setdefault(norm(h[1]), []).append((h[0], c, h))

    def target(text, here):
        m = re.match(r"^chapter\s+(\d+)\b", text, re.I)
        if m:
            c = next((c for c in chapters if c["num"] == int(m.group(1))), None)
            return f"#/{c['slug']}" if c else None
        k = norm(text)
        for c in chapters:
            if norm(c["name"]) == k:
                return f"#/{c['slug']}"
        hits = by_head.get(k) or by_head.get(k.rstrip("s")) or by_head.get(k + "s")
        if not hits:
            return None
        hits = sorted(hits, key=lambda x: (x[1] is not here, x[0]))
        _, c, h = hits[0]
        return f"#/{c['slug']}/{h[2]}"

    fixed = dropped = 0
    for c in chapters:
        def repl(m):
            nonlocal fixed, dropped
            t = target(m.group(1), c)
            if t:
                fixed += 1
                return f"[{m.group(1)}]({t})"
            dropped += 1
            return m.group(1)
        c["body"] = re.sub(r"\[([^\]\n]+)\]\(#(?!/)[^)]*\)", repl, c["body"])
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
