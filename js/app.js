(function () {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const LS_DOCS = 'steelbinder.docs.v1';
  const LS_SET = 'steelbinder.settings.v1';
  const PAPER = {
    letter: { w: 816, h: 1056, css: 'letter' },
    a4: { w: 794, h: 1123, css: 'A4' },
  };
  const ZOOMS = [0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
  const PAGE_LINE = /^[ \t]*\\page[ \t]*$/;

  const editor = $('#editor');
  const hl = $('#hl');
  const pagesEl = $('#pages');
  const scroller = $('#previewScroll');
  const titleInput = $('#docTitle');
  const saveState = $('#saveState');

  /* ---------- Storage ---------- */

  function readJSON(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  let docs = readJSON(LS_DOCS, []);
  if (!Array.isArray(docs)) docs = [];
  const settings = Object.assign(
    { theme: 'steel', paper: 'letter', zoom: 0.8, split: 44, currentId: null },
    readJSON(LS_SET, {})
  );
  let current = null;

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const saveSettings = () => writeJSON(LS_SET, settings);

  // Hooks the optional cloud sync (js/cloud.js) attaches to.
  const hooks = { persist: null, remove: null };

  function persistDocs() {
    const ok = writeJSON(LS_DOCS, docs);
    saveState.textContent = ok ? 'Saved' : 'Save failed — storage full?';
    saveState.className = 'save-state' + (ok ? '' : ' error');
    if (ok && hooks.persist) hooks.persist();
    return ok;
  }

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), 1800);
  }

  /* ---------- Documents ---------- */

  function newDoc(content, title) {
    const doc = { id: uid(), title: title || 'Untitled', content: content || '', created: Date.now(), updated: Date.now() };
    docs.unshift(doc);
    persistDocs();
    openDoc(doc.id);
    return doc;
  }

  function openDoc(id) {
    const doc = docs.find((d) => d.id === id);
    if (!doc) return;
    current = doc;
    settings.currentId = id;
    saveSettings();
    editor.value = doc.content;
    titleInput.value = doc.title;
    document.title = `${doc.title} — Steel Brewery`;
    editor.scrollTop = 0;
    editor.setSelectionRange(0, 0);
    lastCursorPage = -1;
    pagesEl.innerHTML = '';
    updateHighlight();
    renderPreview();
    scroller.scrollTop = 0;
  }

  function deleteDoc(id) {
    const doc = docs.find((d) => d.id === id);
    if (!doc || !confirm(`Delete "${doc.title}"? This can't be undone.`)) return;
    docs = docs.filter((d) => d.id !== id);
    if (hooks.remove) hooks.remove(doc);
    persistDocs();
    if (current && current.id === id) {
      if (docs.length) openDoc(docs[0].id);
      else newDoc('', 'Untitled');
    }
    renderDocList();
  }

  function duplicateDoc(id) {
    const doc = docs.find((d) => d.id === id);
    if (doc) newDoc(doc.content, doc.title + ' (copy)');
    renderDocList();
  }

  /* ---------- Editor ---------- */

  let saveTimer = null;
  let renderTimer = null;

  function onEdit() {
    if (!current) return;
    current.content = editor.value;
    current.updated = Date.now();
    saveState.textContent = 'Unsaved…';
    saveState.className = 'save-state dirty';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persistDocs, 600);
    clearTimeout(renderTimer);
    renderTimer = setTimeout(renderPreview, 180);
    updateHighlight();
    updateCursor();
  }

  const escHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  function highlightLine(line) {
    const e = escHtml(line);
    if (PAGE_LINE.test(line)) return `<span class="h-page">${e}</span>`;
    if (/^\s*\\(column|toc|footer|nopagenum|v?space)\b/.test(line)) return `<span class="h-cmd">${e}</span>`;
    if (/^\s*:::\s*rule\b/i.test(line)) return e.replace(/^(\s*:::\s*rule)(.*)$/i, '<span class="h-block">$1</span><span class="h-ref">$2</span>');
    if (/^\s*:::/.test(line)) return `<span class="h-block">${e}</span>`;
    if (/^\s*#{1,6}\s/.test(line)) return `<span class="h-head">${e}</span>`;
    if (/^\s*(?:[-*+]\s+)?(≤\s*11|&lt;=\s*11|t[123]|12\s*[-–—]\s*16|17\s*\+)\s*:/i.test(e))
      return e.replace(/^(\s*(?:[-*+]\s+)?[^:]+:)/, '<span class="h-tier">$1</span>');
    if (/^\s*\|/.test(line)) return `<span class="h-table">${e}</span>`;
    if (/^\s*&lt;/.test(e)) return `<span class="h-html">${e}</span>`;
    let out = e;
    const field = out.match(/^(\s*(?:\*\*)?[A-Za-z0-9][A-Za-z0-9' +\-/()]{0,40}?(?:\*\*)?:(?:\*\*)?)(\s)/);
    if (field) out = `<span class="h-field">${field[1]}</span>` + out.slice(field[1].length);
    return out
      .replace(/(\*\*[^*\n]+?\*\*)/g, '<span class="h-strong">$1</span>')
      .replace(/(^|[^*])(\*[^*\s][^*\n]*?\*)(?!\*)/g, '$1<span class="h-em">$2</span>')
      .replace(/\[\[[^[\]\n]+?\]\]/g, (m) => `<span class="h-ref">${m}</span>`);
  }

  function updateHighlight() {
    hl.innerHTML = editor.value.split('\n').map(highlightLine).join('\n') + '\n\u200b';
    hl.scrollTop = editor.scrollTop;
  }

  function cursorPage() {
    const upto = editor.value.slice(0, editor.selectionStart);
    const m = upto.match(/^[ \t]*\\page[ \t]*$/gm);
    // A cursor sitting at the end of a "\page" line still belongs to the previous page
    return m ? m.length : 0;
  }

  let lastCursorPage = -1;
  function updateCursor() {
    const p = cursorPage();
    $('#cursorInfo').textContent = `Page ${p + 1}`;
    if (p !== lastCursorPage) {
      lastCursorPage = p;
      scrollToPage(p);
    }
  }

  function scrollToPage(i, smooth = true) {
    const el = pagesEl.children[i];
    if (!el) return;
    const top = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 16;
    scroller.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' });
  }

  function replaceSelection(text, selStartOffset, selEndOffset) {
    editor.focus();
    const start = editor.selectionStart;
    // execCommand keeps the browser's undo stack intact
    let ok = false;
    try {
      ok = document.execCommand('insertText', false, text);
    } catch (e) {
      ok = false;
    }
    if (!ok) {
      editor.setRangeText(text, editor.selectionStart, editor.selectionEnd, 'end');
      onEdit();
    }
    if (selStartOffset != null) editor.setSelectionRange(start + selStartOffset, start + (selEndOffset ?? selStartOffset));
  }

  function insertBlock(text) {
    const v = editor.value;
    const s = editor.selectionStart;
    const before = v.slice(0, s);
    let pre = '';
    if (before.length) {
      if (!before.endsWith('\n')) pre = '\n\n';
      else if (!before.endsWith('\n\n') && !/\\(page|column)\s*\n$/.test(before)) pre = '\n';
    }
    let body = text.endsWith('\n') ? text : text + '\n';
    const after = v.slice(editor.selectionEnd);
    if (after.length && !after.startsWith('\n')) body += '\n';
    editor.setSelectionRange(s, editor.selectionEnd);
    replaceSelection(pre + body);
  }

  function wrapSelection(left, right, placeholder) {
    const s = editor.selectionStart;
    const e = editor.selectionEnd;
    const sel = editor.value.slice(s, e) || placeholder;
    replaceSelection(left + sel + right, left.length, left.length + sel.length);
  }

  editor.addEventListener('input', onEdit);
  // Typing "[[" opens the rule picker
  editor.addEventListener('input', (e) => {
    if (e.data !== '[' || !window.SteelbinderRules) return;
    const p = editor.selectionStart;
    if (editor.value.slice(p - 2, p) === '[[' && editor.value[p - 3] !== '[') openRulePicker('link', true);
  });
  editor.addEventListener('scroll', () => {
    hl.scrollTop = editor.scrollTop;
  });
  ['click', 'keyup'].forEach((ev) => editor.addEventListener(ev, updateCursor));

  editor.addEventListener('keydown', (e) => {
    const mod = e.metaKey || e.ctrlKey;
    if (e.key === 'Tab' && !mod && !e.altKey) {
      e.preventDefault();
      replaceSelection('  ');
    } else if (mod && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      wrapSelection('**', '**', 'bold');
    } else if (mod && e.key.toLowerCase() === 'i') {
      e.preventDefault();
      wrapSelection('*', '*', 'italic');
    } else if (mod && e.key === 'Enter') {
      e.preventDefault();
      insertBlock('\\page\n');
    }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      clearTimeout(saveTimer);
      if (persistDocs()) toast('Saved');
    }
  });

  titleInput.addEventListener('input', () => {
    if (!current) return;
    current.title = titleInput.value.trim() || 'Untitled';
    current.updated = Date.now();
    document.title = `${current.title} — Steel Brewery`;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persistDocs, 400);
  });

  /* ---------- Toolbar ---------- */

  function buildToolbar() {
    const bar = $('#editorToolbar');
    const quick = [
      { label: 'B', title: 'Bold (Ctrl/⌘ B)', run: () => wrapSelection('**', '**', 'bold'), style: 'font-weight:800' },
      { label: 'I', title: 'Italic (Ctrl/⌘ I)', run: () => wrapSelection('*', '*', 'italic'), style: 'font-style:italic' },
      { label: 'H1', title: 'Heading 1', run: () => insertBlock('# Heading\n') },
      { label: 'H2', title: 'Heading 2', run: () => insertBlock('## Heading\n') },
      { label: 'H3', title: 'Heading 3', run: () => insertBlock('### Heading\n') },
    ];
    quick.forEach((q) => {
      const b = document.createElement('button');
      b.className = 'tb-btn';
      b.textContent = q.label;
      b.title = q.title;
      if (q.style) b.style.cssText = q.style;
      b.addEventListener('click', q.run);
      bar.appendChild(b);
    });
    bar.appendChild(Object.assign(document.createElement('span'), { className: 'tb-sep' }));

    window.SteelbinderSnippets.forEach((group) => {
      const wrap = document.createElement('div');
      wrap.className = 'menu-wrap';
      const btn = document.createElement('button');
      btn.className = 'tb-btn';
      btn.innerHTML = `${group.label}<span class="caret">▼</span>`;
      const menu = document.createElement('div');
      menu.className = 'menu';
      group.items.forEach((item) => {
        if (item.section) {
          menu.appendChild(Object.assign(document.createElement('div'), { className: 'menu-label', textContent: item.section }));
          return;
        }
        const mi = document.createElement('button');
        mi.innerHTML = `<span></span><small></small>`;
        mi.firstChild.textContent = item.label;
        mi.lastChild.textContent = item.hint || '';
        mi.addEventListener('click', () => {
          closeMenus();
          if (item.action === 'rule-link' || item.action === 'rule-embed') openRulePicker(item.action === 'rule-embed' ? 'embed' : 'link');
          else insertBlock(item.text);
        });
        menu.appendChild(mi);
      });
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = !menu.classList.contains('open');
        closeMenus();
        if (open) {
          menu.classList.add('open');
          btn.classList.add('open');
        }
      });
      wrap.append(btn, menu);
      bar.appendChild(wrap);
    });

    bar.appendChild(Object.assign(document.createElement('span'), { className: 'tb-sep' }));
    const pb = document.createElement('button');
    pb.className = 'tb-btn';
    pb.textContent = '⤓ Page';
    pb.title = 'Insert page break (Ctrl/⌘ Enter)';
    pb.addEventListener('click', () => insertBlock('\\page\n'));
    const cb = document.createElement('button');
    cb.className = 'tb-btn';
    cb.textContent = '⇥ Column';
    cb.title = 'Insert column break';
    cb.addEventListener('click', () => insertBlock('\\column\n'));
    bar.append(pb, cb);
  }

  function closeMenus() {
    document.querySelectorAll('.menu.open, .tb-btn.open').forEach((el) => el.classList.remove('open'));
  }
  document.addEventListener('click', closeMenus);
  document.addEventListener('keydown', (e) => e.key === 'Escape' && closeMenus());

  /* ---------- Preview ---------- */

  function makePage() {
    const page = document.createElement('div');
    page.className = 'page';
    page.innerHTML =
      '<div class="page-art"></div><div class="page-content"></div><div class="page-tab"><span></span></div>' +
      '<div class="page-footer"><span class="footer-text"></span><span class="page-num"></span></div>' +
      '<div class="overflow-flag">Content overflows this page</div>';
    return page;
  }

  function renderPreview() {
    const pages = window.Steelbinder.render(editor.value);
    pages.forEach((p, i) => {
      let el = pagesEl.children[i];
      if (!el) {
        el = makePage();
        pagesEl.appendChild(el);
      }
      const key = [p.html, p.art, p.classes, p.contentBottom, p.footer, p.tab, p.noNum].join('\u0000');
      if (el._key !== key) {
        el._key = key;
        const content = el.querySelector('.page-content');
        content.innerHTML = p.html;
        content.style.bottom = p.contentBottom || '';
        el.querySelector('.page-art').innerHTML = p.art;
        el.querySelector('.footer-text').innerHTML = p.footer;
        el.querySelector('.page-tab span').textContent = p.tab;
        el.className = ['page', p.classes, p.noNum ? 'no-num' : '', p.tab ? 'has-tab' : ''].filter(Boolean).join(' ');
      }
      el.querySelector('.page-num').textContent = String(p.number);
      el.dataset.page = String(i);
    });
    while (pagesEl.children.length > pages.length) pagesEl.lastElementChild.remove();
    $('#pageCount').textContent = `${pages.length} page${pages.length === 1 ? '' : 's'}`;
    const words = (editor.value.match(/[A-Za-z0-9’']+/g) || []).length;
    $('#wordCount').textContent = `${words.toLocaleString()} words`;
    buildToc();
    requestAnimationFrame(checkOverflow);
  }

  const slugify = (t) =>
    t
      .toLowerCase()
      .replace(/[’']/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'section';

  function buildToc() {
    const tocs = pagesEl.querySelectorAll('.toc');
    const entries = [];
    const used = new Map();
    [...pagesEl.children].forEach((page, pi) => {
      page.querySelectorAll('.page-content :is(h1, h2, h3, h4, h5, h6)').forEach((h) => {
        // Slug ids let you cross-reference sections with [text](#slug)
        const base = slugify(h.textContent);
        const n = used.get(base) || 0;
        used.set(base, n + 1);
        h.id = n ? `${base}-${n + 1}` : base;
        if (!/^H[12]$/.test(h.tagName)) return;
        if (h.closest('.title-page, .cover, .statblock, .feature-group, .note, .sidebar, .box, .table-block, .figure')) return;
        if (/^(table of )?contents$/i.test(h.textContent.trim())) return;
        entries.push({ id: h.id, text: h.textContent, level: h.tagName === 'H1' ? 1 : 2, page: pi + 1 });
      });
    });
    if (!tocs.length) return;
    const ul = document.createElement('ul');
    entries.forEach((en) => {
      const li = document.createElement('li');
      li.className = 'lvl' + en.level;
      const a = document.createElement('a');
      a.href = '#' + en.id;
      a.innerHTML = '<span class="t"></span><span class="dots"></span><span class="n"></span>';
      a.querySelector('.t').textContent = en.text;
      a.querySelector('.n').textContent = en.page;
      li.appendChild(a);
      ul.appendChild(li);
    });
    tocs.forEach((t) => {
      t.innerHTML = entries.length ? ul.outerHTML : '<p class="toc-empty">Add # and ## headings to fill the table of contents.</p>';
    });
  }

  function checkOverflow() {
    let bad = [];
    [...pagesEl.children].forEach((page, i) => {
      const c = page.querySelector('.page-content');
      if (page.classList.contains('cover-page')) return page.classList.remove('overflowing');
      const over = c.scrollWidth > c.clientWidth + 2 || c.scrollHeight > c.clientHeight + 2;
      page.classList.toggle('overflowing', over);
      if (over) bad.push(i + 1);
    });
    const info = $('#overflowInfo');
    info.hidden = !bad.length;
    info.textContent = bad.length ? `Overflow on page ${bad.join(', ')}` : '';
    info.onclick = () => bad.length && scrollToPage(bad[0] - 1);
  }

  // Images finishing loading can change layout
  pagesEl.addEventListener('load', () => requestAnimationFrame(checkOverflow), true);
  document.fonts && document.fonts.ready.then(() => checkOverflow());

  pagesEl.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    e.preventDefault();
    const target = document.getElementById(decodeURIComponent(a.getAttribute('href').slice(1)));
    if (target) {
      const top = target.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 24;
      scroller.scrollTo({ top, behavior: 'smooth' });
    }
  });

  // Double-click a page to jump to its source
  pagesEl.addEventListener('dblclick', (e) => {
    const page = e.target.closest('.page');
    if (!page) return;
    const idx = +page.dataset.page;
    const lines = editor.value.split('\n');
    let count = 0;
    let pos = 0;
    for (let i = 0; i < lines.length && count < idx; i++) {
      pos += lines[i].length + 1;
      if (PAGE_LINE.test(lines[i])) count++;
    }
    editor.focus();
    editor.setSelectionRange(pos, pos);
    const marks = hl.querySelectorAll('.h-page');
    const mark = idx > 0 ? marks[idx - 1] : null;
    editor.scrollTop = mark ? mark.offsetTop - 24 : 0;
    lastCursorPage = idx;
    $('#cursorInfo').textContent = `Page ${idx + 1}`;
  });

  /* ---------- Theme / paper / zoom ---------- */

  function applyTheme() {
    pagesEl.className = 'theme-' + settings.theme;
    $('#themeSelect').value = settings.theme;
  }

  function applyPaper() {
    const p = PAPER[settings.paper] || PAPER.letter;
    pagesEl.style.setProperty('--page-w', p.w + 'px');
    pagesEl.style.setProperty('--page-h', p.h + 'px');
    $('#pageSizeStyle').textContent = `@page { size: ${p.css}; margin: 0; }`;
    $('#paperSelect').value = settings.paper;
    requestAnimationFrame(checkOverflow);
  }

  function applyZoom() {
    pagesEl.style.zoom = settings.zoom;
    $('#zoomLabel').textContent = Math.round(settings.zoom * 100) + '%';
  }

  function stepZoom(dir) {
    const z = settings.zoom;
    const next = dir > 0 ? ZOOMS.find((v) => v > z + 0.001) : [...ZOOMS].reverse().find((v) => v < z - 0.001);
    if (next) {
      settings.zoom = next;
      applyZoom();
      saveSettings();
    }
  }

  function fitZoom() {
    const p = PAPER[settings.paper] || PAPER.letter;
    const avail = scroller.clientWidth - 48;
    settings.zoom = Math.max(0.3, Math.min(2, Math.floor((avail / p.w) * 100) / 100));
    applyZoom();
    saveSettings();
  }

  $('#themeSelect').addEventListener('change', (e) => {
    settings.theme = e.target.value;
    applyTheme();
    saveSettings();
  });
  $('#paperSelect').addEventListener('change', (e) => {
    settings.paper = e.target.value;
    applyPaper();
    saveSettings();
  });
  $('#zoomIn').addEventListener('click', () => stepZoom(1));
  $('#zoomOut').addEventListener('click', () => stepZoom(-1));
  $('#zoomLabel').addEventListener('click', fitZoom);
  scroller.addEventListener(
    'wheel',
    (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      stepZoom(e.deltaY < 0 ? 1 : -1);
    },
    { passive: false }
  );

  /* ---------- Split divider ---------- */

  function applySplit() {
    $('#workspace').style.gridTemplateColumns = `${settings.split}% 6px 1fr`;
  }
  (function () {
    const divider = $('#divider');
    const ws = $('#workspace');
    divider.addEventListener('pointerdown', (e) => {
      divider.setPointerCapture(e.pointerId);
      divider.classList.add('dragging');
      const move = (ev) => {
        const r = ws.getBoundingClientRect();
        settings.split = Math.min(75, Math.max(20, ((ev.clientX - r.left) / r.width) * 100));
        applySplit();
      };
      const up = () => {
        divider.classList.remove('dragging');
        divider.removeEventListener('pointermove', move);
        divider.removeEventListener('pointerup', up);
        saveSettings();
      };
      divider.addEventListener('pointermove', move);
      divider.addEventListener('pointerup', up);
    });
  })();

  /* ---------- Dialogs ---------- */

  function renderDocList() {
    const list = $('#docList');
    list.innerHTML = '';
    [...docs]
      .sort((a, b) => b.updated - a.updated)
      .forEach((d) => {
        const li = document.createElement('li');
        if (current && d.id === current.id) li.className = 'current';
        li.innerHTML =
          '<div class="doc-meta"><div class="doc-name"></div><div class="doc-date"></div></div>' +
          '<button class="btn" data-act="dup">Duplicate</button><button class="btn danger" data-act="del">Delete</button>';
        li.querySelector('.doc-name').textContent = d.title;
        const pages = (d.content.match(/^[ \t]*\\page[ \t]*$/gm) || []).length + 1;
        li.querySelector('.doc-date').textContent = `${pages} page${pages === 1 ? '' : 's'} · edited ${new Date(d.updated).toLocaleString()}`;
        li.querySelector('.doc-meta').addEventListener('click', () => {
          openDoc(d.id);
          $('#docsDialog').close();
        });
        li.querySelector('[data-act=dup]').addEventListener('click', () => duplicateDoc(d.id));
        li.querySelector('[data-act=del]').addEventListener('click', () => deleteDoc(d.id));
        list.appendChild(li);
      });
  }

  document.querySelectorAll('dialog').forEach((dlg) => {
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg || e.target.closest('[data-close]')) dlg.close();
    });
  });

  $('#btnDocs').addEventListener('click', () => {
    renderDocList();
    $('#docsDialog').showModal();
  });
  $('#btnLoadExample').addEventListener('click', () => {
    newDoc(window.SteelbinderSample, 'The Ashen Vault');
    $('#docsDialog').close();
    toast('Example document created');
  });
  $('#btnNew').addEventListener('click', () => {
    newDoc('# New Document\n\nStart writing here.\n', 'Untitled');
    titleInput.focus();
    titleInput.select();
  });
  $('#btnHelp').addEventListener('click', () => $('#helpDialog').showModal());
  $('#btnPrint').addEventListener('click', () => {
    renderPreview();
    requestAnimationFrame(() => window.print());
  });

  function downloadText(text, filename, type) {
    const blob = new Blob([text], { type: `${type};charset=utf-8` });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const safeName = () => (current && current.title ? current.title : 'document').replace(/[\\/:*?"<>|]+/g, '_');

  function openCodexMonsters() {
    const r = window.SteelbinderExport.toCodexMonsters(editor.value);
    $('#codexText').value = r.text.trim() ? r.text : '';
    $('#codexSummary').textContent = r.monsterCount || r.maliceCount
      ? `${r.monsterCount} monster${r.monsterCount === 1 ? '' : 's'} and ${r.maliceCount} Malice group${r.maliceCount === 1 ? '' : 's'} ready.`
      : 'No :::statblock or :::malice blocks found in this document.';
    const ul = $('#codexWarnings');
    ul.innerHTML = '';
    r.warnings.forEach((w) => ul.appendChild(Object.assign(document.createElement('li'), { textContent: w })));
    $('#codexDialog').showModal();
  }

  $('#codexCopy').addEventListener('click', async () => {
    const text = $('#codexText').value;
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      $('#codexText').select();
      document.execCommand('copy');
    }
    toast('Copied — paste it into the Codex importer');
  });
  $('#codexDownload').addEventListener('click', () => downloadText($('#codexText').value, `${safeName()} - Codex monsters.txt`, 'text/plain'));

  const exportMenu = $('#exportMenu');
  $('#btnExport').addEventListener('click', (e) => {
    e.stopPropagation();
    const open = !exportMenu.classList.contains('open');
    closeMenus();
    if (open) exportMenu.classList.add('open');
  });
  exportMenu.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-export]');
    if (!b || !current) return;
    closeMenus();
    const kind = b.dataset.export;
    if (kind === 'md') downloadText(current.content, `${safeName()}.md`, 'text/markdown');
    else if (kind === 'codex-md') {
      await ensureRules();
      downloadText(window.SteelbinderExport.toCodexMarkdown(editor.value), `${safeName()} (Codex).md`, 'text/markdown');
      if (/!\[[^\]]*\]\((?!https?:)/.test(editor.value)) toast('Note: images with local paths won\'t show in the Codex');
    } else if (kind === 'codex-monsters') openCodexMonsters();
  });

  $('#btnImport').addEventListener('click', () => $('#fileInput').click());
  $('#fileInput').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const text = await file.text();
    newDoc(text, file.name.replace(/\.(md|markdown|txt)$/i, ''));
    e.target.value = '';
    toast(`Imported ${file.name}`);
  });

  /* ---------- Rules: picker, previews ---------- */

  const Rules = window.SteelbinderRules;

  function ensureRules() {
    return Rules ? Rules.ensureFor(editor.value).catch(() => {}) : Promise.resolve();
  }

  // Re-render when an embedded rule's chapter finishes loading
  if (Rules) {
    let t = 0;
    Rules.onLoad(() => {
      clearTimeout(t);
      t = setTimeout(renderPreview, 30);
    });
  }

  const escText = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  // "Combat › Maneuvers": chapter plus the nearest parent headings
  function ruleWhere(e, depth) {
    const parents = e.parents.filter((p) => p.toLowerCase() !== e.c.name.toLowerCase());
    return [e.c.name, ...parents.slice(-depth)].join(' › ');
  }

  // Render a rules section (as in the reference) into an element
  function fillRulePreview(el, entry) {
    if (!entry) {
      el.innerHTML = '';
      return;
    }
    const draw = () => {
      const raw = Rules.sectionRaw(entry);
      if (raw == null) return false;
      let html = DOMPurify.sanitize(marked.parse(raw.replace(/^<!--.*-->$/gm, ''), { gfm: true }));
      el.innerHTML =
        `<div class="rp-where">${escText(Rules.book)} · ${escText(ruleWhere(entry, 2))}</div>` +
        html;
      el.querySelectorAll('a[href^="#/"]').forEach((a) => {
        a.href = 'reference.html' + a.getAttribute('href');
        a.target = '_blank';
        a.rel = 'noopener';
      });
      el.querySelectorAll('blockquote').forEach((bq) => {
        if (bq.firstElementChild && bq.firstElementChild.tagName === 'H6' && bq.querySelector('table')) bq.classList.add('rp-ability');
      });
      return true;
    };
    if (!draw()) {
      el.innerHTML = '<div class="rp-where">Loading…</div>';
      el._entry = entry;
      Rules.load(entry.c.slug).then(() => el._entry === entry && draw());
    }
    el._entry = entry;
  }

  const ruleDlg = $('#ruleDialog');
  const ruleQuery = $('#ruleQuery');
  const ruleList = $('#ruleList');
  const rulePrev = $('#rulePreview');
  let ruleMode = 'link';
  let ruleFromBrackets = false;
  let ruleItems = [];
  let ruleSel = 0;
  let ruleSavedSel = [0, 0];

  function openRulePicker(mode, fromBrackets) {
    if (!Rules) return;
    ruleMode = mode;
    ruleFromBrackets = !!fromBrackets;
    ruleSavedSel = [editor.selectionStart, editor.selectionEnd];
    const sel = editor.value.slice(editor.selectionStart, editor.selectionEnd).trim();
    ruleQuery.value = sel && sel.length < 60 && !/\n/.test(sel) ? sel : '';
    setRuleMode(mode);
    renderRuleList();
    ruleDlg.showModal();
    ruleQuery.focus();
    ruleQuery.select();
  }

  function setRuleMode(mode) {
    ruleMode = mode;
    ruleDlg.querySelectorAll('[data-rule-mode]').forEach((b) => b.classList.toggle('active', b.dataset.ruleMode === mode));
    $('#ruleInsert').textContent = mode === 'embed' ? 'Embed rule text' : 'Insert link';
  }

  function renderRuleList() {
    const q = ruleQuery.value.trim();
    ruleItems = q ? Rules.search(q, 60) : [];
    ruleSel = 0;
    if (!q) {
      ruleList.innerHTML = '<li class="rule-hint">Type to search every heading in the rules: conditions, abilities, skills, kits, treasures…</li>';
      fillRulePreview(rulePrev, null);
      return;
    }
    if (!ruleItems.length) {
      ruleList.innerHTML = '<li class="rule-hint">No rules match.</li>';
      fillRulePreview(rulePrev, null);
      return;
    }
    ruleList.innerHTML = ruleItems
      .map(
        (e, i) =>
          `<li data-i="${i}"><span class="rl-name">${escText(e.h[1])}</span><span class="rl-where">${escText(ruleWhere(e, 1))}</span></li>`
      )
      .join('');
    markRuleSel();
  }

  function markRuleSel() {
    [...ruleList.children].forEach((li, i) => li.classList.toggle('sel', i === ruleSel));
    const li = ruleList.children[ruleSel];
    if (li) li.scrollIntoView({ block: 'nearest' });
    fillRulePreview(rulePrev, ruleItems[ruleSel]);
  }

  function insertRule() {
    const entry = ruleItems[ruleSel];
    if (!entry) return;
    const ref = Rules.refFor(entry);
    ruleDlg.close();
    editor.focus();
    let [s, e] = ruleSavedSel;
    if (ruleFromBrackets && editor.value.slice(s - 2, s) === '[[') s -= 2;
    editor.setSelectionRange(s, e);
    if (ruleMode === 'embed') {
      insertBlock(`:::rule ${ref}\n:::\n`);
    } else {
      const sel = editor.value.slice(s, e).replace(/^\[\[/, '').trim();
      const label = sel && sel !== ref && !/\n/.test(sel) && sel.toLowerCase() !== entry.h[1].toLowerCase() ? `|${sel}` : '';
      replaceSelection(`[[${ref}${label}]]`);
    }
    if (Rules && !Rules.isLoaded(entry)) Rules.load(entry.c.slug);
  }

  if (Rules) {
    ruleQuery.addEventListener('input', renderRuleList);
    ruleQuery.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!ruleItems.length) return;
        ruleSel = (ruleSel + (e.key === 'ArrowDown' ? 1 : -1) + ruleItems.length) % ruleItems.length;
        markRuleSel();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        insertRule();
      }
    });
    ruleList.addEventListener('click', (e) => {
      const li = e.target.closest('li[data-i]');
      if (!li) return;
      ruleSel = +li.dataset.i;
      markRuleSel();
    });
    ruleList.addEventListener('dblclick', (e) => e.target.closest('li[data-i]') && insertRule());
    $('#ruleInsert').addEventListener('click', insertRule);
    ruleDlg.querySelectorAll('[data-rule-mode]').forEach((b) => b.addEventListener('click', () => setRuleMode(b.dataset.ruleMode)));
    ruleDlg.addEventListener('close', () => {
      if (document.activeElement !== editor) editor.focus();
    });
  }

  // Hover a rule link in the preview to read the rule
  const pop = $('#rulePop');
  let popTimer = 0;
  let popFor = null;
  function hidePop() {
    clearTimeout(popTimer);
    pop.hidden = true;
    popFor = null;
  }
  if (Rules) {
    pagesEl.addEventListener('mouseover', (e) => {
      const a = e.target.closest('a.rule-ref[data-rule]');
      if (!a || a === popFor) return;
      clearTimeout(popTimer);
      popTimer = setTimeout(() => {
        const entry = Rules.resolve(a.dataset.rule);
        if (!entry) return;
        popFor = a;
        fillRulePreview($('#rulePopBody'), entry);
        $('#rulePopOpen').href = Rules.url(entry);
        pop.hidden = false;
        const r = a.getBoundingClientRect();
        const w = pop.offsetWidth;
        const h = pop.offsetHeight;
        let left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8);
        let top = r.bottom + 6;
        if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
        pop.style.left = left + 'px';
        pop.style.top = top + 'px';
      }, 250);
    });
    pagesEl.addEventListener('mouseout', (e) => {
      const a = e.target.closest('a.rule-ref');
      if (!a || (e.relatedTarget && (a.contains(e.relatedTarget) || pop.contains(e.relatedTarget)))) return;
      clearTimeout(popTimer);
      popTimer = setTimeout(() => {
        if (!pop.matches(':hover')) hidePop();
      }, 200);
    });
    pop.addEventListener('mouseleave', () => {
      popTimer = setTimeout(hidePop, 200);
    });
    pop.addEventListener('mouseenter', () => clearTimeout(popTimer));
    scroller.addEventListener('scroll', hidePop);
  }

  /* ---------- Init ---------- */

  buildToolbar();
  applyTheme();
  applyPaper();
  applyZoom();
  applySplit();

  if (!docs.length) newDoc(window.SteelbinderSample, 'The Ashen Vault');
  else openDoc(docs.some((d) => d.id === settings.currentId) ? settings.currentId : docs[0].id);

  window.addEventListener('beforeunload', () => {
    clearTimeout(saveTimer);
    persistDocs();
  });

  /* ---------- API for cloud sync ---------- */

  window.SteelbinderApp = {
    hooks,
    toast,
    getDocs: () => docs,
    isUntouchedSample: (d) => d.content === window.SteelbinderSample,
    /** Flush any pending local save so the cloud sees the latest text. */
    flush() {
      clearTimeout(saveTimer);
      writeJSON(LS_DOCS, docs);
    },
    /**
     * Apply changes pulled from the cloud.
     * upserts: [{id,title,content,created,updated}], removes: [id], renames: [{from,to,title}]
     */
    applyRemote({ upserts = [], removes = [], renames = [] }) {
      let reloadCurrent = false;
      renames.forEach(({ from, to, title }) => {
        const d = docs.find((x) => x.id === from);
        if (!d) return;
        d.id = to;
        d.title = title;
        if (current === d) {
          settings.currentId = to;
          titleInput.value = title;
          document.title = `${title} — Steel Brewery`;
        }
      });
      upserts.forEach((r) => {
        const d = docs.find((x) => x.id === r.id);
        if (d) {
          Object.assign(d, r);
          if (current === d) reloadCurrent = true;
        } else docs.push(Object.assign({}, r));
      });
      if (removes.length) {
        const gone = new Set(removes);
        docs = docs.filter((d) => !gone.has(d.id));
      }
      writeJSON(LS_DOCS, docs);
      saveSettings();
      if (!docs.length) newDoc('', 'Untitled');
      else if (!current || !docs.includes(current)) {
        openDoc(docs.some((d) => d.id === settings.currentId) ? settings.currentId : docs[0].id);
      } else if (reloadCurrent && editor.value !== current.content) {
        const sel = [editor.selectionStart, editor.selectionEnd];
        const top = editor.scrollTop;
        editor.value = current.content;
        titleInput.value = current.title;
        document.title = `${current.title} — Steel Brewery`;
        editor.setSelectionRange(Math.min(sel[0], editor.value.length), Math.min(sel[1], editor.value.length));
        editor.scrollTop = top;
        updateHighlight();
        renderPreview();
      } else if (reloadCurrent) {
        titleInput.value = current.title;
      }
      if ($('#docsDialog').open) renderDocList();
    },
    /** Replace every local document (used when signing out and clearing the browser). */
    clearAll() {
      docs = [];
      current = null;
      writeJSON(LS_DOCS, docs);
      newDoc(window.SteelbinderSample, 'The Ashen Vault');
      if ($('#docsDialog').open) renderDocList();
    },
  };
})();
