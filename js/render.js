/*
 * Steel Brewery renderer
 * Turns Markdown + Draw Steel block syntax into an array of page objects.
 *
 *   \page            new page
 *   \column          column break
 *   \toc             table of contents (filled in by the app)
 *   \footer Text     running footer from this page on (empty clears it)
 *   \tab Text        running side tab from this page on (empty clears it)
 *   \nopagenum       hide the page number on this page
 *   \vspace 24       vertical space in px
 *   :::name [classes] ... :::   blocks (see the Syntax dialog)
 */
(function (global) {
  'use strict';

  const PAGE_RE = /^[ \t]*\\page[ \t]*$/m;
  const PAGE_RE_G = /^[ \t]*\\page[ \t]*$/gm;

  // Blocks whose content is parsed with Draw Steel rules instead of plain Markdown
  const STRUCTURED = {
    ability: 'ability', abilities: 'ability',
    trait: 'trait', traits: 'trait',
    feature: 'feature', features: 'feature',
    test: 'test',
    malice: 'malice',
    item: 'item', treasure: 'item',
    statblock: 'statblock', monster: 'statblock', stats: 'statblock',
    terrain: 'terrain', hazard: 'terrain', trap: 'terrain',
    negotiation: 'negotiation',
  };

  // Generic blocks → CSS class
  const GENERIC = {
    note: 'note', sidebar: 'sidebar', wide: 'wide', title: 'title-page',
    quote: 'quote', center: 'center', box: 'box', read: 'read-aloud', readaloud: 'read-aloud',
    table: 'table-block', figure: 'figure', map: 'figure', cover: 'cover',
  };

  const META = { keywords: 'keywords', keyword: 'keywords', type: 'type', action: 'type', distance: 'distance', target: 'target', targets: 'target' };

  const TIER_BODY = String.raw`(≤\s*11|<=\s*11|11\s+or\s+(?:lower|less)|12\s*[-–—]\s*16|17\s*\+|nat(?:ural)?\s*19\s*(?:or|[-–—/])\s*20|crit(?:ical)?)`;
  const TIER_RE = new RegExp(String.raw`^\s*(?:[-*+]\s+)?(` + TIER_BODY.slice(1, -1) + String.raw`|t(?:ier)?\s*[123])\s*:\s*(.*)$`, 'i');
  // Outside Draw Steel blocks only the unambiguous forms count as tiers
  const TIER_STRICT_RE = new RegExp(String.raw`^\s*(?:[-*+]\s+)?` + TIER_BODY + String.raw`\s*:\s*(.*)$`, 'i');
  const POWER_RE = /^\s*(power\s+roll\b[^:]*|2d10\b[^:]*)\s*:?\s*$/i;
  const FIELD_RE = /^\s*([A-Z0-9][A-Za-z0-9' +\-/()]{0,40}?)\s*:\s+(.+)$/;
  const HEAD_RE = /^\s*#{3,4}\s+(.*)$/;
  const RULE_RE = /^\s*(-{3,}|_{3,}|\*{3,})\s*$/;
  const TIER_LABEL = { 1: '≤11', 2: '12–16', 3: '17+', 4: 'Nat 19–20' };

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // "**Label:** text" paragraphs get a hanging indent, like the published adventures
  const md = (s) =>
    global.marked
      .parse(s, { gfm: true, breaks: false })
      .replace(/<p><strong>([^<]{1,60}?):<\/strong>/g, '<p class="def"><strong>$1:</strong>');
  const mdi = (s) => global.marked.parseInline(String(s), { gfm: true });

  // M<2, A<1, R<0, I<1, P<2 potency markers
  const potency = (html) =>
    html.replace(/\b([MARIP])\s?&lt;\s?(\d|\[?(?:weak|average|avg|strong)\]?)(?![\w])/g, '<span class="potency">$1&lt;$2</span>');

  function tierNum(label) {
    const l = label.toLowerCase().replace(/\s+/g, '');
    if (/^(nat|crit)/.test(l)) return 4;
    if (l.startsWith('17') || /^t(ier)?3$/.test(l)) return 3;
    if (l.startsWith('12') || /^t(ier)?2$/.test(l)) return 2;
    return 1;
  }

  const tierItem = (label, text) => {
    const n = tierNum(label);
    return `<li class="tier t${n}"><span class="tier-badge">${TIER_LABEL[n]}</span><span class="tier-text">${potency(mdi(text))}</span></li>`;
  };

  // "**Effect:** foo" / "**Effect**: foo" → "Effect: foo"
  function normLabel(line) {
    return line
      .replace(/^(\s*(?:[-*+]\s+)?)\*\*([^*]+?):\*\*/, '$1$2:')
      .replace(/^(\s*(?:[-*+]\s+)?)\*\*([^*]+?)\*\*\s*:/, '$1$2:');
  }

  function classList(args) {
    return String(args || '')
      .split(/\s+/)
      .map((c) => c.toLowerCase().replace(/[^a-z0-9_-]/g, ''))
      .filter(Boolean)
      .join(' ');
  }

  /* ---------- Icons (stat blocks, malice, terrain) ---------- */

  const svg = (body) => `<svg class="ab-icon" viewBox="0 0 16 16" aria-hidden="true">${body}</svg>`;
  const ICONS = {
    melee: svg('<path d="M2 14l2.5-2.5M3 10.5l2.5 2.5M4.8 11.2L13.5 2.5H14V3l-8.7 8.7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
    ranged: svg('<path d="M2.5 13.5L13 3M9 2.5h4.5V7M2.5 13.5h3M2.5 13.5v-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'),
    area: svg('<rect x="1.5" y="1.5" width="3.6" height="3.6"/><rect x="6.2" y="1.5" width="3.6" height="3.6"/><rect x="10.9" y="1.5" width="3.6" height="3.6"/><rect x="1.5" y="6.2" width="3.6" height="3.6"/><rect x="6.2" y="6.2" width="3.6" height="3.6"/><rect x="10.9" y="6.2" width="3.6" height="3.6"/><rect x="1.5" y="10.9" width="3.6" height="3.6"/><rect x="6.2" y="10.9" width="3.6" height="3.6"/><rect x="10.9" y="10.9" width="3.6" height="3.6"/>'),
    aura: svg('<circle cx="8" cy="8" r="2.4"/><path d="M3.5 3.5a6.4 6.4 0 000 9M12.5 3.5a6.4 6.4 0 010 9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'),
    trait: svg('<path d="M8 1.2l2 4.6 5 .5-3.8 3.3 1.1 4.9L8 11.9l-4.3 2.6 1.1-4.9L1 6.3l5-.5z"/>'),
    trigger: svg('<rect x="1.5" y="1.5" width="13" height="13" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="7" y="3.8" width="2" height="5.6" rx="1"/><circle cx="8" cy="11.6" r="1.15"/>'),
    villain: svg('<path d="M8 1.5c-3.3 0-5.5 2.3-5.5 5.3 0 1.7.8 3 2 3.8v2.4h1.6v-1.5h1.1v1.5h1.6v-1.5h1.1v1.5h1.6v-2.4c1.2-.8 2-2.1 2-3.8 0-3-2.2-5.3-5.5-5.3z"/><circle cx="5.8" cy="7" r="1.4" style="fill:var(--panel)"/><circle cx="10.2" cy="7" r="1.4" style="fill:var(--panel)"/>'),
    deactivate: svg('<circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="8" cy="8" r="3.4" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="8" cy="8" r="1.1"/>'),
  };

  function pickIcon(name, cost, meta, hasRoll, hasMeta) {
    const n = (name + ' ' + cost).toLowerCase();
    const kw = (meta.keywords || '').toLowerCase();
    const type = (meta.type || '').toLowerCase();
    if (/villain action/.test(n)) return 'villain';
    if (/^\s*deactivat/.test(name.toLowerCase())) return 'deactivate';
    if (/^\s*activat/.test(name.toLowerCase()) || /trigger/.test(type)) return 'trigger';
    if (/\barea\b/.test(kw)) return 'area';
    if (/\baura\b/.test(kw)) return 'aura';
    if (/\branged\b/.test(kw) && !/\bmelee\b/.test(kw)) return 'ranged';
    if (/\bmelee\b/.test(kw)) return 'melee';
    if (!hasRoll && !hasMeta) return 'trait';
    return '';
  }

  /* ---------- Abilities, traits, tests, items ---------- */

  function renderAbility(head, lines, kind) {
    let name = '';
    let cost = '';
    if (head != null) {
      const parts = head.split('|');
      name = parts[0].trim();
      cost = parts.slice(1).join('|').trim();
    }
    const compact = kind === 'stat' || kind === 'malice' || kind === 'terrain';

    const out = [];
    const meta = {};
    let metaIdx = -1;
    let buf = [];
    let tiers = null;
    let roll = '';
    let hasTiers = false;

    const flush = () => {
      const t = buf.join('\n');
      if (t.trim()) out.push(potency(md(t)));
      buf = [];
    };
    const closeTiers = () => {
      if (tiers) out.push(`<ul class="tiers">${tiers.join('')}</ul>`);
      tiers = null;
    };

    for (const raw of lines) {
      const line = normLabel(raw);
      let m;
      if (!line.trim()) {
        if (!tiers) buf.push('');
        continue;
      }
      if ((m = line.match(TIER_RE))) {
        flush();
        if (!tiers) tiers = [];
        tiers.push(tierItem(m[1], m[2]));
        hasTiers = true;
        continue;
      }
      closeTiers();
      if ((m = line.match(POWER_RE))) {
        flush();
        // In stat blocks the roll sits next to the ability name
        if (compact && name && !roll) roll = m[1].trim();
        else out.push(`<div class="power-roll">${mdi(m[1].trim())}:</div>`);
        continue;
      }
      if ((m = line.match(FIELD_RE))) {
        const key = m[1].trim().toLowerCase();
        flush();
        if (META[key]) {
          meta[META[key]] = m[2].trim();
          if (metaIdx < 0) {
            metaIdx = out.length;
            out.push('');
          }
          continue;
        }
        out.push(`<p class="field"><strong>${mdi(m[1].trim())}:</strong> ${potency(mdi(m[2].trim()))}</p>`);
        continue;
      }
      buf.push(raw);
    }
    flush();
    closeTiers();

    if (metaIdx >= 0) {
      const cell = (label, val, cls) =>
        `<div class="meta-cell ${cls}">${val ? `<span class="meta-label">${label}</span> ${mdi(val)}` : ''}</div>`;
      let rows = '';
      if (meta.keywords || meta.type) {
        rows += cell('Keywords', meta.keywords, 'kw');
        rows += `<div class="meta-cell right type">${meta.type ? mdi(meta.type) : ''}</div>`;
      }
      if (meta.distance || meta.target) {
        rows += cell('Distance', meta.distance, 'dist');
        rows += cell('Target', meta.target, 'right tgt');
      }
      out[metaIdx] = `<div class="ab-meta">${rows}</div>`;
    }

    let icon = '';
    if (compact && name) {
      const key = pickIcon(name, cost, meta, !!roll || hasTiers, metaIdx >= 0);
      if (key) icon = ICONS[key];
    }
    const headHtml = name
      ? `<div class="ab-head"><span class="ab-name">${icon}<span>${mdi(name)}</span>${roll ? ` <span class="ab-roll">${mdi(roll)}</span>` : ''}</span>${cost ? `<span class="ab-cost">${mdi(cost)}</span>` : ''}</div>`
      : '';
    return `<div class="ability kind-${kind}">${headHtml}<div class="ab-body">${out.join('')}</div></div>`;
  }

  function renderFeatures(text, kind, extra) {
    const lines = text.split('\n');
    const sections = [];
    let cur = { head: null, lines: [] };
    for (const l of lines) {
      const m = l.match(HEAD_RE);
      if (m) {
        sections.push(cur);
        cur = { head: m[1], lines: [] };
      } else cur.lines.push(l);
    }
    sections.push(cur);

    const html = sections
      .map((s) => {
        if (s.head !== null) return renderAbility(s.head, s.lines, kind);
        if (!s.lines.join('').trim()) return '';
        // Preamble: plain markdown for malice/statblock bodies, ability rules otherwise
        if (kind === 'malice' || kind === 'stat' || kind === 'terrain') return `<div class="preamble">${md(s.lines.join('\n'))}</div>`;
        return renderAbility(null, s.lines, kind);
      })
      .join('');

    if (kind === 'stat' || kind === 'terrain') return html;
    return `<div class="feature-group group-${kind} ${extra || ''}">${html}</div>`;
  }

  /* ---------- Header field parsing (stat blocks, terrain, negotiation) ---------- */

  const SB_ALIAS = {
    role: 'level', 'level role': 'level',
    freestrike: 'free strike', 'free strike': 'free strike',
    immunities: 'immunity', weaknesses: 'weakness',
    captain: 'with captain', 'with captain': 'with captain',
    encounter: 'ev', 'encounter value': 'ev',
    move: 'movement', desc: 'description',
    'native language': 'language', languages: 'language',
  };

  function parseHeader(text, stopAtH2) {
    const lines = text.split('\n');
    const f = {};
    const order = [];
    let i = 0;
    for (; i < lines.length; i++) {
      const l = lines[i];
      if (HEAD_RE.test(l) || RULE_RE.test(l) || (stopAtH2 && /^\s*#{1,6}\s/.test(l))) break;
      if (!l.trim()) continue;
      const m = l.match(/^\s*([A-Za-z][A-Za-z _-]*?)\s*:\s*(.*)$/);
      if (!m) break;
      const k0 = m[1].toLowerCase().replace(/[\s_-]+/g, ' ').trim();
      const k = SB_ALIAS[k0] || k0;
      if (!(k in f)) order.push(k);
      f[k] = m[2].trim();
    }
    if (lines[i] && RULE_RE.test(lines[i])) i++;
    return { f, order, body: lines.slice(i).join('\n') };
  }

  const titleCase = (k) => k.replace(/\b\w/g, (c) => c.toUpperCase());

  const ROLES = ['ambusher', 'artillery', 'brute', 'controller', 'defender', 'harrier', 'hexer', 'leader', 'mount', 'solo', 'support', 'minion', 'hazard', 'trap', 'fortification', 'environmental', 'siege engine', 'relic', 'power fixture', 'supernatural'];

  function roleClass(level) {
    const l = String(level || '').toLowerCase();
    // Prefer the last role word ("Level 2 Minion Harrier" → harrier)
    let best = '';
    let pos = -1;
    for (const r of ROLES) {
      const p = l.lastIndexOf(r);
      if (p > pos && !(r === 'minion' && best)) {
        pos = p;
        best = r;
      }
    }
    return best ? 'role-' + best.replace(/\s+/g, '-') : '';
  }

  /* ---------- Monster stat blocks & dynamic terrain ---------- */

  const SB_KNOWN = new Set([
    'name', 'level', 'keywords', 'ev', 'size', 'speed', 'stamina', 'stability', 'free strike',
    'immunity', 'weakness', 'movement', 'with captain', 'might', 'agility', 'reason', 'intuition', 'presence', 'description',
  ]);
  const STATS = [['size', 'Size'], ['speed', 'Speed'], ['stamina', 'Stamina'], ['stability', 'Stability'], ['free strike', 'Free Strike']];
  const CHARS = [['might', 'Might'], ['agility', 'Agility'], ['reason', 'Reason'], ['intuition', 'Intuition'], ['presence', 'Presence']];

  function renderStatblock(text, args, terrain) {
    const { f, order, body } = parseHeader(text);
    const has = (k) => f[k] != null && f[k] !== '';
    const v = (k) => (has(k) ? mdi(f[k]) : '—');
    const sign = (k) => {
      if (!has(k)) return '—';
      const s = f[k].replace(/^[-−–]\s*/, '−');
      return /^\d/.test(s) ? '+' + s : s.replace(/^\+\s*/, '+');
    };
    const def = (label, val) => `<div class="sb-def"><span class="sb-def-label">${label}</span> ${val}</div>`;

    const anyStat = !terrain && STATS.some(([k]) => has(k));
    const anyChar = CHARS.some(([k]) => has(k));

    let stats = '';
    if (anyStat || (!terrain && !anyChar)) {
      stats = `<div class="sb-stats">${STATS.map(
        ([k, label]) => `<div class="sb-stat"><div class="sb-stat-val">${v(k)}</div><div class="sb-stat-label">${label}</div></div>`
      ).join('')}</div>`;
    }

    let defs = '';
    if (terrain) {
      defs = order
        .filter((k) => !['name', 'level', 'keywords', 'ev', 'description'].includes(k) && !CHARS.some(([c]) => c === k))
        .map((k) => def(titleCase(k), mdi(f[k])))
        .join('');
    } else {
      const extras = order.filter((k) => !SB_KNOWN.has(k)).map((k) => def(titleCase(k), mdi(f[k]))).join('');
      defs = def('Immunity', v('immunity')) + def('Movement', v('movement')) + def('With Captain', v('with captain')) + def('Weakness', v('weakness')) + extras;
    }

    const chars = anyChar || !terrain
      ? `<div class="sb-chars">${CHARS.map(
          ([k, label]) => `<div class="sb-char"><span class="sb-char-label"><b>${label[0]}</b>${label.slice(1)}</span> <span class="sb-char-val">${sign(k)}</span></div>`
        ).join('')}</div>`
      : '';

    const cls = ['statblock', terrain ? 'terrain' : '', roleClass(f.level), classList(args)].filter(Boolean).join(' ');
    return `<div class="${cls}">
<div class="sb-header"><div class="sb-top"><div class="sb-name">${has('name') ? mdi(f.name) : 'Unnamed'}</div><div class="sb-level">${has('level') ? mdi(f.level) : ''}</div></div>
<div class="sb-sub"><div class="sb-keywords">${has('keywords') ? mdi(f.keywords) : ''}</div><div class="sb-ev">${has('ev') ? mdi(f.ev) : ''}</div></div></div>
${has('description') ? `<div class="sb-desc">${mdi(f.description)}</div>` : ''}
${stats}
${defs ? `<div class="sb-defs">${defs}</div>` : ''}
${chars}
${body.trim() ? `<div class="sb-body">${renderFeatures(body, terrain ? 'terrain' : 'stat')}</div>` : ''}
</div>`;
  }

  /* ---------- Negotiation stats ---------- */

  function renderNegotiation(text, args) {
    const { f, order, body } = parseHeader(text, true);
    const has = (k) => f[k] != null && f[k] !== '';
    const stat = (k, label) => (has(k) ? `<span><strong>${label}:</strong> ${mdi(f[k])}</span>` : '');
    const extras = order
      .filter((k) => !['name', 'interest', 'patience', 'impression', 'language'].includes(k))
      .map((k) => `<div class="neg-extra"><strong>${titleCase(k)}:</strong> ${mdi(f[k])}</div>`)
      .join('');
    // "Label: text" lines become hanging-indent definitions
    const bodyMd = body
      .split('\n')
      .map((l) => {
        const m = normLabel(l).match(FIELD_RE);
        return m && !/^\s*#/.test(l) ? `**${m[1].trim()}:** ${m[2]}\n` : l;
      })
      .join('\n');
    return `<div class="box negotiation ${classList(args)}"><div class="box-inner">
<h4>${has('name') ? mdi(f.name) + ' ' : ''}Negotiation Stats</h4>
<div class="neg-stats">${stat('interest', 'Interest')}${stat('patience', 'Patience')}${stat('impression', 'Impression')}</div>
${has('language') ? `<div class="neg-lang"><strong>Native Language:</strong> ${mdi(f.language)}</div>` : ''}${extras}
${md(bodyMd)}
</div></div>`;
  }

  /* ---------- Plain text with inline tests ---------- */

  function renderText(text) {
    if (!/^\s*(?:[-*+]\s+)?(≤|<=|11\s|12|17|nat|crit)/im.test(text)) return md(text);
    const out = [];
    let buf = [];
    let tiers = null;
    let fence = false;
    const flush = () => {
      if (buf.join('').trim()) out.push(md(buf.join('\n')));
      buf = [];
    };
    for (const line of text.split('\n')) {
      if (/^\s*(```|~~~)/.test(line)) fence = !fence;
      const m = !fence && normLabel(line).match(TIER_STRICT_RE);
      if (m) {
        flush();
        if (!tiers) tiers = [];
        tiers.push(tierItem(m[1], m[2]));
        continue;
      }
      if (tiers && !line.trim()) continue;
      if (tiers) {
        out.push(`<ul class="tiers inline-tiers">${tiers.join('')}</ul>`);
        tiers = null;
      }
      buf.push(line);
    }
    if (tiers) out.push(`<ul class="tiers inline-tiers">${tiers.join('')}</ul>`);
    flush();
    return out.join('\n');
  }

  /* ---------- Block tree ---------- */

  function parseTree(src) {
    const lines = src.split('\n');
    const root = { children: [] };
    const stack = [root];
    let buf = [];
    let fence = false;
    const top = () => stack[stack.length - 1];
    const flush = () => {
      if (buf.length) top().children.push({ t: 'text', text: buf.join('\n') });
      buf = [];
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const tr = line.trim();
      let m;
      if (/^(```|~~~)/.test(tr)) {
        fence = !fence;
        buf.push(line);
        continue;
      }
      if (fence) {
        buf.push(line);
        continue;
      }
      if (tr === ':::') {
        if (stack.length > 1) {
          flush();
          stack.pop();
        } else buf.push(line);
        continue;
      }
      if ((m = tr.match(/^:::\s*([A-Za-z][\w-]*)\s*(.*)$/))) {
        flush();
        const name = m[1].toLowerCase();
        const args = m[2].trim();
        if (STRUCTURED[name]) {
          const raw = [];
          let depth = 1;
          for (i++; i < lines.length; i++) {
            const t = lines[i].trim();
            if (/^:::\s*[A-Za-z]/.test(t)) depth++;
            else if (t === ':::' && --depth === 0) break;
            raw.push(lines[i]);
          }
          top().children.push({ t: 'struct', kind: STRUCTURED[name], args, text: raw.join('\n') });
          continue;
        }
        const node = { t: 'block', name, args, children: [] };
        top().children.push(node);
        stack.push(node);
        continue;
      }
      if (/^\\column$/.test(tr)) {
        flush();
        top().children.push({ t: 'column' });
        continue;
      }
      if (/^\\toc$/.test(tr)) {
        flush();
        top().children.push({ t: 'toc' });
        continue;
      }
      if ((m = tr.match(/^\\v?space\s+(\d+)$/))) {
        flush();
        top().children.push({ t: 'space', n: Math.min(+m[1], 2000) });
        continue;
      }
      buf.push(line);
    }
    flush();
    return root;
  }

  // Per-page state collected while rendering (art layers, page classes)
  let pageCtx = null;

  function firstImage(html) {
    const m = html.match(/<img[^>]*\ssrc="([^"]*)"[^>]*>/i);
    if (!m) return null;
    const alt = (m[0].match(/\salt="([^"]*)"/i) || [])[1] || '';
    return { src: m[1], alt };
  }

  function renderArt(node) {
    const inner = renderNodes(node.children);
    const img = firstImage(inner);
    const args = String(node.args || '').toLowerCase().split(/\s+/).filter(Boolean);
    const place = args.find((a) => ['page', 'top', 'bottom'].includes(a));
    const pct = Math.max(10, Math.min(90, parseInt(args.find((a) => /^\d+$/.test(a)) || '50', 10)));
    if (!img || !place) return `<div class="art ${classList(node.args)}">${inner}</div>`;
    const tag = (cls, style) => `<img class="art-img ${cls}" src="${img.src}" alt="${img.alt}" style="${style}">`;
    if (place === 'page') {
      pageCtx.art.push(tag('art-page', ''));
      pageCtx.classes.add('full-art');
      return '';
    }
    if (place === 'top') {
      pageCtx.art.push(tag('art-top', `height:${pct}%`));
      return `<div class="art-spacer" style="height:calc(var(--page-h) * ${pct / 100} - var(--pad-top) + 16px)"></div>`;
    }
    pageCtx.art.push(tag('art-bottom', `height:${pct}%`));
    pageCtx.contentBottom = `calc(${pct}% + 16px)`;
    pageCtx.classes.add('bottom-art');
    return '';
  }

  // :::cover [art=URL] [dark|light] [noframe]
  //   art=     full-page background image (quote the URL if it has spaces)
  //   dark     shades the page so the light text stays readable on bright art
  //   light    dark text on a light page (washes out art behind it)
  //   noframe  hides the double border
  function renderCover(node) {
    pageCtx.classes.add('cover-page');
    let art = '';
    const rest = String(node.args || '').replace(/(?:^|\s)art=(?:"([^"]*)"|'([^']*)'|(\S+))/i, (_, a, b, c) => {
      art = (a || b || c || '').trim();
      return ' ';
    });
    const flags = classList(rest).split(' ').filter(Boolean);
    if (art) pageCtx.art.push(`<img class="art-img art-page" src="${esc(art)}" alt="">`);
    if (flags.includes('dark')) pageCtx.classes.add('cover-dark');
    else if (flags.includes('light')) pageCtx.classes.add('cover-light');
    return `<div class="cover ${flags.join(' ')}">\n${renderNodes(node.children)}\n</div>`;
  }

  /* ---------- Rules references ---------- */

  // [[Flanking]] → link to the rules reference (js/rules.js)
  function expandRefs(text) {
    const R = global.SteelbinderRules;
    if (!R || text.indexOf('[[') < 0) return text;
    return R.replaceRefs(text, (ref, label, hit) =>
      hit
        ? `<a class="rule-ref" href="${R.url(hit)}" target="_blank" rel="noopener" data-rule="${esc(R.id(hit))}">${esc(label)}</a>`
        : `<span class="rule-ref missing" title="${esc(`No rule called "${ref}" was found`)}">${esc(label)}</span>`
    );
  }

  // :::rule Grabbed  → the rule's text, printed in the document
  function renderRule(n) {
    const R = global.SteelbinderRules;
    const ref = String(n.args || '').trim();
    const extra = n.children.length ? renderNodes(n.children) : '';
    if (!R) return `<div class="rule-embed missing">Rules reference not available.</div>`;
    const hit = ref && R.resolve(ref);
    if (!hit)
      return `<div class="rule-embed missing"><b>Rule not found:</b> “${esc(ref || '(no name)')}”. Use a heading name from the Rules reference, e.g. <code>:::rule Flanking</code>.</div>`;
    let sec = R.section(hit);
    if (sec) sec = Object.assign({}, sec, { md: expandRefs(sec.md) });
    if (!sec) return `<div class="rule-embed loading">Loading “${esc(hit.h[1])}”…</div>`;
    const src = `<div class="rule-src">${esc(sec.book)} · ${esc(sec.chapter)}</div>`;
    if (sec.ability) {
      return `<div class="rule-embed is-ability">${renderFeatures(sec.md, 'ability', '')}${extra}${src}</div>`;
    }
    const body = renderNodes(parseTree(sec.md).children);
    return `<div class="rule-embed"><div class="rule-title">${esc(sec.title)}</div>${body}${extra}${src}</div>`;
  }

  function renderNodes(nodes) {
    return nodes.map(renderNode).join('\n');
  }

  function renderNode(n) {
    switch (n.t) {
      case 'text':
        return renderText(n.text);
      case 'column':
        return '<div class="column-break"></div>';
      case 'toc':
        return '<div class="toc"></div>';
      case 'space':
        return `<div class="vspace" style="height:${n.n}px"></div>`;
      case 'struct':
        if (n.kind === 'statblock') return renderStatblock(n.text, n.args, false);
        if (n.kind === 'terrain') return renderStatblock(n.text, n.args, true);
        if (n.kind === 'negotiation') return renderNegotiation(n.text, n.args);
        return renderFeatures(n.text, n.kind, classList(n.args));
      case 'block': {
        if (n.name === 'art') return renderArt(n);
        if (n.name === 'rule') return renderRule(n);
        if (n.name === 'cover') return renderCover(n);
        const base = GENERIC[n.name] || 'block-' + n.name;
        if (base === 'box') return `<div class="box ${classList(n.args)}"><div class="box-inner">\n${renderNodes(n.children)}\n</div></div>`;
        return `<div class="${base} ${classList(n.args)}">\n${renderNodes(n.children)}\n</div>`;
      }
      default:
        return '';
    }
  }

  const sanitize = (html) =>
    global.DOMPurify
      ? global.DOMPurify.sanitize(html, { ADD_TAGS: ['style'], FORCE_BODY: true, ADD_ATTR: ['target'] })
      : html;

  function render(src) {
    let footer = '';
    let tab = '';
    return src.split(PAGE_RE).map((raw, i) => {
      let noNum = false;
      let text = raw.replace(/^[ \t]*\\footer\b[ \t]*(.*)$/gm, (_, t) => {
        footer = t.trim();
        return '';
      });
      text = text.replace(/^[ \t]*\\tab\b[ \t]*(.*)$/gm, (_, t) => {
        tab = t.trim();
        return '';
      });
      text = text.replace(/^[ \t]*\\nopagenum[ \t]*$/gm, () => {
        noNum = true;
        return '';
      });
      text = expandRefs(text);
      pageCtx = { art: [], classes: new Set(), contentBottom: '' };
      let html;
      try {
        html = renderNodes(parseTree(text).children);
      } catch (err) {
        html = `<div class="render-error">Render error: ${esc(err && err.message)}</div>`;
      }
      const page = {
        number: i + 1,
        html: sanitize(html),
        art: pageCtx.art.length ? sanitize(pageCtx.art.join('')) : '',
        classes: [...pageCtx.classes].join(' '),
        contentBottom: pageCtx.contentBottom,
        footer: footer ? sanitize(mdi(footer)) : '',
        tab: tab ? esc(tab) : '',
        noNum,
      };
      pageCtx = null;
      return page;
    });
  }

  global.Steelbinder = {
    render,
    PAGE_RE_G,
    // Shared with the exporters
    internals: { PAGE_RE, STRUCTURED, parseTree, parseHeader, normLabel, tierNum, TIER_RE, POWER_RE, FIELD_RE, HEAD_RE, RULE_RE },
  };
})(window);
