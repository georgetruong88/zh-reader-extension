// Han Reader content script.
// Detects the Chinese word under the cursor (or selected by the user) and
// shows a popup with pinyin + English definitions from CC-CEDICT.
(function () {
  'use strict';

  var DEFAULTS = {
    enabled: true,
    mode: 'hover', // 'hover' | 'click'
    hoverDelay: 150,
    fontSize: 15
  };

  var settings = Object.assign({}, DEFAULTS);
  var dictReady = false;
  var savedWords = {}; // key (t|py) -> {t, s, py, defs, savedAt}

  var popupHost = null;
  var popupEl = null;
  var popupVisible = false;
  var pinned = false;
  var showTimer = null;
  var lastWord = null;
  var lastMouseX = Math.round(window.innerWidth / 2);
  var lastMouseY = Math.round(window.innerHeight / 2);

  var HOST_ID = 'han-reader-host';
  var TONE_COLORS = ['#666', '#e6483c', '#f0a500', '#3aa64d', '#4478d1', '#666'];

  var POPUP_CSS = [
    ':host { all: initial; }',
    '.popup {',
    '  position: fixed;',
    '  max-width: 340px;',
    '  min-width: 160px;',
    '  background: #1f2126;',
    '  color: #f2f2f2;',
    '  border-radius: 10px;',
    '  box-shadow: 0 8px 28px rgba(0,0,0,0.35), 0 0 0 1px rgba(255,255,255,0.06);',
    '  padding: 10px 12px;',
    '  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;',
    '  line-height: 1.4;',
    '  pointer-events: auto;',
    '  -webkit-user-select: text;',
    '  user-select: text;',
    '}',
    '.head { display: flex; align-items: baseline; gap: 8px; margin-bottom: 4px; }',
    '.word { font-size: 1.5em; font-weight: 600; }',
    '.entry { padding: 4px 0; }',
    '.pinyin { font-size: 0.95em; color: #ffd479; margin-bottom: 2px; display: flex; align-items: baseline; justify-content: space-between; }',
    '.forms { font-size: 0.85em; color: #9aa0a6; margin-bottom: 3px; }',
    '.forms .sep { margin: 0 4px; opacity: 0.5; }',
    '.defs { margin: 0; padding-left: 1.2em; font-size: 0.92em; }',
    '.defs li { margin-bottom: 1px; }',
    '.entry-sep { border: none; border-top: 1px solid rgba(255,255,255,0.12); margin: 6px 0; }',
    '.no-def { font-size: 0.9em; color: #9aa0a6; padding: 4px 0; }',
    '.footer { margin-top: 6px; font-size: 0.72em; color: #6b7078; text-align: right; }',
    '.seg-row { display: flex; gap: 8px; align-items: baseline; padding: 3px 0; border-bottom: 1px solid rgba(255,255,255,0.08); }',
    '.seg-row:last-of-type { border-bottom: none; }',
    '.seg-word { font-weight: 600; font-size: 1.1em; min-width: 1.6em; }',
    '.seg-py { color: #ffd479; font-size: 0.85em; }',
    '.seg-def { color: #d5d5d5; font-size: 0.85em; flex: 1; }',
    '.save-btn { background: none; border: none; cursor: pointer; font-size: 1.15em; line-height: 1; color: #6b7078; padding: 0 0 0 6px; flex: none; }',
    '.save-btn:hover { color: #ffd479; }',
    '.save-btn.saved { color: #ffd479; }'
  ].join('\n');

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---------- settings ----------

  function loadSettings() {
    return new Promise(function (resolve) {
      chrome.storage.local.get('hanReaderSettings', function (res) {
        settings = Object.assign({}, DEFAULTS, res && res.hanReaderSettings);
        resolve(settings);
      });
    });
  }

  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area !== 'local') return;
    if (changes.hanReaderSettings) {
      settings = Object.assign({}, DEFAULTS, changes.hanReaderSettings.newValue);
      if (!settings.enabled) hidePopup();
    }
    if (changes.hanReaderSavedWords) {
      savedWords = changes.hanReaderSavedWords.newValue || {};
    }
  });

  // ---------- saved words ----------

  function loadSavedWords() {
    return new Promise(function (resolve) {
      chrome.storage.local.get('hanReaderSavedWords', function (res) {
        savedWords = (res && res.hanReaderSavedWords) || {};
        resolve(savedWords);
      });
    });
  }

  function entryKey(e) {
    return e.t + '|' + e.py;
  }

  function isEntrySaved(e) {
    return !!savedWords[entryKey(e)];
  }

  function toggleSaveEntry(e, btn) {
    var key = entryKey(e);
    if (savedWords[key]) {
      delete savedWords[key];
    } else {
      savedWords[key] = { t: e.t, s: e.s, py: e.py, defs: e.defs, savedAt: Date.now() };
    }
    chrome.storage.local.set({ hanReaderSavedWords: savedWords });
    if (btn) {
      var nowSaved = isEntrySaved(e);
      btn.classList.toggle('saved', nowSaved);
      btn.textContent = nowSaved ? '★' : '☆';
      btn.title = nowSaved ? 'Remove from saved words' : 'Save word';
    }
  }

  function wireSaveButtons(entries, attr) {
    attr = attr || 'data-idx';
    var btns = popupEl.querySelectorAll('.save-btn');
    btns.forEach(function (btn) {
      var idx = parseInt(btn.getAttribute(attr), 10);
      var entry = entries[idx];
      if (!entry) return;
      btn.addEventListener('click', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        toggleSaveEntry(entry, btn);
      });
    });
  }

  // ---------- popup DOM ----------

  function ensurePopup() {
    if (popupHost) return;
    popupHost = document.createElement('div');
    popupHost.id = HOST_ID;
    Object.assign(popupHost.style, { position: 'fixed', top: '0', left: '0', zIndex: '2147483647' });
    document.documentElement.appendChild(popupHost);

    var shadow = popupHost.attachShadow({ mode: 'open' });
    var style = document.createElement('style');
    style.textContent = POPUP_CSS;
    shadow.appendChild(style);

    popupEl = document.createElement('div');
    popupEl.className = 'popup';
    popupEl.style.display = 'none';
    shadow.appendChild(popupEl);
  }

  function positionPopup(rect, x, y) {
    var margin = 8;
    var pw = popupEl.offsetWidth;
    var ph = popupEl.offsetHeight;
    var left = rect ? rect.left : x;
    var top = (rect ? rect.bottom : y) + margin;

    if (left + pw > window.innerWidth - margin) left = window.innerWidth - pw - margin;
    if (left < margin) left = margin;

    if (top + ph > window.innerHeight - margin) {
      var above = (rect ? rect.top : y) - ph - margin;
      top = above < margin ? margin : above;
    }
    popupEl.style.left = left + 'px';
    popupEl.style.top = top + 'px';
  }

  function toneClass(pyToken) {
    var t = HanPinyin.toneOf(pyToken);
    return TONE_COLORS[t] || TONE_COLORS[0];
  }

  function coloredPinyin(py) {
    return py.split(' ').map(function (tok) {
      if (!/[a-zA-Z]/.test(tok)) return escapeHtml(tok);
      return '<span style="color:' + toneClass(tok) + '">' + escapeHtml(HanPinyin.toAccented(tok)) + '</span>';
    }).join(' ');
  }

  function renderEntries(entries) {
    return entries.map(function (e, idx) {
      var defs = e.defs.slice(0, 8).map(function (d) {
        return '<li>' + escapeHtml(d) + '</li>';
      }).join('');
      var formsLine = '';
      if (e.t !== e.s) {
        formsLine = '<div class="forms"><span class="trad">' + escapeHtml(e.t) +
          '</span><span class="sep">·</span><span class="simp">' + escapeHtml(e.s) + '</span></div>';
      }
      var saved = isEntrySaved(e);
      var starBtn = '<button class="save-btn' + (saved ? ' saved' : '') + '" data-idx="' + idx +
        '" title="' + (saved ? 'Remove from saved words' : 'Save word') + '">' + (saved ? '★' : '☆') + '</button>';
      return '<div class="entry"><div class="pinyin"><span>' + coloredPinyin(e.py) + '</span>' + starBtn + '</div>' +
        formsLine + '<ol class="defs">' + defs + '</ol></div>';
    }).join('<hr class="entry-sep">');
  }

  function showPopup(found, x, y) {
    ensurePopup();
    var word = found.word, rect = found.rect;
    var shown = found.entries ? found.entries.slice(0, 6) : [];
    var body = '<div class="head"><span class="word">' + escapeHtml(word) + '</span></div>';
    body += shown.length ? renderEntries(shown) : '<div class="no-def">No dictionary entry found.</div>';
    body += '<div class="footer">CC-CEDICT</div>';

    popupEl.innerHTML = body;
    popupEl.style.fontSize = settings.fontSize + 'px';
    popupEl.style.display = 'block';
    positionPopup(rect, x, y);
    popupVisible = true;

    if (shown.length) wireSaveButtons(shown);
  }

  function showSegmentedPopup(segs, rect, x, y) {
    ensurePopup();
    var withEntries = [];
    var rows = segs.map(function (s) {
      if (!s.entries || !s.entries.length) {
        return HanDict.isCJK(s.word[0])
          ? '<div class="seg-row"><span class="seg-word">' + escapeHtml(s.word) + '</span><span class="seg-def">—</span></div>'
          : '';
      }
      var e = s.entries[0];
      withEntries.push(e);
      var saved = isEntrySaved(e);
      var starBtn = '<button class="save-btn' + (saved ? ' saved' : '') + '" data-row="' + (withEntries.length - 1) +
        '" title="' + (saved ? 'Remove from saved words' : 'Save word') + '">' + (saved ? '★' : '☆') + '</button>';
      return '<div class="seg-row"><span class="seg-word">' + escapeHtml(s.word) +
        '</span><span class="seg-py">' + coloredPinyin(e.py) + '</span>' +
        '<span class="seg-def">' + escapeHtml(e.defs[0]) + '</span>' + starBtn + '</div>';
    }).join('');
    popupEl.innerHTML = '<div class="head"><span class="word">' + escapeHtml(segs.map(function (s) { return s.word; }).join('')) +
      '</span></div>' + rows + '<div class="footer">CC-CEDICT</div>';
    popupEl.style.fontSize = settings.fontSize + 'px';
    popupEl.style.display = 'block';
    positionPopup(rect, x, y);
    popupVisible = true;

    if (withEntries.length) wireSaveButtons(withEntries, 'data-row');
  }

  function hidePopup() {
    if (popupEl) popupEl.style.display = 'none';
    popupVisible = false;
    pinned = false;
  }

  // ---------- word detection ----------

  function isIgnoredElement(el) {
    return !!(el && el.closest && el.closest('input, textarea, select, [contenteditable="true"], #' + HOST_ID));
  }

  function locateWordAt(x, y) {
    if (!dictReady) return null;
    var range = null;
    if (document.caretRangeFromPoint) {
      range = document.caretRangeFromPoint(x, y);
    } else if (document.caretPositionFromPoint) {
      var pos = document.caretPositionFromPoint(x, y);
      if (pos && pos.offsetNode) {
        range = document.createRange();
        range.setStart(pos.offsetNode, pos.offset);
      }
    }
    if (!range) return null;

    var node = range.startContainer;
    if (!node || node.nodeType !== Node.TEXT_NODE) return null;
    if (isIgnoredElement(node.parentElement)) return null;

    var data = node.data;
    var offset = range.startOffset;
    if (offset >= data.length) offset = data.length - 1;
    if (offset < 0) return null;

    var ch = data[offset];
    if (!HanDict.isCJK(ch)) return null;

    var windowText = data.slice(offset, offset + 40);
    var m = HanDict.longestMatchAt(windowText, 0);
    var word = m ? m.word : ch;
    var entries = m ? m.entries : null;

    var wordRange = document.createRange();
    wordRange.setStart(node, offset);
    wordRange.setEnd(node, Math.min(offset + word.length, data.length));
    var rect = wordRange.getBoundingClientRect();

    return { word: word, entries: entries, rect: rect };
  }

  // ---------- events ----------

  function scheduleHoverLookup(x, y) {
    clearTimeout(showTimer);
    var found = locateWordAt(x, y);
    if (!found) {
      if (!pinned) hidePopup();
      lastWord = null;
      return;
    }
    if (lastWord && lastWord.word === found.word && popupVisible) return;
    showTimer = setTimeout(function () {
      lastWord = found;
      showPopup(found, x, y);
    }, settings.hoverDelay);
  }

  var moveTicking = false;

  function onMouseMove(e) {
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    if (!settings.enabled || settings.mode !== 'hover' || pinned) return;
    if (moveTicking) return;
    moveTicking = true;
    requestAnimationFrame(function () {
      moveTicking = false;
      scheduleHoverLookup(lastMouseX, lastMouseY);
    });
  }

  function onClick(e) {
    if (!settings.enabled) return;
    if (e.target && e.target.id === HOST_ID) return;

    // A drag-selection also fires a trailing click at the release point;
    // let onMouseUp's phrase lookup own that case instead of overriding it
    // with a single-word lookup here.
    var sel = window.getSelection();
    if (sel && sel.toString().trim()) return;

    var found = locateWordAt(e.clientX, e.clientY);
    if (!found) {
      if (settings.mode === 'click') hidePopup();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    clearTimeout(showTimer);
    lastWord = found;
    showPopup(found, e.clientX, e.clientY);
    pinned = true;
  }

  function onMouseDownOutside(e) {
    if (!pinned || !popupVisible) return;
    if (e.target && e.target.id === HOST_ID) return;
    hidePopup();
  }

  function onKeyDown(e) {
    if (e.key === 'Escape' && popupVisible) hidePopup();
  }

  function doSelectionLookup(text, x, y, rect) {
    if (!dictReady || !text) return;
    text = text.trim();
    if (!text || text.length > 30 || !HanDict.isCJK(text[0])) return;

    var exact = HanDict.lookupExact(text);
    if (exact) {
      showPopup({ word: exact.word, entries: exact.entries, rect: rect }, x, y);
      pinned = true;
      return;
    }
    var segs = HanDict.segment(text).filter(function (s) { return HanDict.isCJK(s.word[0]); });
    if (segs.length) {
      showSegmentedPopup(segs, rect, x, y);
      pinned = true;
    }
  }

  function onMouseUp(e) {
    if (!settings.enabled) return;
    if (e.target && e.target.id === HOST_ID) return;
    setTimeout(function () {
      var sel = window.getSelection();
      var text = sel ? sel.toString() : '';
      if (!text || !text.trim()) return;
      var rect = null;
      try { rect = sel.getRangeAt(0).getBoundingClientRect(); } catch (err) { rect = null; }
      doSelectionLookup(text, e.clientX, e.clientY, rect);
    }, 0);
  }

  chrome.runtime.onMessage.addListener(function (msg) {
    if (msg && msg.type === 'hanReaderLookupSelection') {
      doSelectionLookup(msg.text, lastMouseX, lastMouseY, null);
    }
  });

  // ---------- init ----------

  function init() {
    document.addEventListener('mousemove', onMouseMove, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('mousedown', onMouseDownOutside, true);
    document.addEventListener('mouseup', onMouseUp, true);
    document.addEventListener('keydown', onKeyDown, true);

    loadSavedWords();
    loadSettings().then(function () {
      if (!settings.enabled) return;
      HanDict.load().then(function () { dictReady = true; });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
