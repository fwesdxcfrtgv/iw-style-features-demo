/* =============================================================================
   tester.js — NEW page: Style Bulk Tester  (#/tester)

   #help WHAT IT DOES
   Draw the SAME prompt with many styles at once (up to 20) to compare them,
   check consistency, and find scenes a style handles badly.
     • "Styles" dropdown sets how many slots there are (1–20).
     • "Character?" Yes → Appearance, Clothing, Expression / Position, Setting
                    No  → Appearance, Scenery
       (these are the site's real image-prompt field names). The choice also
       decides whether each style's Character or Scenery start/end is used.
     • Each slot: click to choose a style (the normal picker, in select mode);
       ✏ edit that style; 🗑 clear the slot; ✕ remove the slot.
     • "+" between slots (and after the last) inserts an empty slot there.
       All "+" are greyed out at 20.
     • Lowering the count removes EMPTY slots from the end first; if that is
       not enough it asks before removing filled slots from the end.
     • "Images per style" (1–5, NEW) sets how many pictures each style draws
       per Generate. ‹ › arrows above a slot's name flip through its
       pictures; the enlarged view has Previous / Next image buttons at the
       bottom (its side arrows still step between styles).
     • "Start from" presets (NEW): the four standard test subjects the
       community already uses on the official wiki's Image styles page (a
       man in a coffee shop, a woman in a castle wearing armour, a living
       room with a TV, a hilly landscape). Picking one only fills in the
       fields; every field stays editable. The field text is our own
       wording of those subjects.
     • Generate now costs the sum of each filled slot's model price
       (4 credits, Gryphon 8) × images per style.

   #help FAKED HERE (nothing can be generated in a demo)
     • The page opens with 5 styles and a pre-filled prompt. Those 5 slots show
       real pictures the requester generated with that prompt
       (assets/tester-images/01–05). The prompt can be edited, but it always
       resets on leaving the page, so the pictures always match it.
     • Any other slot / style shows a "Can't actually generate in the demo" card.
     • The site would send one image request per filled slot (in parallel,
       with the style wrapper applied exactly as in-story) and charge credits.

   #integrate NEW full-page form StyleBulkTesterPage (GUARDED in
   TopBar/page_policy.py only if a run in progress should be confirmed;
   pictures keep drawing on the server either way). Drawing: EXTEND
   ImageStyle.start_test_image / test_image_progress (see server.js
   start_test_images). AI: the image models. The prompt fields are the
   site's own image-prompt parts (Appearance, Clothing, Expression /
   Position, Setting; or Appearance, Scenery).
============================================================================= */

(function (IW) {
  'use strict';
  var esc = IW.esc;
  var lib = IW.lib;
  var MAX = 20;

  // #help Placeholder prompt until the requester supplies the real one.
  var DEFAULT_PROMPT = {
    character: true,
    appearance: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, a tall woman in her thirties with sed do eiusmod tempor.',
    clothing: 'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.',
    expression: 'Duis aute irure dolor in reprehenderit, standing with a confident smile.',
    setting: 'Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia.',
    scenery: 'Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim.',
  };

  // #help The 5 starting styles. The requester will name the 5 real ones;
  //       until then the first five community styles stand in.
  var DEFAULT_STYLE_IDS = ['c1', 'c2', 'c3', 'c4', 'c5'];

  var MAX_IMAGES = 5;

  // Starting prompts. Only a starting point: every field stays editable.
  // #integrate NEW a small constant list (or a setting the team can edit).
  var PRESETS = [
    { id: 'demo', label: 'Demo prompt (matches the sample pictures)', prompt: DEFAULT_PROMPT },
    { id: 'coffee', label: 'A man in a coffee shop', prompt: { character: true,
      appearance: 'A man in his late twenties with short dark curly hair, light stubble and warm brown eyes',
      clothing: 'A grey knitted sweater over a collared shirt, dark jeans',
      expression: 'Sitting at a small table holding a coffee cup, smiling as if mid-conversation',
      setting: 'A cosy coffee shop with wooden tables, hanging lights and a rainy street outside the window', scenery: '' } },
    { id: 'armour', label: 'A woman in a castle wearing armour', prompt: { character: true,
      appearance: 'A tall woman in her thirties with braided red hair and a scar across one cheek',
      clothing: 'Polished steel plate armour with a dark blue cloak',
      expression: 'Standing with one hand on the hilt of her sword, determined and watchful',
      setting: 'The great hall of a stone castle, banners on the walls, torchlight', scenery: '' } },
    { id: 'living', label: 'A living room with a TV', prompt: { character: false,
      appearance: 'A modern living room with a large TV, a grey sofa, a coffee table and houseplants',
      clothing: '', expression: '', setting: '',
      scenery: 'Evening, warm lamp light, the TV glowing softly, rain on the window' } },
    { id: 'hills', label: 'A hilly landscape', prompt: { character: false,
      appearance: 'Rolling green hills with dry-stone walls, scattered trees and a winding path',
      clothing: '', expression: '', setting: '',
      scenery: 'Late afternoon sun, long shadows, a few clouds, distant mountains' } },
  ];

  var T = {
    prompt: JSON.parse(JSON.stringify(DEFAULT_PROMPT)),
    perStyle: 1,
    slots: DEFAULT_STYLE_IDS.map(function (id, i) {
      return { key: IW.uid('slot'), styleId: id, defaultIndex: i + 1, defaultStyleId: id, result: null };
    }),
  };

  function slotStyle(sl) { return sl.styleId ? lib.findAny(sl.styleId) : null; }
  function filled() { return T.slots.filter(function (s) { return slotStyle(s); }); }
  function totalCost() { return T.perStyle * filled().reduce(function (a, sl) { return a + IW.modelById(slotStyle(sl).model).cost; }, 0); }

  // A slot's result is a list of pictures (each a candidate-URL list) plus
  // which one is showing: { images: [[...], ...], view: 0 }.
  function resultCandidates(sl, k) {
    var promptUntouched = JSON.stringify(T.prompt) === JSON.stringify(DEFAULT_PROMPT);
    if (sl.defaultIndex && sl.styleId === sl.defaultStyleId && promptUntouched) return IW.testerCandidates(sl.defaultIndex, k);
    return [IW.notGeneratedImage(slotStyle(sl), T.perStyle > 1 ? k : 0)];
  }

  IW.pages['/tester'] = {
    leave: function () {
      // Agreed demo rule: the prompt always reverts when you leave.
      T.prompt = JSON.parse(JSON.stringify(DEFAULT_PROMPT));
    },
    render: function (root) {
      T.prompt = JSON.parse(JSON.stringify(DEFAULT_PROMPT));
      root.innerHTML =
        '<div class="page wide">' +
        '<a class="back-link go-back"><i class="fa-solid fa-arrow-left"></i>&nbsp; Back</a>' +
        '<h1 class="page-title">Style Bulk Tester <span class="new-badge big">New</span></h1>' +
        '<p class="center">Draw one prompt with many styles at once, to compare them and check how each handles a scene.</p>' +
        '<div class="tester-panel">' +
          '<div class="demo-note"><i class="fa-solid fa-flask"></i> <b>Demo:</b> the prompt is filled in for testing. You can edit it, but it resets when you leave this page. ' +
          'Only the five starting slots show real pictures; anything else shows a sample card.</div>' +
          '<div class="tp-grid">' +
            '<div class="tp-left">' +
              '<div class="tp-settings">' +
                '<label>Styles <select class="field t-count">' + Array.from({ length: MAX }, function (_, i) {
                  return '<option' + (i + 1 === T.slots.length ? ' selected' : '') + '>' + (i + 1) + '</option>';
                }).join('') + '</select></label>' +
                '<label>Images per style <span class="new-badge">New</span> <select class="field t-per">' + Array.from({ length: MAX_IMAGES }, function (_, i) {
                  return '<option' + (i + 1 === T.perStyle ? ' selected' : '') + '>' + (i + 1) + '</option>';
                }).join('') + '</select>' +
                  '<i class="fa-solid fa-circle-info info" title="How many pictures each style draws when you press Generate. More pictures show how consistent a style is. Costs that many times the credits."></i></label>' +
                '<label>Start from <span class="new-badge">New</span> <select class="field t-preset">' + PRESETS.map(function (pr) {
                  return '<option value="' + pr.id + '">' + esc(pr.label) + '</option>';
                }).join('') + '</select>' +
                  '<i class="fa-solid fa-circle-info info" title="Fills in the prompt with a standard test subject (the same ones the official wiki uses to compare styles). You can still edit every field."></i></label>' +
                '<div class="t-char"><span>Character?</span>' +
                  '<label class="radio"><input type="radio" name="tchar" value="yes"> Yes</label>' +
                  '<label class="radio"><input type="radio" name="tchar" value="no"> No</label>' +
                  '<i class="fa-solid fa-circle-info info" title="Yes: the picture has a character, so each style’s Character start/end is used. No: a scenery picture, so Scenery start/end is used."></i></div>' +
              '</div>' +
              '<div class="t-fields"></div>' +
            '</div>' +
            '<div class="tp-right">' +
              '<button class="generate-btn"><i class="fa-solid fa-wand-magic-sparkles"></i><span>Generate now</span></button>' +
              '<div class="t-cost"></div>' +
              '<div class="t-cost-detail muted"></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="slot-grid"></div>' +
        '</div>';
      wire(root);
    },
  };

  function fieldsHtml() {
    var p = T.prompt;
    function f(key, label, rows) {
      return '<div class="t-field"><div class="ed-caption">' + label + '</div><textarea class="field" rows="' + (rows || 2) + '" data-k="' + key + '">' + esc(p[key]) + '</textarea></div>';
    }
    return p.character
      ? f('appearance', 'Appearance') + f('clothing', 'Clothing') + f('expression', 'Expression / Position') + f('setting', 'Setting')
      : f('appearance', 'Appearance') + f('scenery', 'Scenery');
  }

  function slotHtml(sl, i) {
    var s = slotStyle(sl);
    var pic;
    if (!s) {
      pic = '<div class="slot-empty"><i class="fa-solid fa-plus"></i>Select a style</div>';
    } else if (sl.result === 'loading') {
      pic = '<div class="slot-blank"><i class="fa-solid fa-spinner spin"></i><span>Drawing…</span></div>';
    } else if (sl.result) {
      pic = IW.imgTag(sl.result.images[sl.result.view], '', s.name) + '<span class="zoom" title="View larger"><i class="fa-solid fa-magnifying-glass"></i></span>';
    } else {
      pic = '<div class="slot-blank"><i class="fa-regular fa-image"></i><span>Ready to generate</span></div>';
    }
    // ‹ 2 / 3 › above the name, only when the slot has more than one picture
    // (an empty row otherwise, so every tile in a row stays the same height).
    var many = sl.result && sl.result !== 'loading' && sl.result.images.length > 1;
    var flip = many ? '<div class="img-flip"><button class="t-prev" title="Previous image"><i class="fa-solid fa-chevron-left"></i></button>' +
      '<span>' + (sl.result.view + 1) + ' / ' + sl.result.images.length + '</span>' +
      '<button class="t-next" title="Next image"><i class="fa-solid fa-chevron-right"></i></button></div>' : '<div class="img-flip"></div>';
    return '<div class="slot' + (s ? ' filled' : ' empty') + '" data-i="' + i + '">' +
      '<div class="slot-top"><span class="slot-num">#' + (i + 1) + '</span>' +
        '<span class="slot-tools">' +
          (s ? '<button class="t-edit" title="Edit this style"><i class="fa-solid fa-pen"></i></button>' +
               '<button class="t-clear" title="Clear this slot"><i class="fa-solid fa-trash"></i></button>' : '') +
          '<button class="t-remove" title="Remove this slot"><i class="fa-solid fa-xmark"></i></button>' +
        '</span></div>' +
      '<div class="slot-pic">' + pic + '</div>' + flip +
      (s ? '<div class="slot-name" title="Click to change style">' + esc(s.name) + '</div>' +
           '<div class="style-meta">' + IW.modelById(s.model).name + (s.version != null ? ' &middot; ' + IW.fmtVersion(s.version) : '') + ' &middot; ' + IW.modelById(s.model).cost + ' credits</div>'
         : '<div class="slot-name muted">Empty slot</div><div class="style-meta">&nbsp;</div>') +
      '</div>';
  }

  function wire(root) {
    var grid = IW.$('.slot-grid', root);

    function drawFields() {
      IW.$('.t-fields', root).innerHTML = fieldsHtml();
      IW.$$('input[name=tchar]', root).forEach(function (r) { r.checked = (r.value === 'yes') === T.prompt.character; });
      IW.$$('.t-fields textarea', root).forEach(function (ta) {
        ta.addEventListener('input', function () { T.prompt[ta.getAttribute('data-k')] = ta.value; });
      });
    }

    function drawControls() {
      var n = filled().length, cost = totalCost();
      IW.$('.t-count', root).value = String(T.slots.length);
      IW.$('.t-cost', root).innerHTML = '<i class="fa-solid fa-coins"></i> ' + IW.fmtNum(cost) + ' credits';
      IW.$('.t-per', root).value = String(T.perStyle);
      IW.$('.t-cost-detail', root).textContent = n ? n + ' style' + (n === 1 ? '' : 's') + (T.perStyle > 1 ? ' × ' + T.perStyle + ' images' : '') + ' selected' + (T.slots.length > n ? ' · ' + (T.slots.length - n) + ' empty (free)' : '') : 'Choose at least one style';
      var gb = IW.$('.generate-btn', root);
      gb.disabled = !n || cost > IW.server.call('get_credits') || T.slots.some(function (s) { return s.result === 'loading'; });
    }

    function drawSlots() {
      var full = T.slots.length >= MAX;
      var plus = function (at) {
        return '<button class="slot-plus" data-at="' + at + '"' + (full ? ' disabled title="20 styles is the most"' : ' title="Add a style slot here"') + '><i class="fa-solid fa-plus"></i></button>';
      };
      grid.innerHTML = T.slots.map(function (sl, i) {
        return '<div class="slot-cell">' + slotHtml(sl, i) + plus(i + 1) + '</div>';
      }).join('');
      IW.$$('.slot', grid).forEach(wireSlot);
      IW.$$('.slot-plus', grid).forEach(function (b) {
        b.onclick = function () {
          if (T.slots.length >= MAX) return;
          T.slots.splice(+b.getAttribute('data-at'), 0, { key: IW.uid('slot'), styleId: null, result: null });
          drawSlots();
        };
      });
      drawControls();
    }

    function pick(sl) {
      IW.openPicker({ mode: 'select', selectedId: sl.styleId, onSelect: function (s) {
        sl.styleId = s.id; sl.result = null; drawSlots();
      } });
    }

    function wireSlot(el) {
      var i = +el.getAttribute('data-i');
      var sl = T.slots[i];
      var s = slotStyle(sl);
      el.addEventListener('click', function (e) {
        if (e.target.closest('.slot-tools')) return;
        if (e.target.closest('.img-flip')) {
          var n = sl.result.images.length;
          if (e.target.closest('.t-prev')) sl.result.view = (sl.result.view - 1 + n) % n;
          if (e.target.closest('.t-next')) sl.result.view = (sl.result.view + 1) % n;
          drawSlots(); return;
        }
        if (e.target.closest('.zoom') || (sl.result && sl.result !== 'loading' && e.target.closest('.slot-pic'))) { openResults(sl); return; }
        if (sl.result === 'loading') return;
        pick(sl);
      });
      var ed = IW.$('.t-edit', el);
      if (ed) ed.onclick = function () {
        // #help Edit works exactly as it does today: your own styles open in
        //       the editor; anyone else's open read-only with Customize.
        if (lib.kindOf(s) === 'own') IW.openEditor(s, { onSaved: drawSlots });
        else IW.openViewer(s, { onChange: drawSlots });
      };
      var cl = IW.$('.t-clear', el);
      if (cl) cl.onclick = function () { sl.styleId = null; sl.result = null; drawSlots(); };
      IW.$('.t-remove', el).onclick = function () {
        if (T.slots.length <= 1) { IW.toast('The tester needs at least one slot', 'fa-circle-info'); return; }
        T.slots.splice(i, 1); drawSlots();
      };
    }

    // Enlarged view: side arrows step between styles, the buttons at the
    // bottom step through the current style's pictures. Whatever picture you
    // leave each style on is the one its tile shows afterwards.
    function openResults(sl) {
      var done = T.slots.filter(function (x) { return x.result && x.result !== 'loading'; });
      var items = done.map(function (x) {
        var st = slotStyle(x);
        return { images: x.result.images, imageIndex: x.result.view, label: st.name + ' (' + IW.modelById(st.model).name + ')' };
      });
      IW.lightbox(items, done.indexOf(sl), 'Bulk Tester results', {
        onImage: function (i, k) { done[i].result.view = k; },
        onClose: drawSlots,
      });
    }

    // Count dropdown (agreed behaviour).
    IW.$('.t-count', root).addEventListener('change', function (e) {
      var want = +e.target.value, have = T.slots.length;
      if (want > have) {
        for (var i = have; i < want; i++) T.slots.push({ key: IW.uid('slot'), styleId: null, result: null });
        drawSlots(); return;
      }
      var toRemove = have - want;
      var emptyIdx = [];
      for (var j = T.slots.length - 1; j >= 0 && emptyIdx.length < toRemove; j--) if (!T.slots[j].styleId) emptyIdx.push(j);
      if (emptyIdx.length >= toRemove) {
        emptyIdx.forEach(function (k) { T.slots.splice(k, 1); });
        drawSlots(); return;
      }
      var extra = toRemove - emptyIdx.length;
      IW.confirm('Remove selected styles?',
        'There ' + (emptyIdx.length === 1 ? 'is only 1 empty slot' : 'are only ' + emptyIdx.length + ' empty slots') + ' to remove. ' +
        'To get down to ' + want + ', <b>' + extra + ' selected style' + (extra === 1 ? '' : 's') + '</b> will also be removed, starting from the end.',
        'Remove', 'danger').then(function (ok) {
        if (!ok) { drawControls(); return; }
        emptyIdx.forEach(function (k) { T.slots.splice(k, 1); });
        for (var r = 0; r < extra; r++) {
          for (var k = T.slots.length - 1; k >= 0; k--) if (T.slots[k].styleId) { T.slots.splice(k, 1); break; }
        }
        drawSlots();
      });
    });

    IW.$('.t-per', root).addEventListener('change', function (e) { T.perStyle = +e.target.value; drawControls(); });

    IW.$$('input[name=tchar]', root).forEach(function (r) {
      r.addEventListener('change', function () { T.prompt.character = r.value === 'yes'; drawFields(); });
    });
    // Presets only fill the fields; they stay editable.
    IW.$('.t-preset', root).addEventListener('change', function (e) {
      var pr = PRESETS.find(function (x) { return x.id === e.target.value; });
      T.prompt = JSON.parse(JSON.stringify(pr.prompt));
      drawFields(); drawSlots();
    });

    IW.$('.generate-btn', root).addEventListener('click', function () {
      var list = filled(), cost = totalCost();
      if (!list.length) return;
      // #integrate EXTEND ImageStyle.start_test_image (see server.js). The
      //       server works out and charges the cost; the page only shows it.
      IW.showCredits(IW.server.call('start_test_images',
        list.map(function (sl) { return { model: slotStyle(sl).model }; }), T.perStyle).credits);
      list.forEach(function (sl) { sl.result = 'loading'; });
      drawSlots();
      // DEMO ONLY: pictures "arrive" one by one after a short wait.
      list.forEach(function (sl, n) {
        setTimeout(function () {
          var imgs = [];
          for (var k = 1; k <= T.perStyle; k++) imgs.push(resultCandidates(sl, k));
          sl.result = { images: imgs, view: 0 };
          drawSlots();
        }, 900 + n * 350 + Math.random() * 400);
      });
      var pics = list.length * T.perStyle;
      IW.toast('Generating ' + pics + ' picture' + (pics === 1 ? '' : 's') + ' — ' + cost + ' credits', 'fa-wand-magic-sparkles');
    });

    IW.$('.go-back', root).onclick = function () { if (history.length > 1) history.back(); else location.hash = '#/'; };

    drawFields();
    drawSlots();
  }
})(window.IW);
