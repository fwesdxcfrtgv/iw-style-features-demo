/* =============================================================================
   images.js — works out which picture to show for a style + sample scene.

   #help ORDER OF PREFERENCE for a style's sample picture:
     1. The requester's real images in assets/style-images, named
          "NN - Style Name - Sample.png"   (e.g. "04 - 16-Bit Hero - Rogue.png")
        Only looked for when IW.CONFIG.userImages is true, so the demo does not
        fire 100+ failed image requests before any images exist.
     2. For the Knight sample only: an OFFICIAL thumbnail pulled from the
        site's saved Style Selection page (assets/official/style-thumbs).
     3. A drawn placeholder that says which picture belongs there.

   #help On the real site every style already stores its five preview URLs,
         so none of this guessing is needed there — it is demo plumbing.

   #integrate EXISTING ImageStyle.preview_images / card_pictures (a style's
   preview pictures, by preview subject) and the test-image results of
   start_test_image. DEMO ONLY: this whole file except the <img> fallback
   idea. A listing / library entry shows its source style's previews.
============================================================================= */

window.IW = window.IW || {};

(function (IW) {
  'use strict';

  IW.CONFIG = IW.CONFIG || {};
  // #help Flip to true once real images are in assets/style-images.
  if (IW.CONFIG.userImages === undefined) IW.CONFIG.userImages = false;
  if (IW.CONFIG.testerImages === undefined) IW.CONFIG.testerImages = true;

  var EXTS = ['png', 'jpg', 'jpeg', 'webp'];

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function hue(str) {
    var h = 0;
    for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 360;
    return h;
  }

  // HTML-escapes text; null / undefined become ''.
  function esc(s) {
    return (s == null ? '' : String(s)).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  // A portrait SVG placeholder, tinted per style so a grid of them still
  // reads as "different styles" at a glance.
  IW.placeholder = function (title, line1, line2, seed) {
    var h = hue(seed || title);
    var svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400" viewBox="0 0 300 400">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="hsl(' + h + ',35%,22%)"/>' +
      '<stop offset="1" stop-color="hsl(' + ((h + 60) % 360) + ',30%,10%)"/></linearGradient></defs>' +
      '<rect width="300" height="400" fill="url(#g)"/>' +
      '<g fill="none" stroke="rgba(208,188,255,0.25)" stroke-width="2">' +
      '<rect x="110" y="130" width="80" height="62" rx="6"/><circle cx="133" cy="152" r="8"/>' +
      '<path d="M114 188 l26 -22 l18 14 l14 -10 l16 18"/></g>' +
      '<text x="150" y="232" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="19" font-weight="600" fill="#d0bcff">' + esc(title) + '</text>' +
      '<text x="150" y="258" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="13" fill="#b6acc4">' + esc(line1 || '') + '</text>' +
      '<text x="150" y="278" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="13" fill="#b6acc4">' + esc(line2 || '') + '</text>' +
      '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  };

  // The list of URLs to try, best first. The last one always works.
  IW.styleImageCandidates = function (style, sampleId) {
    var list = [];
    var num = style.num || null;
    if (IW.CONFIG.userImages && num) {
      var base = 'assets/style-images/' + pad(num) + ' - ' + style.name + ' - ' + sampleId + '.';
      EXTS.forEach(function (e) { list.push(encodeURI(base + e)); });
    }
    if (sampleId === 'Knight' && style.thumb !== null && style.thumb !== undefined) {
      list.push('assets/official/style-thumbs/thumb-' + pad(style.thumb) + '.webp');
    }
    list.push(IW.placeholder(sampleId, 'sample image', style.num ? '#' + pad(style.num) + ' — not supplied yet' : 'for this style', style.name));
    return list;
  };

  // <img> markup that walks down the candidate list on load errors.
  IW.imgTag = function (candidates, cls, alt) {
    var first = candidates[0];
    var rest = candidates.slice(1).join('|');
    return '<img class="' + (cls || '') + '" alt="' + esc(alt || '') + '" src="' + first +
      '" data-fallbacks="' + esc(rest) + '" onerror="IW.imgFallback(this)" draggable="false">';
  };

  IW.imgFallback = function (img) {
    var rest = (img.getAttribute('data-fallbacks') || '').split('|').filter(Boolean);
    if (!rest.length) { img.onerror = null; return; }
    img.setAttribute('data-fallbacks', rest.slice(1).join('|'));
    img.src = rest[0];
  };

  IW.styleImg = function (style, sampleId, cls) {
    return IW.imgTag(IW.styleImageCandidates(style, sampleId), cls, style.name + ' — ' + sampleId);
  };

  // ---------------------------------------------------------------------------
  // Bulk Tester pictures.
  // #help The five default tester slots show the requester's real pictures,
  //       generated from the tester's default prompt: assets/tester-images/01.png
  //       … 05.png. Any other slot shows a "can't generate in a demo" card.
  // ---------------------------------------------------------------------------
  // #help Several pictures per style ("Images per style", 1–5): picture 1 of
  //       starting style #1 is 01.png, picture 2 is 01-2.png … 01-5.png.
  IW.testerCandidates = function (index, k) {
    k = k || 1;
    var list = [];
    var name = pad(index) + (k > 1 ? '-' + k : '');
    if (IW.CONFIG.testerImages) {
      EXTS.forEach(function (e) { list.push('assets/tester-images/' + name + '.' + e); });
    }
    list.push(IW.placeholder('Tester image ' + name, 'default style #' + index + (k > 1 ? ', picture ' + k : ''), 'not supplied yet', 'tester' + index + '-' + k));
    return list;
  };

  IW.notGeneratedImage = function (style, k) {
    return IW.placeholder('Sample Image', 'Can’t actually generate', 'in the demo' + (k ? ' · picture ' + k : ''), (style ? style.name : 'x') + (k || ''));
  };

  IW.esc = esc;
})(window.IW);
