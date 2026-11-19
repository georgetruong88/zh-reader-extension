// Converts CC-CEDICT numbered pinyin ("Zhong1 guo2", "nu:3") into accented
// pinyin ("Zhōng guó", "nǚ"). Shared by the content script and the popup.
(function (root) {
  'use strict';

  var TONE_MARKS = {
    a: ['a', 'ā', 'á', 'ǎ', 'à', 'a'],
    e: ['e', 'ē', 'é', 'ě', 'è', 'e'],
    i: ['i', 'ī', 'í', 'ǐ', 'ì', 'i'],
    o: ['o', 'ō', 'ó', 'ǒ', 'ò', 'o'],
    u: ['u', 'ū', 'ú', 'ǔ', 'ù', 'u'],
    'ü': ['ü', 'ǖ', 'ǘ', 'ǚ', 'ǜ', 'ü']
  };

  // Vowel that receives the tone mark, in priority order, per standard rules:
  // a/e always win; "ou" marks the o; otherwise the last vowel in the syllable.
  function markVowel(syllable, tone) {
    var lower = syllable.toLowerCase();
    var idx = -1;
    var vowel = null;

    if (lower.indexOf('a') !== -1) {
      idx = lower.indexOf('a');
      vowel = 'a';
    } else if (lower.indexOf('e') !== -1) {
      idx = lower.indexOf('e');
      vowel = 'e';
    } else if (lower.indexOf('ou') !== -1) {
      idx = lower.indexOf('ou');
      vowel = 'o';
    } else {
      // last vowel among i, o, u, ü
      var candidates = ['i', 'o', 'u', 'ü'];
      for (var p = lower.length - 1; p >= 0; p--) {
        if (candidates.indexOf(lower[p]) !== -1) {
          idx = p;
          vowel = lower[p];
          break;
        }
      }
    }

    if (idx === -1 || !vowel) return syllable;

    var replacement = TONE_MARKS[vowel][tone];
    var original = syllable[idx];
    if (original === original.toUpperCase() && original !== original.toLowerCase()) {
      replacement = replacement.toUpperCase();
    }
    return syllable.slice(0, idx) + replacement + syllable.slice(idx + 1);
  }

  // One syllable like "zhong1", "nu:3", "lu:e4", "r5", "de5".
  function convertSyllable(raw) {
    var m = raw.match(/^([a-zA-Z:]+)([0-5])$/);
    if (!m) return raw;
    var body = m[1].replace(/u:/gi, 'ü').replace(/v/gi, 'ü');
    var tone = parseInt(m[2], 10);
    if (tone === 0) tone = 5;
    if (tone === 5) return body; // neutral tone, no mark
    return markVowel(body, tone);
  }

  // Full pinyin field, e.g. "Zhong1 guo2" -> "Zhōng guó".
  function toAccented(pinyin) {
    if (!pinyin) return '';
    return pinyin
      .split(' ')
      .map(function (tok) {
        if (tok === '') return tok;
        // Keep punctuation such as "," or "." untouched.
        if (!/[a-zA-Z]/.test(tok)) return tok;
        return convertSyllable(tok);
      })
      .join(' ');
  }

  // Extracts the trailing tone digit (1-5) from a single syllable, used to
  // color-code pinyin by tone in the popup UI. Returns 0 if not determinable.
  function toneOf(rawSyllable) {
    var m = rawSyllable.match(/([0-5])$/);
    if (!m) return 0;
    var t = parseInt(m[1], 10);
    return t === 0 ? 5 : t;
  }

  var HanPinyin = {
    toAccented: toAccented,
    toneOf: toneOf
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = HanPinyin;
  } else {
    root.HanPinyin = HanPinyin;
  }
})(typeof self !== 'undefined' ? self : this);
