'use strict';

var DEFAULTS = { enabled: true, mode: 'hover', hoverDelay: 150, fontSize: 15 };

var els = {
  enabled: document.getElementById('enabled'),
  mode: document.getElementById('mode'),
  hoverDelay: document.getElementById('hoverDelay'),
  hoverDelayVal: document.getElementById('hoverDelayVal'),
  fontSize: document.getElementById('fontSize'),
  fontSizeVal: document.getElementById('fontSizeVal')
};

function save(settings) {
  chrome.storage.local.set({ hanReaderSettings: settings });
}

function applyToUI(settings) {
  els.enabled.checked = !!settings.enabled;
  els.mode.value = settings.mode;
  els.hoverDelay.value = settings.hoverDelay;
  els.hoverDelayVal.textContent = settings.hoverDelay + ' ms';
  els.fontSize.value = settings.fontSize;
  els.fontSizeVal.textContent = settings.fontSize + ' px';
}

chrome.storage.local.get('hanReaderSettings', function (res) {
  var settings = Object.assign({}, DEFAULTS, res && res.hanReaderSettings);
  applyToUI(settings);

  els.enabled.addEventListener('change', function () {
    settings.enabled = els.enabled.checked;
    save(settings);
  });
  els.mode.addEventListener('change', function () {
    settings.mode = els.mode.value;
    save(settings);
  });
  els.hoverDelay.addEventListener('input', function () {
    settings.hoverDelay = parseInt(els.hoverDelay.value, 10);
    els.hoverDelayVal.textContent = settings.hoverDelay + ' ms';
    save(settings);
  });
  els.fontSize.addEventListener('input', function () {
    settings.fontSize = parseInt(els.fontSize.value, 10);
    els.fontSizeVal.textContent = settings.fontSize + ' px';
    save(settings);
  });
});

// ---------- saved words ----------

var savedEls = {
  count: document.getElementById('savedCount'),
  body: document.getElementById('savedBody'),
  table: document.getElementById('savedTable'),
  empty: document.getElementById('savedEmpty'),
  exportBtn: document.getElementById('exportCsv'),
  clearBtn: document.getElementById('clearSaved')
};

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function csvField(s) {
  s = String(s == null ? '' : s);
  return '"' + s.replace(/"/g, '""') + '"';
}

function getSavedWords(cb) {
  chrome.storage.local.get('hanReaderSavedWords', function (res) {
    cb((res && res.hanReaderSavedWords) || {});
  });
}

function renderSavedWords(words) {
  var keys = Object.keys(words).sort(function (a, b) {
    return (words[b].savedAt || 0) - (words[a].savedAt || 0);
  });

  savedEls.count.textContent = keys.length ? '(' + keys.length + ')' : '';
  savedEls.table.style.display = keys.length ? '' : 'none';
  savedEls.empty.style.display = keys.length ? 'none' : '';

  savedEls.body.innerHTML = keys.map(function (key) {
    var w = words[key];
    var wordText = w.t === w.s ? w.t : w.t + ' · ' + w.s;
    var py = typeof HanPinyin !== 'undefined' ? HanPinyin.toAccented(w.py) : w.py;
    var defs = (w.defs || []).slice(0, 3).join('; ');
    return '<tr data-key="' + escapeHtml(key) + '">' +
      '<td class="word-cell">' + escapeHtml(wordText) + '</td>' +
      '<td class="py-cell">' + escapeHtml(py) + '</td>' +
      '<td>' + escapeHtml(defs) + '</td>' +
      '<td><button class="del-btn" title="Remove">✕</button></td>' +
      '</tr>';
  }).join('');

  savedEls.body.querySelectorAll('.del-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var key = btn.closest('tr').dataset.key;
      getSavedWords(function (words) {
        delete words[key];
        chrome.storage.local.set({ hanReaderSavedWords: words }, function () {
          renderSavedWords(words);
        });
      });
    });
  });
}

savedEls.exportBtn.addEventListener('click', function () {
  getSavedWords(function (words) {
    var rows = [['Traditional', 'Simplified', 'Pinyin', 'Definitions', 'Saved']];
    Object.keys(words).forEach(function (key) {
      var w = words[key];
      rows.push([
        w.t,
        w.s,
        typeof HanPinyin !== 'undefined' ? HanPinyin.toAccented(w.py) : w.py,
        (w.defs || []).join('; '),
        w.savedAt ? new Date(w.savedAt).toISOString() : ''
      ]);
    });
    var csv = rows.map(function (r) { return r.map(csvField).join(','); }).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'han-reader-saved-words.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });
});

savedEls.clearBtn.addEventListener('click', function () {
  if (!confirm('Remove all saved words? This cannot be undone.')) return;
  chrome.storage.local.set({ hanReaderSavedWords: {} }, function () {
    renderSavedWords({});
  });
});

chrome.storage.onChanged.addListener(function (changes, area) {
  if (area === 'local' && changes.hanReaderSavedWords) {
    renderSavedWords(changes.hanReaderSavedWords.newValue || {});
  }
});

getSavedWords(renderSavedWords);
