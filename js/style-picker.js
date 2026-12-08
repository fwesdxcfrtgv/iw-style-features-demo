/* =============================================================================
   style-picker.js — the Image Style dialog (the site's existing picker),
   with this feature's additions.

   #help WHAT IS NEW HERE vs. THE LIVE SITE
     • Two buttons at the top: "Community styles" and "Style Bulk Tester".
     • A new group, IMPORTED STYLES, between Your styles and Standard styles:
       styles added from Community styles. They can be previewed, applied,
       viewed (read-only) and customized, but never edited. A green ↑ marks
       one whose author has published a newer version.
     • Your styles show their version and a small globe when published.
     • The card menu for your own styles gains "Publish…" / "Manage published".
     • A new last group, TOP COMMUNITY STYLES: the 10 highest-Trending
       community styles. They can be previewed, applied, added or customized
       straight from here without visiting Community styles.
     • TWO model filters ("best of both", agreed 2026-12-07). Your styles
       sit in their own box with their own filter; every other group
       (Imported, Standard, Top community) shares a second filter below.
       Your library therefore never empties because of the general filter
       (the live picker's IS-18 worry), but can still be narrowed on purpose.
       Both rows copy the live chips: Manticore, Wyvern, then a
       "Niche models ▾" dropdown for the rest, plus an "All models" chip.
       With a model picked, Top community styles is the top 10 for it.
     • The green ↑ on an imported style asks straight away: take the new
       version as a replacement, or add it as a separate copy.
     • Author names link to the author's profile.
   Everything else (layout, groups, model chips, sample picker, preview, card
   menus) copies the live picker so the screenshots read as the real thing.

   #help The picker also opens in a "select" mode for the Bulk Tester: the
   same dialog, but the footer button picks a style for a tester slot instead
   of applying it to the game.

   #integrate EXTEND MainForm.ChangeImageModelForm (the live picker; opened
   from MainForm.showSelectImageModelMenu and
   EditAdventureForm.button_change_image_model_click). Its data comes from
   ONE call, ImageStyle.picker_payload — extended with `library` and `top`
   (see server.js). Card markup maps onto its anvil-role-style-* roles
   (style-card, style-group, style-model-chips …) in the site's theme CSS.
============================================================================= */

(function (IW) {
  'use strict';
  var esc = IW.esc;
  var lib = IW.lib;

  // model: the filter for every group except Your styles; myModel: Your styles.
  var pickerState = { sample: 'Knight', model: 'all', myModel: 'all', search: '', folded: {} };

  // #help The model chips filter in the browser, as on the site (its
  //       picker_payload sends every model's styles for exactly this reason).
  //       "Top" = the same Trending score Community styles sorts by.
  function modelOk(s, key) { var m = pickerState[key || 'model']; return m === 'all' || s.model === m; }

  // ---------------------------------------------------------------------------
  // Model chips, as on the live picker: Manticore, Wyvern, "Niche models ▾".
  // Shared with Community styles. `current` is a model id or 'all'.
  // #integrate EXISTING the picker's chip row (anvil-role-style-model-chips);
  //       the niche list is image_model rows not shown as chips.
  // ---------------------------------------------------------------------------
  IW.modelChipsHtml = function (current, key, label, allLabel) {
    var niche = IW.NICHE_MODELS.find(function (m) { return m.id === current; });
    return '<div class="model-chips" data-chips="' + key + '">' + (label ? '<span class="lbl">' + label + '</span>' : '') +
      '<button class="chip' + (current === 'all' ? ' on' : '') + '" data-model="all">' + (allLabel || 'All models') + '</button>' +
      IW.MAIN_MODELS.map(function (m) {
        return '<button class="chip' + (m.id === current ? ' on' : '') + '" data-model="' + m.id + '">' + m.name + '</button>';
      }).join('') +
      '<button class="chip niche' + (niche ? ' on' : '') + '" data-niche="1">' + (niche ? niche.name : 'Niche models') +
      ' <i class="fa-solid fa-caret-down"></i></button></div>';
  };
  IW.wireModelChips = function (root, key, onPick) {
    var row = IW.$('[data-chips="' + key + '"]', root);
    if (!row) return;
    IW.$$('[data-model]', row).forEach(function (c) { c.onclick = function () { onPick(c.getAttribute('data-model')); }; });
    IW.$('[data-niche]', row).onclick = function (e) {
      IW.popMenu(e.currentTarget, IW.NICHE_MODELS.map(function (m) {
        return { label: m.name + (m.label ? ' <span class="muted">· ' + m.label + '</span>' : ''), icon: 'fa-image', run: function () { onPick(m.id); } };
      }));
    };
  };

  // #integrate EXISTING apply path (see server.js apply_style).
  IW.applyStyle = function (s) {
    IW.server.call('apply_style', s.id);
    IW.toast('Applied “' + esc(s.name) + '” to your current adventure', 'fa-wand-magic-sparkles');
  };

  // opts: { mode: 'apply' | 'select', onSelect(style), selectedId }
  IW.openPicker = function (opts) {
    opts = opts || {};
    var mode = opts.mode || 'apply';
    // #integrate EXTEND ImageStyle.picker_payload — fetched again on each redraw.
    var payload = IW.server.call('picker_payload', pickerState.model);
    var selectedId = opts.selectedId || (mode === 'apply' ? payload.currentStyleId : null);
    var layer = IW.openModal({ cls: 'picker' });

    function card(s, kind, rank) {
      var model = IW.modelById(s.model).name;
      var hasPic = kind !== 'own' || s.previewsReady;
      var classes = 'style-card' + (s.id === selectedId ? ' selected' : '') + (mode === 'apply' && s.id === payload.currentStyleId ? ' applied' : '');
      var upd = kind === 'imported' && lib.updateAvailable(s);
      var meta = model;
      if (kind !== 'standard' && s.version != null) meta += ' &middot; ' + IW.fmtVersion(s.version);
      var badges = '';
      if (kind === 'own' && s.publishedId) badges += '<span class="mini-badge pub" title="Published to Community styles"><i class="fa-solid fa-globe"></i></span>';
      if (upd) badges += '<span class="mini-badge upd" title="The author has published a newer version"><i class="fa-solid fa-circle-arrow-up"></i></span>';
      if (kind === 'community') {
        badges += '<span class="rank-badge" title="Trending rank">#' + (rank + 1) + '</span>';
        if (lib.inLibrary(s.id)) badges += '<span class="mini-badge in-lib" title="' + (lib.isMine(s) ? 'Your own style' : 'Already in your Imported styles') + '"><i class="fa-solid fa-check"></i></span>';
      }
      return '<div class="' + classes + '" data-id="' + s.id + '" data-kind="' + kind + '">' +
        '<div class="style-pic">' + (hasPic ? IW.styleImg(s, pickerState.sample) : '<div class="no-pic">No previews yet</div>') +
        '<span class="zoom" title="Preview"><i class="fa-solid fa-magnifying-glass"></i></span>' + badges + '</div>' +
        '<div class="name-row"><div class="style-name" title="' + esc(s.name) + '">' + esc(s.name) + '</div>' +
        '<button class="card-menu-btn" title="More"><i class="fa-solid fa-ellipsis-vertical"></i></button></div>' +
        '<div class="style-meta">' + meta + (kind === 'imported' || kind === 'community' ? ' &middot; ' + IW.userLink(s.author) : '') + '</div>' +
        (kind === 'community' ? '<div class="style-meta top-stats"><i class="fa-solid fa-heart"></i> ' + IW.fmtNum(s.likes) + ' &nbsp;<i class="fa-solid fa-plus"></i> ' + IW.fmtNum(s.adds) + '</div>' : '') +
        '</div>';
    }

    function matches(s) {
      var q = pickerState.search.trim().toLowerCase();
      if (!q) return true;
      return (s.name + ' ' + (s.author || '')).toLowerCase().indexOf(q) >= 0;
    }

    function group(key, title, list, kind, extraHead, tail, note) {
      var folded = pickerState.folded[key];
      var mKey = kind === 'own' ? 'myModel' : 'model';
      list = list.filter(function (s) { return modelOk(s, mKey); });
      var shown = list.filter(matches);
      var html = '<div class="style-group-h"><i class="fa-solid ' + (folded ? 'fa-chevron-right' : 'fa-chevron-down') + ' fold" data-fold="' + key + '"></i>' + title +
        (kind === 'imported' && list.length ? ' <span class="count">(' + list.length + ')</span>' : '') +
        (note ? '<span class="note">' + note + '</span>' : '') + '</div>';
      if (folded) return html;
      html += extraHead || '';
      if (!shown.length && !tail) {
        return html + '<div class="empty-note">' + (pickerState.search ? 'No matches.' : (kind === 'imported' && !payload.library.length
          ? 'Styles you add from <a data-go="#/styles">Community styles</a> appear here. They stay linked to their author, so you’ll see when there’s a new version.'
          : pickerState[mKey] !== 'all' ? 'No ' + IW.modelById(pickerState[mKey]).name + ' styles here. Pick another model above.' : 'None yet.')) + '</div>';
      }
      return html + '<div class="style-gallery">' + shown.map(function (s) { return card(s, kind, list.indexOf(s)); }).join('') + (pickerState.search ? '' : (tail || '')) + '</div>';
    }

    function render() {
      payload = IW.server.call('picker_payload', pickerState.model);
      var cur = lib.findAny(payload.currentStyleId);
      // Two model filters (see header).
      var newCard = '<div class="new-card" data-new="1"><i class="fa-solid fa-plus"></i>Create a new style</div>';
      var topNote = 'Trending &middot; ' + (pickerState.model === 'all' ? 'all models' : IW.modelById(pickerState.model).name);
      var sel = lib.findAny(selectedId);

      layer.box.innerHTML =
        '<div class="modal-title">' + (mode === 'select' ? 'Choose a style' : 'Image Style') + '</div>' +
        // NEW: entry points to the two new pages.
        (mode === 'apply' ? '<div class="picker-new-row">' +
          '<button class="btn small go-community"><i class="fa-solid fa-palette"></i>Community styles</button>' +
          '<button class="btn small go-tester"><i class="fa-solid fa-table-cells"></i>Style Bulk Tester</button>' +
          '</div>' : '<div class="picker-new-row select-note">Pick the style for this Bulk Tester slot.</div>') +
        (mode === 'apply' && cur ? '<div class="style-this-game"><span class="cap">Current style:</span><b>' + esc(cur.name) + '</b><span class="muted">' + IW.modelById(cur.model).name + '</span></div>' : '') +
        '<div class="style-list-well">' +
          '<div class="picker-toolbar"><input class="field search" placeholder="Search styles" value="' + esc(pickerState.search) + '">' +
          '<button class="sample-select"><i class="fa-regular fa-image"></i>Sample image: ' + pickerState.sample + ' <i class="fa-solid fa-caret-down" style="font-size:11px"></i></button></div>' +
          '<div class="picker-area mine-area">' +
            '<div class="area-head"><span class="area-title">Your library</span>' + IW.modelChipsHtml(pickerState.myModel, 'mine', 'Model') + '</div>' +
            group('own', 'Your styles', payload.mine, 'own', '', newCard) +
          '</div>' +
          '<div class="picker-area other-area">' +
            '<div class="area-head"><span class="area-title">Other styles</span>' + IW.modelChipsHtml(pickerState.model, 'other', 'Model') + '</div>' +
            group('imported', 'Imported styles <span class="new-badge">New</span>', payload.library, 'imported') +
            group('standard', 'Standard styles', payload.standard, 'standard') +
            group('top', 'Top community styles <span class="new-badge">New</span>', payload.top, 'community',
              '<div class="top-more">The ' + payload.topN + ' trending styles right now. <a data-go="#/styles">Browse all community styles</a></div>', '', topNote) +
          '</div>' +
        '</div>' +
        '<div class="modal-actions"><button class="btn plain cancel">Cancel</button>' +
        '<button class="btn primary go"' + (sel ? '' : ' disabled') + '>' + (mode === 'select' ? 'Select style' : 'Apply style') + '</button></div>';
      wire();
    }

    function rerender() {
      var well = IW.$('.style-list-well', layer.box);
      var top = well ? well.scrollTop : 0;
      var hadFocus = document.activeElement && document.activeElement.classList.contains('search');
      render();
      IW.$('.style-list-well', layer.box).scrollTop = top;
      if (hadFocus) { var s = IW.$('.search', layer.box); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
    }

    function choose(s) {
      if (mode === 'select') { layer.close(); opts.onSelect(s); }
      else { IW.applyStyle(s); layer.close(); }
    }

    function menuFor(s, kind, anchor) {
      var items = [{ label: 'Preview', icon: 'fa-eye', run: function () { openPreview(s); } },
        { label: mode === 'select' ? 'Select style' : 'Apply style', icon: 'fa-wand-magic-sparkles', run: function () { choose(s); } }];
      if (kind === 'own') {
        items.push({ label: 'Edit', icon: 'fa-pen', run: function () { IW.openEditor(s, { onSaved: rerender }); } });
        items.push({ label: 'Duplicate', icon: 'fa-clone', run: function () { lib.customize(s); IW.toast('Duplicated'); rerender(); } });
        // #integrate EXISTING services.style_share_dialogs.share_style.
        items.push({ label: 'Share style', icon: 'fa-share', run: function () { IW.openShare(s); } });
        items.push(s.publishedId
          ? { label: 'Manage published', icon: 'fa-globe', run: function () { location.hash = '#/my-styles'; } }
          : { label: 'Publish…', icon: 'fa-upload', cls: 'on', run: function () { IW.openEditor(s, { onSaved: rerender }); IW.toast('Check the Publishing section at the bottom of the editor', 'fa-arrow-down'); } });
        items.push('sep');
        items.push({ label: 'Delete', icon: 'fa-trash', cls: 'danger', run: function () {
          IW.confirm('Delete style?', 'Delete <b>' + esc(s.name) + '</b>? This cannot be undone.' +
            (s.publishedId ? '<div class="sub">It is published, so it will also be removed from Community styles. Players who added it keep their copy.</div>' : ''),
            'Delete', 'danger').then(function (ok) {
            if (!ok) return;
            // #integrate EXISTING ImageStyle.delete_style (+ unpublish, see server.js).
            IW.server.call('delete_style', s.id);
            IW.toast('Deleted'); rerender();
          });
        } });
      } else if (kind === 'imported') {
        if (lib.updateAvailable(s)) items.push({ label: 'Update style', icon: 'fa-circle-arrow-up', cls: 'upd', run: function () { IW.updateImported(s).then(rerender); } });
        items.push({ label: 'View details', icon: 'fa-file-lines', run: function () { IW.openViewer(s, { onChange: rerender }); } });
        items.push({ label: 'Customize', icon: 'fa-copy', run: function () { var c = lib.customize(s); rerender(); IW.openEditor(c, { onSaved: rerender }); } });
        items.push('sep');
        items.push({ label: 'Remove from your styles', icon: 'fa-trash', cls: 'danger', run: function () {
          IW.confirm('Remove style?', 'Remove <b>' + esc(s.name) + '</b> from your Imported styles? You can add it again from Community styles.', 'Remove', 'danger').then(function (ok) {
            if (ok) { lib.removeFromLibrary(s); rerender(); }
          });
        } });
      } else if (kind === 'community') {
        items.push({ label: 'View details', icon: 'fa-file-lines', run: function () { IW.openViewer(s, { onChange: rerender }); } });
        if (!lib.inLibrary(s.id)) items.push({ label: 'Add to your styles', icon: 'fa-plus', run: function () {
          lib.addToLibrary(s, 'picker'); IW.toast('Added “' + esc(s.name) + '” to your Imported styles', 'fa-plus'); rerender();
        } });
        items.push({ label: 'Customize', icon: 'fa-copy', run: function () { var c = lib.customize(s); rerender(); IW.openEditor(c, { onSaved: rerender }); } });
      } else {
        items.push({ label: 'Customize', icon: 'fa-copy', run: function () { var c = lib.customize(s); rerender(); IW.openEditor(c, { onSaved: rerender }); } });
      }
      IW.popMenu(anchor, items);
    }

    // Large preview, with previous/next style and sample arrows.
    function openPreview(s) {
      var list = IW.$$('.style-card', layer.box).map(function (c) { return lib.findAny(c.getAttribute('data-id')); });
      var i = Math.max(0, list.indexOf(s));
      var si = IW.SAMPLES.findIndex(function (x) { return x.id === pickerState.sample; });
      var pv = IW.openModal({ cls: 'preview-modal' });
      function draw() {
        var st = list[i];
        var kind = lib.kindOf(st);
        var sub = kind === 'standard' ? 'Standard style' : kind === 'community' ? 'Top community style &middot; by ' + IW.userLink(st.author) + ' &middot; ' + IW.fmtVersion(st.version) : kind === 'imported' ? 'Imported style &middot; by ' + IW.userLink(st.author) + ' &middot; ' + IW.fmtVersion(st.version) : 'Your style &middot; ' + IW.fmtVersion(st.version);
        var hasPic = kind !== 'own' || st.previewsReady;
        pv.box.innerHTML =
          '<div class="preview-head"><button class="nav prev"><i class="fa-solid fa-chevron-left"></i>Previous<br>style</button>' +
          '<div><h2>' + esc(st.name) + '</h2><div class="model">' + IW.modelById(st.model).name + '</div><div class="kind">' + sub + '</div></div>' +
          '<button class="nav next"><i class="fa-solid fa-chevron-right"></i>Next style</button></div>' +
          '<div class="preview-stage"><div class="frame">' +
          (hasPic ? IW.styleImg(st, IW.SAMPLES[si].id) : '<div class="no-pic" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--helper)">No previews yet</div>') +
          '<span class="pill">' + IW.SAMPLES[si].id + '</span></div>' +
          '<button class="round-nav l"><i class="fa-solid fa-chevron-left"></i></button><button class="round-nav r"><i class="fa-solid fa-chevron-right"></i></button></div>' +
          '<div class="modal-actions"><button class="btn close">Close</button>' +
          (kind === 'own' ? '<button class="btn edit">Edit</button>' : kind === 'imported' || kind === 'community' ? '<button class="btn view">Details</button><button class="btn customize">Customize</button>' : '<button class="btn customize">Customize</button>') +
          '<button class="btn apply">' + (mode === 'select' ? 'Select style' : 'Apply style') + '</button></div>';
        IW.$('.prev', pv.box).onclick = function () { i = (i - 1 + list.length) % list.length; draw(); };
        IW.$('.next', pv.box).onclick = function () { i = (i + 1) % list.length; draw(); };
        IW.$('.round-nav.l', pv.box).onclick = function () { si = (si + 4) % 5; draw(); };
        IW.$('.round-nav.r', pv.box).onclick = function () { si = (si + 1) % 5; draw(); };
        IW.$('.close', pv.box).onclick = function () { pv.close(); };
        IW.$('.apply', pv.box).onclick = function () { pv.close(); choose(st); };
        var ed = IW.$('.edit', pv.box); if (ed) ed.onclick = function () { pv.close(); IW.openEditor(st, { onSaved: rerender }); };
        var vw = IW.$('.view', pv.box); if (vw) vw.onclick = function () { pv.close(); IW.openViewer(st, { onChange: rerender }); };
        var cu = IW.$('.customize', pv.box); if (cu) cu.onclick = function () { pv.close(); var c = lib.customize(st); rerender(); IW.openEditor(c, { onSaved: rerender }); };
      }
      draw();
    }

    function wire() {
      var box = layer.box;
      IW.$('.cancel', box).onclick = function () { layer.close(); };
      IW.$('.go', box).onclick = function () { var s = lib.findAny(selectedId); if (s) choose(s); };
      var gc = IW.$('.go-community', box); if (gc) gc.onclick = function () { location.hash = '#/styles'; };
      var gt = IW.$('.go-tester', box); if (gt) gt.onclick = function () { location.hash = '#/tester'; };
      IW.$$('[data-go]', box).forEach(function (a) { a.onclick = function () { location.hash = a.getAttribute('data-go'); }; });
      IW.$('.search', box).addEventListener('input', function (e) { pickerState.search = e.target.value; rerender(); });
      IW.$('.sample-select', box).onclick = function (e) {
        IW.popMenu(e.currentTarget, IW.SAMPLES.map(function (sm) {
          return { label: sm.id, icon: sm.id === pickerState.sample ? 'fa-check' : 'fa-image', cls: sm.id === pickerState.sample ? 'on' : '',
            run: function () { pickerState.sample = sm.id; rerender(); } };
        }));
      };
      IW.$$('[data-fold]', box).forEach(function (f) {
        f.onclick = function () { var k = f.getAttribute('data-fold'); pickerState.folded[k] = !pickerState.folded[k]; rerender(); };
      });
      IW.wireModelChips(box, 'mine', function (m) { pickerState.myModel = m; rerender(); });
      IW.wireModelChips(box, 'other', function (m) { pickerState.model = m; rerender(); });
      var nc = IW.$('[data-new]', box);
      if (nc) nc.onclick = function () { IW.newStyle(function () { rerender(); }); };
      IW.$$('.style-card', box).forEach(function (c) {
        var s = lib.findAny(c.getAttribute('data-id'));
        var kind = c.getAttribute('data-kind');
        c.addEventListener('click', function (e) {
          if (e.target.closest('.card-menu-btn')) { e.stopPropagation(); menuFor(s, kind, e.target.closest('.card-menu-btn')); return; }
          if (e.target.closest('.zoom')) { openPreview(s); return; }
          // The ↑ icon asks right away: replacement or separate copy.
          if (e.target.closest('.mini-badge.upd')) { e.stopPropagation(); IW.updateImported(s).then(rerender); return; }
          selectedId = s.id; rerender();
        });
        c.addEventListener('dblclick', function () { choose(s); });
      });
    }

    render();
    return layer;
  };
})(window.IW);
