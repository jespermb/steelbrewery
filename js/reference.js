/* Draw Steel rules reference: chapter browser, search, and ability copy. */
(function () {
  'use strict';

  const $ = (s, el) => (el || document).querySelector(s);
  const INDEX = window.SteelbinderSRDIndex;
  const CH = INDEX.chapters;
  const bySlug = Object.fromEntries(CH.map((c) => [c.slug, c]));
  const texts = {};
  const waiting = {};

  const nav = $('#refNav');
  const article = $('#refArticle');
  const main = $('#refMain');
  const search = $('#refSearch');
  const results = $('#refResults');

  let current = null; // slug of the rendered chapter

  /* ---------- Loading chapters ---------- */

  window.SteelbinderSRD = {
    add(slug, md) {
      texts[slug] = md;
      if (waiting[slug]) waiting[slug].resolve(md);
    },
  };

  function load(slug) {
    if (texts[slug]) return Promise.resolve(texts[slug]);
    if (waiting[slug]) return waiting[slug].promise;
    const w = (waiting[slug] = {});
    w.promise = new Promise((resolve, reject) => {
      w.resolve = resolve;
      const s = document.createElement('script');
      s.src = `srd/heroes/js/${slug}.js`;
      s.onerror = () => {
        delete waiting[slug];
        reject(new Error(`Couldn't load ${slug}`));
      };
      document.head.appendChild(s);
    });
    return w.promise;
  }

  /* ---------- Helpers ---------- */

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), 1800);
  }

  const slugify = (t) =>
    t
      .toLowerCase()
      .replace(/[*_`[\]]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'section';

  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
  }

  /* ---------- Navigation sidebar ---------- */

  function buildNav() {
    nav.innerHTML =
      `<div class="ref-book">${esc(INDEX.book)}</div>` +
      '<ol class="ref-chapters">' +
      CH.map(
        (c) =>
          `<li data-slug="${c.slug}"><a href="#/${c.slug}"><span class="num">${c.num}</span>${esc(c.name)}</a>` +
          '<ol class="ref-toc">' +
          c.heads
            .filter((h) => h[0] === 2 || h[0] === 3)
            .map((h) => `<li class="l${h[0]}"><a href="#/${c.slug}/${h[2]}" data-id="${h[2]}">${esc(h[1])}</a></li>`)
            .join('') +
          '</ol></li>'
      ).join('') +
      '</ol>';
  }

  function markNav(slug) {
    nav.querySelectorAll('.ref-chapters > li').forEach((li) => li.classList.toggle('open', li.dataset.slug === slug));
  }

  /* ---------- Rendering a chapter ---------- */

  const TIER_LABEL = /^(≤\s*11|12\s*[-–]\s*16|17\s*\+|tier\s*[123]|natural\s*19)/i;

  function decorate(root, chapter) {
    // Heading ids come from the build-time outline so links stay stable.
    const hs = root.querySelectorAll('h1,h2,h3,h4,h5,h6');
    const useIndex = hs.length === chapter.heads.length;
    const seen = {};
    hs.forEach((h, i) => {
      let id;
      if (useIndex) id = chapter.heads[i][2];
      else {
        const base = slugify(h.textContent);
        seen[base] = (seen[base] || 0) + 1;
        id = seen[base] === 1 ? base : `${base}-${seen[base]}`;
      }
      h.id = id;
      if (h.tagName !== 'H1') {
        const a = document.createElement('a');
        a.className = 'h-anchor';
        a.href = `#/${chapter.slug}/${id}`;
        a.setAttribute('aria-label', 'Link to this section');
        a.textContent = '#';
        h.appendChild(a);
      }
    });

    root.querySelectorAll('blockquote').forEach((bq) => {
      const first = bq.firstElementChild;
      if (first && first.tagName === 'H6' && bq.querySelector('table')) {
        bq.classList.add('ability-card');
        const btn = document.createElement('button');
        btn.className = 'copy-ability';
        btn.type = 'button';
        btn.title = 'Copy as a Steel Brewery :::ability block';
        btn.textContent = 'Copy block';
        btn.addEventListener('click', async () => {
          await copyText(cardToBlock(bq));
          toast('Ability copied. Paste it into the editor.');
        });
        bq.appendChild(btn);
      } else {
        bq.classList.add('callout');
      }
    });

    root.querySelectorAll('ul').forEach((ul) => {
      const items = [...ul.children];
      if (
        items.length &&
        items.every((li) => {
          const s = li.firstElementChild;
          return s && s.tagName === 'STRONG' && TIER_LABEL.test(s.textContent.trim());
        })
      ) {
        ul.classList.add('tiers');
      }
    });

    root.querySelectorAll('table').forEach((t) => {
      if (t.closest('.ability-card')) return;
      const wrap = document.createElement('div');
      wrap.className = 'table-wrap';
      t.parentNode.insertBefore(wrap, t);
      wrap.appendChild(t);
    });
  }

  async function show(slug, anchor) {
    const chapter = bySlug[slug] || CH[0];
    slug = chapter.slug;
    if (current !== slug) {
      article.innerHTML = '<p class="muted">Loading…</p>';
      let md;
      try {
        md = await load(slug);
      } catch (e) {
        article.innerHTML = `<p class="muted">${esc(e.message)}</p>`;
        return;
      }
      const html = DOMPurify.sanitize(marked.parse(md, { gfm: true }));
      article.innerHTML =
        `<div class="ref-chapter-bar"><span>Chapter ${chapter.num}</span>` +
        `<a href="srd/heroes/${chapter.file}" target="_blank" rel="noopener">View Markdown</a></div>` +
        html;
      decorate(article, chapter);
      current = slug;
      document.title = `${chapter.name} — Draw Steel Rules — Steel Brewery`;
      markNav(slug);
    }
    const target = anchor && document.getElementById(anchor);
    if (target) {
      target.scrollIntoView({ block: 'start' });
      target.classList.remove('flash');
      void target.offsetWidth;
      target.classList.add('flash');
    } else {
      main.scrollTop = 0;
    }
    spy();
    nav.classList.remove('show');
  }

  function route() {
    const m = location.hash.match(/^#\/([^/]+)(?:\/(.+))?$/);
    show(m ? m[1] : CH[0].slug, m && m[2] ? decodeURIComponent(m[2]) : null);
  }

  // Highlight the section being read in the sidebar.
  function spy() {
    const li = nav.querySelector('.ref-chapters > li.open');
    if (!li) return;
    const links = li.querySelectorAll('.ref-toc a');
    let active = null;
    const top = main.getBoundingClientRect().top + 80;
    for (const a of links) {
      const h = document.getElementById(a.dataset.id);
      if (h && h.getBoundingClientRect().top <= top) active = a;
      else if (h) break;
    }
    links.forEach((a) => a.classList.toggle('active', a === active));
    if (active) {
      const r = active.getBoundingClientRect();
      const nr = nav.getBoundingClientRect();
      if (r.top < nr.top || r.bottom > nr.bottom) active.scrollIntoView({ block: 'nearest' });
    }
  }
  let spyRaf = 0;
  main.addEventListener('scroll', () => {
    cancelAnimationFrame(spyRaf);
    spyRaf = requestAnimationFrame(spy);
  });

  /* ---------- Ability card → Steel Brewery block ---------- */

  const clean = (s) => s.replace(/[📏🎯]/gu, '').replace(/\s+/g, ' ').trim();

  function cardToBlock(card) {
    const out = [':::ability'];
    let name = clean(card.querySelector('h6').textContent.replace(/#$/, ''));
    let cost = '';
    const m = name.match(/^(.*?)\s*\(([^)]+)\)$/);
    if (m) {
      name = m[1];
      cost = m[2];
    }
    out.push(`### ${name}${cost ? ' | ' + cost : ''}`);
    let seenTable = false;
    [...card.children].forEach((el) => {
      if (el.tagName === 'H6' || el.classList.contains('copy-ability')) return;
      if (el.tagName === 'TABLE') {
        seenTable = true;
        const rows = [...el.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => clean(c.textContent)));
        const [kw, type] = rows[0] || [];
        const [dist, target] = rows[1] || [];
        if (kw && !/^[-—–]$/.test(kw)) out.push(`Keywords: ${kw}`);
        if (type) out.push(`Type: ${type}`);
        if (dist) out.push(`Distance: ${dist}`);
        if (target) out.push(`Target: ${target}`);
        return;
      }
      if (el.tagName === 'UL' || el.tagName === 'OL') {
        [...el.children].forEach((li) => {
          const s = li.firstElementChild;
          if (s && s.tagName === 'STRONG') {
            const label = clean(s.textContent).replace(/:$/, '');
            const rest = clean(li.textContent.slice(s.textContent.length));
            out.push(`- ${label}: ${rest}`);
          } else out.push(`- ${clean(li.textContent)}`);
        });
        return;
      }
      if (el.tagName === 'P') {
        const first = el.firstElementChild;
        const text = clean(el.textContent);
        if (!seenTable && first && first.tagName === 'EM' && clean(first.textContent) === text) {
          out.push(`*${text}*`);
        } else if (first && first.tagName === 'STRONG' && el.firstChild === first) {
          const label = clean(first.textContent).replace(/:$/, '');
          const rest = clean(el.textContent.slice(first.textContent.length));
          out.push(rest ? `${label}: ${rest}` : `${label}:`);
        } else if (text) out.push(text);
      }
    });
    out.push(':::');
    return out.join('\n') + '\n';
  }

  /* ---------- Search ---------- */

  const HEAD_LINE = /^(?:>[ ]?)*(#{1,6})[ ]+(.+?)[ ]*#*[ ]*$/;
  let fullIndex = null; // [{slug, sections:[{id,title,text}]}]
  let loadingAll = null;

  function loadAll() {
    if (fullIndex) return Promise.resolve(fullIndex);
    if (!loadingAll) {
      loadingAll = Promise.all(CH.map((c) => load(c.slug))).then(() => {
        fullIndex = CH.map((c) => {
          const sections = [];
          let sec = { id: null, title: c.name, lines: [] };
          let hi = 0;
          texts[c.slug].split('\n').forEach((line) => {
            const m = line.match(HEAD_LINE);
            if (m && c.heads[hi]) {
              sections.push(sec);
              sec = { id: c.heads[hi][2], title: c.heads[hi][1], lines: [] };
              hi++;
            } else sec.lines.push(line);
          });
          sections.push(sec);
          return {
            slug: c.slug,
            sections: sections.map((s) => ({
              id: s.id,
              title: s.title,
              text: s.lines
                .join(' ')
                .replace(/<!--.*?-->|<br\s*\/?>/g, ' ')
                .replace(/[>*_|#`]|-{3,}|:?-{3,}:?/g, ' ')
                .replace(/[📏🎯]/gu, '')
                .replace(/\s+/g, ' ')
                .trim(),
            })),
          };
        });
        return fullIndex;
      });
    }
    return loadingAll;
  }

  function highlight(text, q) {
    const i = text.toLowerCase().indexOf(q);
    if (i < 0) return esc(text);
    return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length));
  }

  let selected = -1;
  let searchSeq = 0;

  async function runSearch() {
    const q = search.value.trim().toLowerCase();
    const seq = ++searchSeq;
    if (q.length < 2) {
      results.hidden = true;
      return;
    }
    // 1. Headings (instant, from the index)
    const heads = [];
    CH.forEach((c) =>
      c.heads.forEach((h) => {
        const t = h[1].toLowerCase();
        if (t.includes(q)) heads.push({ c, h, score: (t === q ? 0 : t.startsWith(q) ? 1 : 2) + h[0] * 0.01 });
      })
    );
    heads.sort((a, b) => a.score - b.score);
    const headHtml = heads
      .slice(0, 12)
      .map(
        ({ c, h }) =>
          `<a class="res" href="#/${c.slug}/${h[2]}"><span class="res-title">${highlight(h[1], q)}</span><span class="res-where">${esc(c.name)}</span></a>`
      )
      .join('');
    results.innerHTML =
      (headHtml ? `<div class="res-label">Sections</div>${headHtml}` : '') +
      '<div class="res-label">In the text</div><div class="res-text"><div class="res-empty">Searching…</div></div>';
    results.hidden = false;
    selected = -1;

    // 2. Full text (loads every chapter once)
    const all = await loadAll();
    if (seq !== searchSeq) return;
    const hits = [];
    const headIds = new Set(heads.slice(0, 12).map(({ c, h }) => c.slug + '/' + h[2]));
    for (const ch of all) {
      for (const s of ch.sections) {
        const i = s.text.toLowerCase().indexOf(q);
        if (i < 0 || headIds.has(ch.slug + '/' + s.id)) continue;
        const start = Math.max(0, i - 50);
        const snip = (start ? '…' : '') + s.text.slice(start, i + q.length + 80) + '…';
        hits.push({ slug: ch.slug, id: s.id, title: s.title, snip });
        if (hits.length >= 30) break;
      }
      if (hits.length >= 30) break;
    }
    const box = results.querySelector('.res-text');
    box.innerHTML = hits.length
      ? hits
          .map(
            (r) =>
              `<a class="res" href="#/${r.slug}${r.id ? '/' + r.id : ''}"><span class="res-title">${esc(r.title)}<span class="res-where"> · ${esc(bySlug[r.slug].name)}</span></span><span class="res-snip">${highlight(r.snip, q)}</span></a>`
          )
          .join('')
      : '<div class="res-empty">No other matches.</div>';
    if (!headHtml && !hits.length) results.innerHTML = '<div class="res-empty">Nothing found.</div>';
  }

  let searchTimer = 0;
  search.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(runSearch, 140);
  });
  search.addEventListener('focus', () => search.value.trim().length >= 2 && (results.hidden = false));
  search.addEventListener('keydown', (e) => {
    const items = [...results.querySelectorAll('a.res')];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!items.length) return;
      selected = (selected + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items.forEach((a, i) => a.classList.toggle('sel', i === selected));
      items[selected].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      const a = items[selected >= 0 ? selected : 0];
      if (a) {
        location.hash = a.getAttribute('href');
        results.hidden = true;
        search.blur();
      }
    } else if (e.key === 'Escape') {
      results.hidden = true;
      search.blur();
    }
  });
  results.addEventListener('click', (e) => {
    if (e.target.closest('a.res')) {
      results.hidden = true;
      // same hash: still jump
      const href = e.target.closest('a.res').getAttribute('href');
      if (href === location.hash) {
        e.preventDefault();
        route();
      }
    }
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.ref-search')) results.hidden = true;
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement !== search && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) {
      e.preventDefault();
      search.focus();
      search.select();
    }
  });

  /* ---------- Init ---------- */

  $('#refSourceVer').textContent = `${INDEX.source} @ ${INDEX.commit}`;
  $('#refNavToggle').addEventListener('click', () => nav.classList.toggle('show'));
  nav.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (a && a.getAttribute('href') === location.hash) {
      e.preventDefault();
      route();
    }
  });
  buildNav();
  window.addEventListener('hashchange', route);
  route();
})();
