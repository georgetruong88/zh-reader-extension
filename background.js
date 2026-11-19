'use strict';

var DEFAULT_SETTINGS = {
  enabled: true,
  mode: 'hover',
  hoverDelay: 150,
  fontSize: 15
};

function updateBadge() {
  chrome.storage.local.get('hanReaderSavedWords', function (res) {
    var words = (res && res.hanReaderSavedWords) || {};
    var count = Object.keys(words).length;
    chrome.action.setBadgeText({ text: count > 0 ? String(count) : '' });
    chrome.action.setBadgeBackgroundColor({ color: '#e6483c' });
  });
}

chrome.runtime.onInstalled.addListener(function (details) {
  if (details.reason === 'install') {
    chrome.storage.local.set({ hanReaderSettings: DEFAULT_SETTINGS, hanReaderSavedWords: {} });
  }
  chrome.contextMenus.create({
    id: 'han-reader-lookup',
    title: 'Look up “%s” — Han Reader',
    contexts: ['selection']
  });
  updateBadge();
});

chrome.contextMenus.onClicked.addListener(function (info, tab) {
  if (info.menuItemId !== 'han-reader-lookup' || !tab || !tab.id) return;
  chrome.tabs.sendMessage(tab.id, {
    type: 'hanReaderLookupSelection',
    text: info.selectionText || ''
  });
});

chrome.storage.onChanged.addListener(function (changes, area) {
  if (area === 'local' && changes.hanReaderSavedWords) updateBadge();
});

updateBadge();
