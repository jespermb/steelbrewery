/*
 * Exports for the Draw Steel Codex (DMHub).
 *
 * toCodexMarkdown(src)  Plain CommonMark for the Codex journal. Drop the .md file
 *                       onto the journal; the Codex converts it to a journal document.
 * toCodexMonsters(src)  Monster stat blocks and Malice features in the line format
 *                       read by the Codex importer "MCDM Monsters (text)"
 *                       (Draw Steel Importers/DrawSteelMonsterImporter.lua). Paste it
 *                       into Import Assets to create Bestiary monsters.
 */
(function (global) {
  'use strict';

  const I = global.Steelbinder.internals;
  const TIER_TEXT = { 1: '≤11', 2: '12-16', 3: '17+', 4: 'Natural 19-20' };
  const META_KEYS = { keywords: 'keywords', keyword: 'keywords', type: 'type', action: 'type', distance: 'distance', target: 'target', targets: 'target' };

  const isEmptyValue = (v) => v == null || /^\s*(—|–|-|none)?\s*$/i.test(String(v));
  const titleCase = (k) => k.replace(/\b\w/g, (c) => c.toUpperCase());

  // Strip Markdown emphasis for importers that read plain text
  const plain = (s) =>
    String(s || '')
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, '$1$2')
      .replace(/(^|[^_\w])_([^_\s][^_]*?)_(?!\w)/g, '$1$2')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/<[^>]+>/g, '')
      .replace(/−/g, '-')
      .trim();

  /* ---------- Parse an ability-style section into a structure ---------- */

  function parseSection(head, lines) {
    const parts = (head || '').split('|');
    const sec = {
      name: parts[0].trim(),
      cost: parts.slice(1).join('|').trim(),
      flavor: '',
      meta: {},
      roll: '',
      tiers: {},
      fields: [],
      text: [],
      order: [], // for markdown: ordered items
    };
    let seenContent = false;
    for (const raw of lines) {
      const line = I.normLabel(raw);
      if (!line.trim()) {
        sec.order.push({ t: 'blank' });
        continue;
      }
      let m;
      if ((m = line.match(I.TIER_RE))) {
        const n = I.tierNum(m[1]);
        sec.tiers[n] = m[2].trim();
        sec.order.push({ t: 'tier', n, text: m[2].trim() });
        seenContent = true;
        continue;
      }
      if ((m = line.match(I.POWER_RE))) {
        sec.roll = m[1].trim();
        sec.order.push({ t: 'roll', text: m[1].trim() });
        seenContent = true;
        continue;
      }
      if ((m = line.match(I.FIELD_RE))) {
        const key = m[1].trim().toLowerCase();
        if (META_KEYS[key]) sec.meta[META_KEYS[key]] = m[2].trim();
        else sec.fields.push({ label: m[1].trim(), value: m[2].trim() });
        sec.order.push({ t: META_KEYS[key] ? 'meta' : 'field', label: m[1].trim(), value: m[2].trim() });
        seenContent = true;
        continue;
      }
      if (!seenContent && !sec.flavor && /^\s*[*_][^*_].*[*_]\s*$/.test(line)) {
        sec.flavor = line.trim();
        sec.order.push({ t: 'flavor', text: line.trim() });
        continue;
      }
      sec.text.push(raw.trim());
      sec.order.push({ t: 'text', text: raw });
      seenContent = true;
    }
    return sec;
  }

  function splitSections(text) {
    const out = [];
    let cur = { head: null, lines: [] };
    for (const l of text.split('\n')) {
      const m = l.match(I.HEAD_RE);
      if (m) {
        out.push(cur);
        cur = { head: m[1], lines: [] };
      } else cur.lines.push(l);
    }
    out.push(cur);
    return out;
  }

  /* ==========================================================
     Codex journal Markdown
     ========================================================== */

  function sectionToMd(sec, level) {
    const out = [];
    if (sec.name) out.push(`${'#'.repeat(level)} ${sec.name}${sec.cost ? ` (${sec.cost})` : ''}`, '');
    let inTiers = false;
    let metaDone = false;
    const flushMeta = () => {
      if (metaDone) return;
      metaDone = true;
      const m = sec.meta;
      const rows = [];
      if (m.keywords) rows.push(`**Keywords:** ${m.keywords}`);
      if (m.type) rows.push(`**Type:** ${m.type}`);
      if (m.distance) rows.push(`**Distance:** ${m.distance}`);
      if (m.target) rows.push(`**Target:** ${m.target}`);
      if (rows.length) out.push(rows.join('  \n'), '');
    };
    const gap = () => {
      if (out.length && out[out.length - 1] !== '') out.push('');
    };
    for (const it of sec.order) {
      if (['field', 'roll', 'meta'].includes(it.t) || (it.t === 'tier' && !inTiers)) gap();
      if (it.t !== 'tier' && inTiers) {
        out.push('');
        inTiers = false;
      }
      switch (it.t) {
        case 'flavor':
          out.push(it.text, '');
          break;
        case 'meta':
          flushMeta();
          break;
        case 'roll':
          out.push(`**${it.text}:**`, '');
          break;
        case 'tier':
          out.push(`- **${TIER_TEXT[it.n]}:** ${it.text}`);
          inTiers = true;
          break;
        case 'field':
          out.push(`**${it.label}:** ${it.value}`, '');
          break;
        case 'text':
          out.push(it.text);
          break;
        case 'blank':
          if (out[out.length - 1] !== '') out.push('');
          break;
      }
    }
    out.push('');
    return out.join('\n');
  }

  function featuresToMd(text, level) {
    return splitSections(text)
      .map((s) => {
        if (s.head === null) return s.lines.join('\n').trim() ? s.lines.join('\n').trim() + '\n' : '';
        return sectionToMd(parseSection(s.head, s.lines), level);
      })
      .join('\n');
  }

  function statblockToMd(text, terrain) {
    const { f, order, body } = I.parseHeader(text);
    const out = [];
    const has = (k) => !isEmptyValue(f[k]);
    out.push(`### ${f.name || 'Unnamed'}`, '');
    const sub = [f.level, f.keywords, f.ev].filter((x) => !isEmptyValue(x));
    if (sub.length) out.push(`*${sub.join(' · ')}*`, '');
    if (has('description')) out.push(f.description, '');

    if (!terrain) {
      const stats = [['size', 'Size'], ['speed', 'Speed'], ['stamina', 'Stamina'], ['stability', 'Stability'], ['free strike', 'Free Strike']];
      out.push(`| ${stats.map((s) => s[1]).join(' | ')} |`, `|${stats.map(() => ':---:').join('|')}|`, `| ${stats.map(([k]) => f[k] || '—').join(' | ')} |`, '');
      const defs = [['immunity', 'Immunity'], ['weakness', 'Weakness'], ['movement', 'Movement'], ['with captain', 'With Captain']]
        .filter(([k]) => has(k))
        .map(([k, l]) => `**${l}:** ${f[k]}`);
      const extra = order
        .filter((k) => !['name', 'level', 'keywords', 'ev', 'size', 'speed', 'stamina', 'stability', 'free strike', 'immunity', 'weakness', 'movement', 'with captain', 'might', 'agility', 'reason', 'intuition', 'presence', 'description'].includes(k))
        .map((k) => `**${titleCase(k)}:** ${f[k]}`);
      if (defs.length + extra.length) out.push([...defs, ...extra].join('  \n'), '');
      const chars = [['might', 'Might'], ['agility', 'Agility'], ['reason', 'Reason'], ['intuition', 'Intuition'], ['presence', 'Presence']];
      out.push(`| ${chars.map((c) => c[1]).join(' | ')} |`, `|${chars.map(() => ':---:').join('|')}|`, `| ${chars.map(([k]) => f[k] || '—').join(' | ')} |`, '');
    } else {
      const defs = order
        .filter((k) => !['name', 'level', 'keywords', 'ev', 'description'].includes(k))
        .map((k) => `**${titleCase(k)}:** ${f[k]}`);
      if (defs.length) out.push(defs.join('  \n'), '');
    }
    if (body.trim()) out.push(featuresToMd(body, 4));
    return out.join('\n');
  }

  function negotiationToMd(text) {
    const { f, order, body } = I.parseHeader(text, true);
    const out = [`#### ${f.name ? f.name + ' ' : ''}Negotiation Stats`, ''];
    const stats = [['interest', 'Interest'], ['patience', 'Patience'], ['impression', 'Impression']].filter(([k]) => f[k] != null);
    if (stats.length) out.push(stats.map(([k, l]) => `**${l}:** ${f[k]}`).join(' · '), '');
    if (f.language) out.push(`**Native Language:** ${f.language}`, '');
    order
      .filter((k) => !['name', 'interest', 'patience', 'impression', 'language'].includes(k))
      .forEach((k) => out.push(`**${titleCase(k)}:** ${f[k]}`, ''));
    for (const l of body.split('\n')) {
      const h = l.match(/^\s*#{1,6}\s+(.*)$/);
      if (h) {
        out.push(`##### ${h[1]}`, '');
        continue;
      }
      const m = I.normLabel(l).match(I.FIELD_RE);
      out.push(m ? `**${m[1].trim()}:** ${m[2]}\n` : l);
    }
    return out.join('\n');
  }

  // Callouts become block quotes with a bold title
  function quoteBlock(md) {
    const lines = md
      .trim()
      .split('\n')
      .map((l) => {
        const h = l.match(/^\s*#{1,6}\s+(.*)$/);
        return h ? `**${h[1]}**\n` : l;
      })
      .join('\n')
      .split('\n');
    return lines.map((l) => (l.trim() ? `> ${l}` : '>')).join('\n') + '\n';
  }

  function nodesToMd(nodes) {
    return nodes
      .map((n) => {
        switch (n.t) {
          case 'text':
            return n.text.trim() ? n.text.trim() + '\n' : '';
          case 'column':
          case 'toc':
          case 'space':
            return '';
          case 'struct':
            if (n.kind === 'statblock') return statblockToMd(n.text, false);
            if (n.kind === 'terrain') return statblockToMd(n.text, true);
            if (n.kind === 'negotiation') return negotiationToMd(n.text);
            return featuresToMd(n.text, 4);
          case 'block': {
            const inner = nodesToMd(n.children);
            if (['note', 'sidebar', 'box', 'read', 'readaloud', 'quote'].includes(n.name)) return quoteBlock(inner);
            if (n.name === 'table' || n.name === 'figure' || n.name === 'map')
              return inner.replace(/^\s*#{1,6}\s+(.*)$/m, '**$1**\n') + '\n';
            if (n.name === 'art') return (inner.match(/!\[[^\]]*\]\([^)]*\)/g) || []).join('\n\n') + '\n';
            if (n.name === 'rule') return ruleToMd(n.args, inner);
            return inner;
          }
          default:
            return '';
        }
      })
      .filter(Boolean)
      .join('\n');
  }

  // :::rule → the rule text as a quote, with its source
  function ruleToMd(ref, extra) {
    const R = global.SteelbinderRules;
    const hit = R && R.resolve(ref);
    let sec = hit && R.section(hit);
    if (sec) sec = Object.assign({}, sec, { md: R.plainRefs(sec.md) });
    if (!sec) return `*${String(ref).trim()} (see the Draw Steel rules)*\n`;
    const src = `*${sec.book}, ${sec.chapter}*`;
    if (sec.ability) return featuresToMd(sec.md, 4) + (extra ? '\n' + extra : '') + '\n' + src + '\n';
    const body = nodesToMd(I.parseTree(sec.md).children);
    return quoteBlock(`#### ${sec.title}\n${body}${extra ? '\n' + extra : ''}\n${src}`);
  }

  const plainRefs = (s) => (global.SteelbinderRules ? global.SteelbinderRules.plainRefs(s) : s);

  function toCodexMarkdown(src) {
    src = plainRefs(src);
    const pages = src.split(I.PAGE_RE).map((p) =>
      p
        .replace(/^[ \t]*\\(footer|tab)\b.*$/gm, '')
        .replace(/^[ \t]*\\nopagenum[ \t]*$/gm, '')
    );
    return (
      pages
        .map((p) => nodesToMd(I.parseTree(p).children))
        .join('\n')
        .replace(/^(>\s*\n)(>\s*\n)+/gm, '$1')
        .replace(/\n{3,}/g, '\n\n')
        .trim() + '\n'
    );
  }

  /* ==========================================================
     Codex monster importer text ("MCDM Monsters (text)")
     ========================================================== */

  const TYPE_MAP = [
    [/^free\s+triggered/i, 'Free Triggered Action'],
    [/^triggered/i, 'Triggered Action'],
    [/^free\s+maneuver/i, 'Maneuver'],
    [/^maneuver/i, 'Maneuver'],
    [/^free\s+action/i, 'Free Action'],
    [/^main\s+action/i, 'Main Action'],
    [/^action/i, 'Action'],
  ];

  // The importer's own parser stops at "<" in some places, so keep the text plain
  const safe = (s) => plain(s).replace(/\t/g, ' ');

  function abilityToCodex(sec, monsterName, warn) {
    const isTrait = !sec.roll && !Object.keys(sec.tiers).length && !Object.keys(sec.meta).length && !/villain action|malice|signature/i.test(sec.cost);
    if (isTrait) {
      const text = safe([...sec.text, ...sec.fields.map((f) => `${f.label}: ${f.value}`)].join(' '));
      if (/[<>]/.test(text)) warn(`${monsterName} – trait "${sec.name}": "<" or ">" in the text cuts the trait short in the Codex.`);
      return [`<b>${safe(sec.name)}</b>`, text || '—', ''];
    }

    let type = '';
    const villain = sec.cost.match(/villain action\s*(\d)/i);
    if (villain) type = `Villain Action ${villain[1]}`;
    else if (sec.meta.type) {
      const hit = TYPE_MAP.find(([re]) => re.test(sec.meta.type.trim()));
      if (hit) type = hit[1];
      else warn(`${monsterName} – "${sec.name}": action type "${sec.meta.type}" isn't one the Codex knows; using Main Action.`);
    }
    if (!type) type = 'Main Action';

    let header = `<b>${safe(sec.name)}</b> (${type})`;
    const roll = (sec.roll.match(/2d10\s*[+-]\s*\d+/i) || [])[0];
    if (roll) header += ` ${roll.replace(/\s+/g, ' ')}`;
    else if (Object.keys(sec.tiers).length) warn(`${monsterName} – "${sec.name}": tiers without a "2d10 + N" roll line won't import as a power roll.`);
    if (/signature/i.test(sec.cost)) header += ' Signature';
    const malice = sec.cost.match(/(\d+)\+?\s*malice/i);
    if (malice) header += ` ${malice[1]} Malice`;

    const lines = [header];
    if (sec.meta.keywords) lines.push(`<b>Keywords</b> ${safe(sec.meta.keywords)}`);
    if (sec.meta.distance || sec.meta.target) {
      lines.push(`<b>Distance</b> ${safe(sec.meta.distance || 'Self')} <b>Target</b> ${safe(sec.meta.target || 'Self')}`);
    }
    if (!sec.meta.distance || !sec.meta.target) warn(`${monsterName} – "${sec.name}": the Codex needs both Distance and Target.`);

    if (Object.keys(sec.tiers).length) {
      if (!sec.tiers[1] || !sec.tiers[2] || !sec.tiers[3]) warn(`${monsterName} – "${sec.name}": the Codex needs all three tiers (≤11, 12-16, 17+).`);
      for (const n of [1, 2, 3]) if (sec.tiers[n]) lines.push(`${TIER_TEXT[n]} ${plain(sec.tiers[n])}`);
    }

    let effect = '';
    const extra = [];
    for (const f of sec.fields) {
      const mal = f.label.match(/^(?:spend\s+)?(\d+\+?)\s*malice$/i);
      if (/^effect$/i.test(f.label)) effect = effect ? `${effect} ${f.value}` : f.value;
      else if (mal) extra.push(`<b>${mal[1]} Malice</b> ${plain(f.value)}`);
      else {
        const v = plain(f.value);
        if (/</.test(v)) {
          // Generic attributes stop at "<"; fold them into the effect instead
          effect = `${effect ? effect + ' ' : ''}${f.label}: ${f.value}`;
        } else extra.unshift(`<b>${safe(f.label)}</b> ${v}`);
      }
    }
    if (sec.text.length) effect = [effect, ...sec.text].filter(Boolean).join(' ');
    if (effect) lines.push(`<b>Effect</b> ${plain(effect)}`);
    lines.push(...extra, '');
    return lines;
  }

  function monsterToCodex(text, warn) {
    const { f, body } = I.parseHeader(text);
    const name = plain(f.name || '');
    if (!name) {
      warn('A stat block without a name was skipped.');
      return null;
    }
    const lvl = String(f.level || '').match(/level\s+(\d+)\s+(.+)/i);
    if (!lvl) {
      warn(`${name}: "level" must look like "Level 2 Platoon Brute"; skipped.`);
      return null;
    }
    const ev = String(f.ev || '').match(/(\d+)(\s+for four minions)?/i);
    if (!ev) {
      warn(`${name}: no EV number; skipped.`);
      return null;
    }
    const stamina = String(f.stamina || '').match(/\d+/);
    if (!stamina) {
      warn(`${name}: no Stamina number; skipped.`);
      return null;
    }
    const speed = String(f.speed || '').match(/\d+/);
    const size = String(f.size || '').match(/\d+[TSML]?/i);
    const stability = String(f.stability || '').match(/\d+|all/i);
    const freeStrike = String(f['free strike'] || '').match(/\d+/);
    if (!speed || !size || !stability || !freeStrike) {
      warn(`${name}: speed, size, stability and free strike are all required; skipped.`);
      return null;
    }

    const lines = [];
    lines.push(`${name}\tLevel ${lvl[1]} ${plain(lvl[2])}`);
    lines.push(`${plain(f.keywords || '')}\tEV ${ev[1]}${ev[2] ? ' for four minions' : ''}`);

    let staminaLine = `Stamina ${stamina[0]}`;
    const imm = !isEmptyValue(f.immunity) ? plain(f.immunity) : '';
    const weak = !isEmptyValue(f.weakness) ? plain(f.weakness) : '';
    if (imm) staminaLine += ` Immunity ${imm}`;
    if (weak) staminaLine += ` Weakness ${weak}`;
    if (imm && weak) warn(`${name}: the Codex reads Immunity and Weakness from the same line and logs a harmless parse note; check both values after import.`);
    lines.push(staminaLine);

    const move = !isEmptyValue(f.movement) ? ` (${plain(f.movement).toLowerCase()})` : '';
    lines.push(`Speed ${speed[0]}${move} Size ${size[0].toUpperCase()} Stability ${stability[0].toLowerCase()}`);

    const captain = !isEmptyValue(f['with captain']) ? `With Captain ${plain(f['with captain'])} ` : '';
    lines.push(`${captain}Free Strike ${freeStrike[0]}`);

    const sign = (k) => {
      const v = String(f[k] == null ? '0' : f[k]).replace(/[−–]/g, '-').trim();
      const n = parseInt(v, 10);
      return Number.isNaN(n) ? '+0' : n >= 0 ? `+${n}` : String(n);
    };
    lines.push(`Might ${sign('might')} Agility ${sign('agility')} Reason ${sign('reason')} Intuition ${sign('intuition')} Presence ${sign('presence')}`);
    lines.push('');

    for (const s of splitSections(body)) {
      if (s.head === null) continue;
      lines.push(...abilityToCodex(parseSection(s.head, s.lines), name, warn));
    }
    lines.push('', '');
    return { name, keywords: `${f.keywords || ''} ${name}`.toLowerCase(), text: lines.join('\n') };
  }

  function maliceToCodex(text, warn) {
    const titleMatch = text.match(/^\s*#{1,2}\s+(.*)$/m);
    const title = titleMatch ? plain(titleMatch[1]) : '';
    // The importer wants "<Keyword> Malice ... Malice Features" with letters and spaces only
    let keyword = title.replace(/['’]s\b/g, '').replace(/\bmalice\b/gi, '').replace(/^the\s+/i, '').replace(/[^A-Za-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!keyword) {
      warn('A Malice block needs a "## Name Malice" heading; skipped.');
      return null;
    }
    const lines = [`${keyword} Malice\tMalice Features`];
    for (const s of splitSections(text)) {
      if (s.head === null) continue;
      const sec = parseSection(s.head, s.lines);
      const cost = sec.cost.match(/(\d+)\+?\s*malice/i);
      if (!cost) {
        warn(`${keyword} Malice – "${sec.name}" has no "N Malice" cost; skipped.`);
        continue;
      }
      lines.push(`<b>${safe(sec.name)}</b> ${cost[1]} Malice`);
      const desc = [
        ...sec.text,
        ...sec.fields.map((f) => `${f.label}: ${f.value}`),
        ...[1, 2, 3].filter((n) => sec.tiers[n]).map((n) => `${TIER_TEXT[n]} ${sec.tiers[n]}`),
      ]
        .map(plain)
        .filter(Boolean);
      lines.push(...desc);
    }
    lines.push('');
    return { keyword, text: lines.join('\n') };
  }

  function collectStructs(src) {
    const out = [];
    const walk = (nodes) =>
      nodes.forEach((n) => {
        if (n.t === 'struct') out.push(n);
        else if (n.t === 'block') walk(n.children);
      });
    src.split(I.PAGE_RE).forEach((p) => walk(I.parseTree(p).children));
    return out;
  }

  function toCodexMonsters(src) {
    src = plainRefs(src);
    const warnings = [];
    const warn = (m) => warnings.push(m);
    const structs = collectStructs(src);
    const monsters = [];
    const malice = [];
    let skippedTerrain = 0;
    for (const s of structs) {
      if (s.kind === 'statblock') {
        const m = monsterToCodex(s.text, warn);
        if (m) monsters.push(m);
      } else if (s.kind === 'malice') {
        const g = maliceToCodex(s.text, warn);
        if (g) malice.push(g);
      } else if (s.kind === 'terrain') skippedTerrain++;
    }
    if (skippedTerrain) warn(`${skippedTerrain} hazard/terrain block${skippedTerrain > 1 ? 's' : ''} skipped: the Codex monster importer doesn't read dynamic terrain. They're included in the journal export.`);

    // Monsters that follow a Malice header join that group, so ungrouped monsters
    // go first, then each Malice group followed by the monsters that match it.
    const used = new Set();
    const groups = malice.map((g) => {
      const kw = g.keyword.toLowerCase();
      const members = monsters.filter((m) => !used.has(m) && kw.split(' ').some((w) => w.length > 2 && m.keywords.includes(w)));
      members.forEach((m) => used.add(m));
      return { g, members };
    });
    const loose = monsters.filter((m) => !used.has(m));
    const parts = [...loose.map((m) => m.text)];
    groups.forEach(({ g, members }) => {
      parts.push(g.text);
      members.forEach((m) => parts.push(m.text));
    });

    return {
      text: parts.join('\n').replace(/\n{4,}/g, '\n\n\n').trim() + '\n',
      monsterCount: monsters.length,
      maliceCount: malice.length,
      warnings,
    };
  }

  global.SteelbinderExport = { toCodexMarkdown, toCodexMonsters };
})(window);
