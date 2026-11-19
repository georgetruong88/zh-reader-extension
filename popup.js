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
  els.hoverDelay.value = settings.hoverDelay;
  els.hoverDelayVal.textContent = settings.hoverDelay + ' ms';
  els.fontSize.value = settings.fontSize;
  els.fontSizeVal.textContent = settings.fontSize + ' px';
  Array.prototype.forEach.call(els.mode.querySelectorAll('button'), function (btn) {
    btn.classList.toggle('active', btn.dataset.mode === settings.mode);
  });
}

chrome.storage.local.get('hanReaderSettings', function (res) {
  var settings = Object.assign({}, DEFAULTS, res && res.hanReaderSettings);
  applyToUI(settings);

  els.enabled.addEventListener('change', function () {
    settings.enabled = els.enabled.checked;
    save(settings);
  });

  Array.prototype.forEach.call(els.mode.querySelectorAll('button'), function (btn) {
    btn.addEventListener('click', function () {
      settings.mode = btn.dataset.mode;
      applyToUI(settings);
      save(settings);
    });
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

chrome.storage.local.get('hanReaderSavedWords', function (res) {
  var words = (res && res.hanReaderSavedWords) || {};
  document.getElementById('savedCount').textContent = Object.keys(words).length;
});
