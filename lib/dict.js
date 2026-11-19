// Lazy-loads dict/cedict.json (CC-CEDICT), builds an in-memory index keyed by
// both simplified and traditional forms, and provides longest-match lookups
// used to figure out which "word" the user is pointing at.
(function (root) {
  'use strict';

  // CJK Unified Ideographs (一-鿿), Extension A (㐀-䶿),
  // and Compatibility Ideographs (豈-﫿).
  var CJK_RE = /[㐀-䶿一-鿿豈-﫿]/;

  var state = {
    promise: null,
    map: null, // word -> [{t, s, py, defs}]
    maxLen: 1
  };

  function isCJK(ch) {
    return !!ch && CJK_RE.test(ch);
  }

  function buildIndex(json) {
    var map = new Map();
    var entries = json.entries;
    for (var i = 0; i < entries.length; i++) {
      var row = entries[i];
      var t = row[0], s = row[1], py = row[2], defs = row[3];
      var rec = { t: t, s: s, py: py, defs: defs };

      var byT = map.get(t);
      if (!byT) { byT = []; map.set(t, byT); }
      byT.push(rec);

      if (s !== t) {
        var byS = map.get(s);
        if (!byS) { byS = []; map.set(s, byS); }
        byS.push(rec);
      }
    }
    state.map = map;
    state.maxLen = json.maxlen || 12;
    return state;
  }

  function load() {
    if (!state.promise) {
      var url = chrome.runtime.getURL('dict/cedict.json');
      state.promise = fetch(url)
        .then(function (r) { return r.json(); })
        .then(buildIndex);
    }
    return state.promise;
  }

  // Longest dictionary entry starting exactly at `start` within `text`
  // (a small window of plain text, e.g. the containing block's content).
  // Returns { word, len, entries } or null if nothing/no single char match.
  function longestMatchAt(text, start) {
    if (!state.map) return null;
    var upper = Math.min(state.maxLen, text.length - start);
    for (var len = upper; len >= 1; len--) {
      var candidate = text.substr(start, len);
      var hit = state.map.get(candidate);
      if (hit) {
        return { word: candidate, len: len, entries: hit };
      }
    }
    return null;
  }

  // Exact lookup for a user-selected phrase (drag-select / double-click).
  function lookupExact(word) {
    if (!state.map) return null;
    var hit = state.map.get(word);
    return hit ? { word: word, entries: hit } : null;
  }

  // Greedy forward segmentation of a whole window, used for multi-character
  // selections that don't match a single dictionary entry outright.
  function segment(text) {
    var segments = [];
    var i = 0;
    while (i < text.length) {
      if (!isCJK(text[i])) {
        var j = i + 1;
        while (j < text.length && !isCJK(text[j])) j++;
        segments.push({ word: text.slice(i, j), start: i, end: j, entries: null });
        i = j;
        continue;
      }
      var m = longestMatchAt(text, i);
      var len = m ? m.len : 1;
      var word = text.substr(i, len);
      segments.push({ word: word, start: i, end: i + len, entries: m ? m.entries : null });
      i += len;
    }
    return segments;
  }

  var HanDict = {
    load: load,
    isCJK: isCJK,
    longestMatchAt: longestMatchAt,
    lookupExact: lookupExact,
    segment: segment
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = HanDict;
  } else {
    root.HanDict = HanDict;
  }
})(typeof self !== 'undefined' ? self : this);
