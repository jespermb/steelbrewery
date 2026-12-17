/*
 * Rules lookup for documents: resolves [[rule references]] and :::rule embeds
 * against the Draw Steel rules in srd/heroes/.
 *
 * Reference forms (case and punctuation don't matter):
 *   [[Flanking]]                 a heading anywhere in the rules
 *   [[Flanking|flank]]           ... shown as "flank"
 *   [[Censor > Judgment]]        narrowed by chapter or any parent heading
 *   [[combat/flanking]]          exact chapter/heading id, as in reference.html#/combat/flanking
 *   [[Combat]]                   a whole chapter
 */
(function (global) {
  'use strict';

  const IDX = global.SteelbinderSRDIndex;
  if (!IDX) return;

  const CH = IDX.chapters;
  const BOOK = IDX.book;
  const bySlug = Object.fromEntries(CH.map((c) => [c.slug, c]));
  const texts = {};
  const waiting = {};
  const listeners = [];
  const HEAD_LINE = /^(?:>[ ]?)*(#{1,6})[ ]+(.+?)[ ]*#*[ ]*$/;

  // Chapter scripts call SteelbinderSRD.add(slug, markdown)
  global.SteelbinderSRD = global.SteelbinderSRD || {
    add(slug, md) {
      texts[slug] = md;
      if (waiting[slug]) waiting[slug].resolve(md);
      listeners.forEach((fn) => {
        try {
          fn(slug);
        } catch (e) {
          console.error(e);
        }
      });
    },
  };

  function load(slug) {
    if (texts[slug] != null) return Promise.resolve(texts[slug]);
    if (waiting[slug]) return waiting[slug].promise;
    const w = (waiting[slug] = {});
    w.promise = new Promise((resolve, reject) => {
      w.resolve = resolve;
      const s = document.createElement('script');
      s.src = `srd/heroes/js/${slug}.js`;
      s.onerror = () => {
        delete waiting[slug];
        reject(new Error(`Couldn't load rules chapter "${slug}"`));
      };
      document.head.appendChild(s);
    });
    w.promise.catch(() => {});
    return w.promise;
  }

  /* ---------- Name lookup ---------- */

  const norm = (s) =>
    String(s)
      .toLowerCase()
      .replace(/[’'`]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  // Every heading with its parent headings, for "Parent > Name" lookups
  const entries = [];
  const byName = new Map();
  CH.forEach((c) => {
    const stack = [];
    c.heads.forEach((h, i) => {
      while (stack.length && stack[stack.length - 1].h[0] >= h[0]) stack.pop();
      const e = { c, h, i, parents: stack.map((s) => s.h[1]) };
      stack.push(e);
      entries.push(e);
      const k = norm(h[1]);
      if (!byName.has(k)) byName.set(k, []);
      byName.get(k).push(e);
    });
  });

  const chapterFor = (s) => {
    const k = norm(s);
    return CH.find((c) => norm(c.name) === k || c.slug === s.trim().toLowerCase() || norm(c.title) === k) || null;
  };

  // Prefer bigger headings, then book order
  const best = (list) => list.slice().sort((a, b) => a.h[0] - b.h[0] || CH.indexOf(a.c) - CH.indexOf(b.c) || a.i - b.i)[0];

  function lookupName(name, scope) {
    const k = norm(name);
    const variants = [k];
    if (k.endsWith('s')) variants.push(k.slice(0, -1));
    else variants.push(k + 's');
    for (const v of variants) {
      let list = byName.get(v) || [];
      if (scope) {
        const sk = norm(scope);
        list = list.filter((e) => norm(e.c.name) === sk || e.c.slug === scope.trim().toLowerCase() || e.parents.some((p) => norm(p) === sk));
      }
      if (list.length) return best(list);
    }
    return null;
  }

  const cache = new Map();

  /** Resolve a reference string to {c, h, i, parents} or null. */
  function resolve(ref) {
    ref = String(ref || '').trim();
    if (!ref) return null;
    if (cache.has(ref)) return cache.get(ref);
    let hit = null;
    let m = ref.match(/^([a-z0-9-]+)\/([a-z0-9-]+)$/);
    if (m && bySlug[m[1]]) {
      const c = bySlug[m[1]];
      const i = c.heads.findIndex((h) => h[2] === m[2]);
      if (i >= 0) hit = entries.find((e) => e.c === c && e.i === i);
    }
    if (!hit && (m = ref.match(/^(.+?)\s*>\s*(.+)$/))) {
      // Allow several levels: "Classes > Censor > Judgment" → last scope wins
      const parts = ref.split(/\s*>\s*/);
      hit = lookupName(parts[parts.length - 1], parts[parts.length - 2]);
    }
    if (!hit && !/>/.test(ref)) {
      hit = lookupName(ref, null);
      if (!hit) {
        const c = chapterFor(ref);
        if (c) hit = entries.find((e) => e.c === c && e.i === 0) || null;
      }
    }
    cache.set(ref, hit);
    return hit;
  }

  /** The shortest reference text that resolves back to this entry. */
  function refFor(e) {
    if (resolve(e.h[1]) === e) return e.h[1];
    for (let p = e.parents.length - 1; p >= 0; p--) {
      const r = `${e.parents[p]} > ${e.h[1]}`;
      if (resolve(r) === e) return r;
    }
    const r = `${e.c.name} > ${e.h[1]}`;
    if (resolve(r) === e) return r;
    return `${e.c.slug}/${e.h[2]}`;
  }

  const url = (e) => `reference.html#/${e.c.slug}/${e.h[2]}`;
  const id = (e) => `${e.c.slug}/${e.h[2]}`;

  /* ---------- Section text ---------- */

  /**
   * Raw Markdown of a section: its heading and everything up to the next heading
   * of the same or higher level. Returns null and starts loading if the chapter
   * isn't loaded yet.
   */
  function sectionRaw(e) {
    const t = texts[e.c.slug];
    if (t == null) {
      load(e.c.slug);
      return null;
    }
    const lines = t.split('\n');
    const level = e.h[0];
    let hi = -1;
    let start = -1;
    let quoted = false;
    let end = lines.length;
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      const m = line.match(HEAD_LINE);
      if (start >= 0 && quoted && line.trim() && !/^>/.test(line)) {
        end = li;
        break;
      }
      if (!m) continue;
      hi++;
      if (start < 0) {
        if (hi === e.i) {
          start = li;
          quoted = /^>/.test(line);
        }
      } else if (m[1].length <= level || quoted) {
        end = li;
        break;
      }
    }
    if (start < 0) return '';
    return lines.slice(start, end).join('\n').trim();
  }

  const unquote = (lines) => lines.map((l) => l.replace(/^>[ ]?/, ''));
  const cleanCell = (s) =>
    s
      .replace(/\*\*/g, '')
      .replace(/[📏🎯]/gu, '')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  /** An SRD ability (h6 + table) → the body of a Steel Brewery :::ability block. */
  function abilityToBlock(lines) {
    const out = [];
    let tableRow = 0;
    lines.forEach((raw) => {
      const l = raw.trim();
      if (!l || /^<!--.*-->$/.test(l)) return;
      let m;
      if ((m = l.match(/^#{1,6}\s+(.*)$/))) {
        let name = m[1].replace(/\*\*/g, '').trim();
        let cost = '';
        const c = name.match(/^(.*?)\s*\(([^)]+)\)$/);
        if (c) {
          name = c[1];
          cost = c[2];
        }
        out.push(`### ${name}${cost ? ' | ' + cost : ''}`);
        return;
      }
      if (/^\|/.test(l)) {
        if (/^\|[\s:|-]+\|$/.test(l)) return; // separator row
        const cells = l.replace(/^\||\|$/g, '').split('|').map(cleanCell);
        if (tableRow === 0) {
          if (cells[0] && !/^[-—–]$/.test(cells[0])) out.push(`Keywords: ${cells[0]}`);
          if (cells[1]) out.push(`Type: ${cells[1]}`);
        } else if (tableRow === 1) {
          if (cells[0]) out.push(`Distance: ${cells[0]}`);
          if (cells[1]) out.push(`Target: ${cells[1]}`);
        }
        tableRow++;
        return;
      }
      if ((m = l.match(/^([-*+]\s+)\*\*([^*]+?):?\*\*:?\s*(.*)$/))) {
        out.push(`- ${m[2].replace(/:$/, '')}: ${m[3]}`);
        return;
      }
      if ((m = l.match(/^\*\*([^*]+?):\*\*\s*(.*)$/))) {
        out.push(m[2] ? `${m[1]}: ${m[2]}` : `${m[1]}:`);
        return;
      }
      out.push(l);
    });
    return out.join('\n');
  }

  /**
   * SRD Markdown → Steel Brewery Markdown: abilities become :::ability blocks,
   * sidebars become :::note, and headings are shifted below `topLevel`.
   */
  function toSteelbinder(md, topLevel, baseLevel) {
    const lines = md.split('\n');
    const out = [];
    const shift = (n) => Math.min(6, Math.max(topLevel, n - baseLevel + topLevel));
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^>/.test(line)) {
        const q = [];
        while (i < lines.length && /^>/.test(lines[i])) q.push(lines[i++]);
        i--;
        const body = unquote(q);
        const isAbility = body.some((l) => /^#{1,6}\s/.test(l)) && body.some((l) => /^\|/.test(l));
        if (isAbility) out.push(':::ability', abilityToBlock(body), ':::', '');
        else {
          const b = body.map((l) => {
            const t = l.match(/^\*\*([^*]+)\*\*\s*$/);
            return t ? `##### ${t[1]}` : l.replace(/^(#{1,6})\s/, '##### ');
          });
          out.push(':::note', ...b, ':::', '');
        }
        continue;
      }
      if (/^<!--.*-->\s*$/.test(line.trim())) continue;
      const h = line.match(/^(#{1,6})\s+(.*)$/);
      if (h) {
        out.push('#'.repeat(shift(h[1].length)) + ' ' + h[2]);
        continue;
      }
      out.push(line.replace(/<br\s*\/?>/gi, ' '));
    }
    return out.join('\n');
  }

  /**
   * A section ready to render: {title, chapter, book, ability, md}
   * `md` is Steel Brewery Markdown without the section heading
   * (for an ability, it is the :::ability block body including its name).
   */
  function section(e) {
    let raw = sectionRaw(e);
    if (raw == null) return null;
    // Cross-references in the rules text become rule links
    raw = raw.replace(/\[([^\]\n]+)\]\(#\/([^)\s]+)\)/g, (m, t, path) => `[[${path}|${t}]]`);
    const lines = raw.split('\n');
    const quoted = /^>/.test(lines[0] || '');
    const meta = { title: e.h[1], chapter: e.c.name, num: e.c.num, book: BOOK, url: url(e) };
    if (quoted) {
      const body = unquote(lines);
      if (body.some((l) => /^\|/.test(l))) return Object.assign(meta, { ability: true, md: abilityToBlock(body) });
      return Object.assign(meta, { ability: false, md: toSteelbinder(body.slice(1).join('\n'), 5, e.h[0] + 1) });
    }
    return Object.assign(meta, { ability: false, md: toSteelbinder(lines.slice(1).join('\n'), 5, e.h[0] + 1) });
  }

  /* ---------- Inline references ---------- */

  const REF_RE = /\[\[([^[\]\n|]+?)(?:\|([^[\]\n]+?))?\]\]/g;

  /** Replace [[refs]] in Markdown, skipping fenced and inline code. fn(ref, label, hit) → string */
  function replaceRefs(text, fn) {
    if (text.indexOf('[[') < 0) return text;
    let fence = false;
    return text
      .split('\n')
      .map((line) => {
        if (/^\s*(```|~~~)/.test(line)) {
          fence = !fence;
          return line;
        }
        if (fence || line.indexOf('[[') < 0) return line;
        return line
          .split(/(`[^`]*`)/)
          .map((part, i) =>
            i % 2
              ? part
              : part.replace(REF_RE, (all, ref, label) => {
                  const shown = (label || ref.split('>').pop()).trim();
                  return fn(ref.trim(), shown, resolve(ref));
                })
          )
          .join('');
      })
      .join('\n');
  }

  /** Plain text for exports: [[Flanking|flank]] → flank */
  const plainRefs = (text) => replaceRefs(text, (ref, label) => label);

  /** All :::rule references in a document. */
  const embedRefs = (src) => [...String(src).matchAll(/^[ \t]*:::[ \t]*rule\b[ \t]+(.+?)[ \t]*$/gim)].map((m) => m[1]);

  /** Load every chapter a document embeds (call before exporting). */
  function ensureFor(src) {
    const slugs = new Set();
    embedRefs(src).forEach((r) => {
      const e = resolve(r);
      if (e) slugs.add(e.c.slug);
    });
    return Promise.all([...slugs].map(load));
  }

  /** Heading search for the picker. */
  function search(q, limit) {
    const k = norm(q);
    if (!k) return [];
    const res = [];
    entries.forEach((e) => {
      const n = norm(e.h[1]);
      const pos = n.indexOf(k);
      if (pos < 0) return;
      res.push({ e, score: (n === k ? 0 : pos === 0 ? 1 : 2) * 10 + e.h[0] });
    });
    res.sort((a, b) => a.score - b.score);
    return res.slice(0, limit || 40).map((r) => r.e);
  }

  global.SteelbinderRules = {
    book: BOOK,
    chapters: CH,
    resolve,
    refFor,
    url,
    id,
    load,
    isLoaded: (e) => texts[e.c.slug] != null,
    section,
    sectionRaw,
    replaceRefs,
    plainRefs,
    embedRefs,
    ensureFor,
    search,
    onLoad: (fn) => listeners.push(fn),
  };
})(window);
