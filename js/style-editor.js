/* =============================================================================
   style-editor.js — library actions, the Edit Style dialog (your own styles)
   and the read-only View Style dialog (everyone else's).

   #help WHAT IS NEW HERE vs. THE LIVE SITE
   Edit Style (existing dialog) gains:
     • Version field (v#.##). Saving with changes adds 0.01 unless the user
       typed a version themselves. A brand-new style saves as v1.00.
     • Tags: multi-select, same list everywhere (data.js → IW.TAGS).
     • A "Based on X by Y" line when the style was customised from someone
       else's style (attribution is kept through every copy).
     • A Publish section with a requirements checklist. Publishing copies the
       live world flow: a declaration to tick (again on every update), then a
       short background check ("Checking your style…"), then approved.
     • Saving a published style asks: update the published style, or save an
       unpublished copy?
   Copied from the LIVE editor (details confirmed by the requester):
     • OUT OF DATE badge on Previews as soon as anything that changes the
       pictures differs from what the previews were drawn with (model,
       prompts, the prompt switch, prompt upscaling, filters; NOT the name,
       version or tags). Undo the change and the badge goes away.
     • One set of previews per version: Regenerate stays greyed out until
       the style is OUT OF DATE. This stops authors re-rolling an
       inconsistent style until the samples happen to look good; only a
       consistent prompt gives good samples.
     • Prompt upscaling only shows for Gryphon (the only model that has it).
   View Style (NEW) is the editor's layout with every field read-only, plus a
   like / add-to-library / used-in-worlds bar, Customize, and — for an
   imported style whose author has published a newer version — Update Style.

   #help WHERE THIS LIVES ON THE SITE
   The picker, preview and editor are one Anvil form today
   (MainForm.ChangeImageModelForm, "rebuilt for #716"). These additions slot
   into its editor layer; the read-only view is the same layer with inputs
   disabled. #integrate EXTEND MainForm.ChangeImageModelForm.
============================================================================= */

(function (IW) {
  'use strict';
  var esc = IW.esc;

  // ===========================================================================
  // Library: the client's view of who owns what.
  // #help The demo's version of the site's services.model layer: each
  //       function is one server call (js/server.js says which real server
  //       method it becomes). Only isMine is worked out in the browser.
  // ===========================================================================
  var lib = IW.lib = {};
  var call = IW.server.call;

  lib.community = function (id) { return call('get_community_style', id); };
  lib.findAny = function (id) { return call('get_style', id); };
  lib.kindOf = function (s) { return call('style_kind', s); };
  lib.listingFor = function (s) { return call('listing_for', s); };
  lib.isMine = function (c) { return c.authorId === IW.ME.id; };
  lib.importedCopies = function (cid) { return call('library_copies', cid); };
  lib.inLibrary = function (cid) { return call('in_library', cid); };
  lib.updateAvailable = function (imp) { return call('update_available', imp); };
  lib.toggleLike = function (c) { return call('toggle_style_like', c.id); };
  // route: how the player found the style ('browse' | 'picker' | 'link' |
  // 'profile'); worked out from the page when not given.
  lib.addToLibrary = function (c, route) {
    if (!route) route = /^#\/user\//.test(location.hash) ? 'profile' : /^#\/shared\//.test(location.hash) ? 'link' : 'browse';
    return call('add_style_to_library', c.id, route);
  };
  lib.removeFromLibrary = function (imp) { call('remove_style_from_library', imp.id); };
  lib.customize = function (s) { return call('duplicate_style', s.id); };
  lib.canRate = function (c) { return !!c && call('can_rate', c.id); };
  lib.rate = function (c, k, stars) { call('rate_style', c.id, k, stars); };

  // ===========================================================================
  // Shared bits of markup
  // ===========================================================================
  IW.tagChips = function (tags, cls) {
    return (tags || []).map(function (t) {
      return '<span class="tag-chip ' + (cls || '') + '">' + IW.tagIcon(t) + ' ' + esc(t) + '</span>';
    }).join('');
  };
  // Attribution for an edited copy of someone else's style, shown UNDER the
  // "by <author>" line. #help Agreed wording, on two lines because it's long:
  //   Edited style based on
  //   "<original name>" by <original author>
  //   The original author is never dropped, however many times a style is
  //   copied and re-published (the copy carries the first author forward).
  //   The style name opens the original style; the author name opens the
  //   author's profile.
  IW.basedOnLine = function (b) {
    if (!b) return '';
    return '<div class="based-on" title="This style was customised from another style. The original’s author is always credited.">' +
      '<div class="bo1"><i class="fa-solid fa-code-branch"></i>Edited style based on</div>' +
      '<div class="bo2">“' + IW.styleLink(b.id, b.name) + '” by ' + IW.userLink(b.author, 'bo-author') + '</div></div>';
  };

  // Large picture viewer with arrows. items: [{ candidates:[...], label }]
  // An item may instead hold several pictures — { images:[[...],...],
  // imageIndex } — and then gets Previous / Next image buttons at the bottom
  // (Bulk Tester, "Images per style"). The side arrows always step between
  // items. opts: { onImage(itemIndex, imageIndex), onClose() }
  IW.lightbox = function (items, index, title, opts) {
    opts = opts || {};
    var i = index || 0;
    var layer = IW.openModal({ cls: 'lightbox', onClose: opts.onClose, html:
      '<div class="preview-head"><span></span><div><h2 class="lb-title"></h2><div class="kind lb-sub"></div></div>' +
      '<button class="nav lb-close"><i class="fa-solid fa-xmark"></i>Close</button></div>' +
      '<div class="preview-stage"><div class="frame"></div>' +
      '<button class="round-nav l" title="Previous"><i class="fa-solid fa-chevron-left"></i></button>' +
      '<button class="round-nav r" title="Next"><i class="fa-solid fa-chevron-right"></i></button></div>' +
      '<div class="lb-images" hidden><button class="btn small lb-prev-img"><i class="fa-solid fa-chevron-left"></i>Previous image</button>' +
      '<span class="lb-img-count"></span>' +
      '<button class="btn small lb-next-img">Next image<i class="fa-solid fa-chevron-right" style="margin:0 0 0 8px"></i></button></div>' });
    function imgs(it) { return it.images || [it.candidates]; }
    function draw() {
      var it = items[i];
      var list = imgs(it);
      var k = it.imageIndex || 0;
      IW.$('.frame', layer.box).innerHTML = IW.imgTag(list[k], '', it.label) + '<span class="pill">' + esc(it.label) + '</span>';
      IW.$('.lb-title', layer.box).textContent = title || it.title || '';
      IW.$('.lb-sub', layer.box).textContent = (i + 1) + ' of ' + items.length;
      var multi = list.length > 1;
      IW.$('.lb-images', layer.box).hidden = !multi;
      if (multi) IW.$('.lb-img-count', layer.box).textContent = 'Image ' + (k + 1) + ' of ' + list.length;
    }
    function stepImage(d) {
      var it = items[i], n = imgs(it).length;
      if (n < 2) return;
      it.imageIndex = ((it.imageIndex || 0) + d + n) % n;
      if (opts.onImage) opts.onImage(i, it.imageIndex);
      draw();
    }
    IW.$('.round-nav.l', layer.box).onclick = function () { i = (i - 1 + items.length) % items.length; draw(); };
    IW.$('.round-nav.r', layer.box).onclick = function () { i = (i + 1) % items.length; draw(); };
    IW.$('.lb-prev-img', layer.box).onclick = function () { stepImage(-1); };
    IW.$('.lb-next-img', layer.box).onclick = function () { stepImage(1); };
    IW.$('.lb-close', layer.box).onclick = function () { layer.close(); };
    layer.box.tabIndex = -1;
    layer.box.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') IW.$('.round-nav.l', layer.box).click();
      if (e.key === 'ArrowRight') IW.$('.round-nav.r', layer.box).click();
      if (e.key === 'ArrowUp') { e.preventDefault(); stepImage(-1); }
      if (e.key === 'ArrowDown') { e.preventDefault(); stepImage(1); }
    });
    draw();
    layer.box.focus();
    return layer;
  };

  function samplesFor(style) {
    return IW.SAMPLES.map(function (sm) {
      return { candidates: IW.styleImageCandidates(style, sm.id), label: sm.id };
    });
  }

  function sampleStrip(style, ready) {
    if (!ready) {
      return '<div class="sample-strip">' + IW.SAMPLES.map(function (sm) {
        return '<div class="thumb empty">' + sm.id + '<br>not generated yet</div>';
      }).join('') + '</div>';
    }
    return '<div class="sample-strip">' + IW.SAMPLES.map(function (sm, i) {
      return '<div class="thumb" data-sample="' + i + '">' + IW.styleImg(style, sm.id) +
        '<span class="zoom"><i class="fa-solid fa-magnifying-glass"></i></span><span class="lbl">' + sm.id + '</span></div>';
    }).join('') + '</div>';
  }
  function wireStrip(root, style) {
    IW.$$('.sample-strip .thumb[data-sample]', root).forEach(function (t) {
      t.addEventListener('click', function () {
        IW.lightbox(samplesFor(style), +t.getAttribute('data-sample'), style.name);
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Post-generation filters — the site's existing five, copied from the live
  // editor ("Edit Style Screen - Filter Options / All Filters Selected").
  // #help Not part of the new feature; reproduced so the editor and the
  //       read-only viewer match the site. Each type can be added once (the
  //       menu only lists unused types, and "Add filter" greys out when all
  //       five are in). Filters run top to bottom, so they can be reordered by
  //       dragging the ≡ handle. On the site the filters also re-draw the test
  //       images live; the demo has no image processing, so they don't.
  // ---------------------------------------------------------------------------
  var FILTER_TYPES = [
    { type: 'colour', name: 'Colour', desc: 'Brightness, contrast and saturation.',
      make: function () { return { type: 'colour', brightness: 100, contrast: 100, saturation: 100 }; } },
    { type: 'tint', name: 'Tint', desc: 'Washes the picture with one colour. At full intensity the picture is in shades of that colour alone.',
      make: function () { return { type: 'tint', colour: '#2ee86a', intensity: 50 }; } },
    { type: 'monochrome', name: 'Monochrome', desc: 'Black and white.',
      make: function () { return { type: 'monochrome' }; } },
    { type: 'rgb', name: 'RGB balance', desc: 'More or less of the red, green and blue in the picture.',
      make: function () { return { type: 'rgb', red: 100, green: 100, blue: 100 }; } },
    { type: 'face', name: 'Face upscaling', desc: 'Improves the definition of faces, at the cost of making them a little more generic — more so with Smooth. Recommended only for photorealistic styles. Applied as the picture is drawn, before the other filters. Doesn’t apply to test images already generated.',
      make: function () { return { type: 'face', mode: 'normal' }; } },
  ];
  function filterType(t) { return FILTER_TYPES.find(function (x) { return x.type === t; }); }

  function filterCards(filters, readOnly) {
    if (!filters || !filters.length) return '<div class="ed-explain">' + (readOnly ? 'No filters.' : 'No filters yet.') + '</div>';
    var dis = readOnly ? ' disabled' : '';
    function slider(f, k, label, max) {
      return '<div class="frow"><span>' + label + '</span><input type="range" min="0" max="' + max + '" data-k="' + k + '" value="' + f[k] + '"' + dis + '><span>' + f[k] + '%</span></div>';
    }
    return filters.map(function (f, i) {
      var ft = filterType(f.type) || FILTER_TYPES[0];
      var head = '<div class="fh">' + (readOnly ? '' : '<i class="fa-solid fa-bars grip" title="Drag to reorder"></i>') + '<span class="fname">' + ft.name + '</span>' +
        (readOnly ? '' : '<button class="del" data-del="' + i + '" title="Remove filter"><i class="fa-solid fa-trash"></i></button>') + '</div>';
      var body = '';
      if (f.type === 'colour') {
        body = slider(f, 'brightness', 'Brightness', 200) + slider(f, 'contrast', 'Contrast', 200) + slider(f, 'saturation', 'Saturation', 200);
      } else if (f.type === 'tint') {
        body = '<div class="fdesc">' + ft.desc + '</div>' +
          '<div class="frow"><span>Colour</span><span><input type="color" data-k="colour" value="' + f.colour + '"' + dis + '></span><span></span></div>' +
          slider(f, 'intensity', 'Intensity', 100);
      } else if (f.type === 'rgb') {
        body = slider(f, 'red', 'Red', 200) + slider(f, 'green', 'Green', 200) + slider(f, 'blue', 'Blue', 200);
      } else if (f.type === 'face') {
        body = '<div class="fdesc">' + ft.desc + '</div>' +
          '<div class="fseg">' + ['normal', 'smooth'].map(function (m) {
            return '<button class="seg' + (f.mode === m ? ' on' : '') + '" data-mode="' + m + '"' + dis + '>' + (m === 'normal' ? 'Normal' : 'Smooth') + '</button>';
          }).join('') + '</div>';
      }
      return '<div class="filter-card' + (readOnly ? ' ro' : '') + '" data-f="' + i + '">' + head + body + '</div>';
    }).join('');
  }

  // Drag-to-reorder for filter cards. Drag starts only from the ≡ handle.
  // #help Uses the browser's built-in drag and drop, which works with a mouse.
  //       Touch screens would need a pointer-events version on the real site.
  function wireFilterDrag(host, filters, onReorder) {
    var from = null;
    IW.$$('.filter-card', host).forEach(function (card) {
      var grip = IW.$('.grip', card);
      if (!grip) return;
      grip.addEventListener('mousedown', function () { card.draggable = true; });
      card.addEventListener('mouseup', function () { card.draggable = false; });
      card.addEventListener('dragstart', function (e) {
        from = +card.getAttribute('data-f');
        card.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(from));
      });
      card.addEventListener('dragend', function () {
        card.draggable = false; from = null;
        IW.$$('.filter-card', host).forEach(function (c) { c.classList.remove('dragging', 'drop-before', 'drop-after'); });
      });
      card.addEventListener('dragover', function (e) {
        if (from === null) return;
        e.preventDefault();
        var r = card.getBoundingClientRect();
        var after = e.clientY > r.top + r.height / 2;
        IW.$$('.filter-card', host).forEach(function (c) { c.classList.remove('drop-before', 'drop-after'); });
        card.classList.add(after ? 'drop-after' : 'drop-before');
      });
      card.addEventListener('drop', function (e) {
        e.preventDefault();
        if (from === null) return;
        var to = +card.getAttribute('data-f');
        var r = card.getBoundingClientRect();
        if (e.clientY > r.top + r.height / 2) to += 1;
        var moved = filters.splice(from, 1)[0];
        if (to > from) to -= 1;
        filters.splice(to, 0, moved);
        from = null;
        onReorder();
      });
    });
  }

  function promptFields(s, readOnly) {
    var ro = readOnly ? ' readonly' : '';
    function ta(key, label, help) {
      return '<div class="ed-caption">' + label + ' <i class="fa-solid fa-circle-info info" title="' + help + '"></i></div>' +
        '<textarea class="field" rows="3" data-k="' + key + '"' + ro + ' placeholder="' + (readOnly ? '(empty)' : '') + '">' + esc(s[key]) + '</textarea>';
    }
    if (!s.separate) {
      return ta('charStart', 'Start', 'Placed before every picture’s prompt.') + ta('charEnd', 'End', 'Placed after every picture’s prompt.');
    }
    return ta('charStart', 'Characters — start', 'Placed before the prompt of a picture with a character in it.') +
      ta('charEnd', 'Characters — end', 'Placed after the prompt of a picture with a character in it.') +
      ta('sceneStart', 'Scenery — start', 'Placed before the prompt of a picture with no character (scenery).') +
      ta('sceneEnd', 'Scenery — end', 'Placed after the prompt of a picture with no character (scenery).');
  }

  // ===========================================================================
  // Tag picker (NEW), copied from the live world "Edit tags" dialog:
  // up to 8 tags, shown as "N / 8 tags selected". Chosen tags keep the order
  // you give them: drag to reorder; the first is the PRIMARY tag and the
  // second the SECONDARY (the site says these "may be shown more prominently
  // in future versions of the world browser").
  // #integrate EXISTING the world tag dialog (CommunityWorld.set_tags) for
  //       the look and the 8-tag rule; style tags use their own list.
  // ===========================================================================
  IW.tagSelect = function (host, selected, onChange) {
    var sel = selected.slice(0, IW.MAX_TAGS);
    var dragFrom = null;
    function role(i) { return i === 0 ? 'Primary' : i === 1 ? 'Secondary' : ''; }
    function draw() {
      host.innerHTML = '<div class="tag-select" tabindex="0">' +
        (sel.length ? sel.map(function (t, i) {
          return '<span class="tag-chip removable ordered" draggable="true" data-i="' + i + '" title="Drag to reorder">' +
            (role(i) ? '<small class="tag-role">' + role(i) + '</small>' : '') + IW.tagIcon(t) + ' ' + esc(t) +
            '<i class="fa-solid fa-xmark x" data-x="' + i + '" title="Remove"></i></span>';
        }).join('') : '<span class="ph">Choose tags…</span>') +
        '<i class="fa-solid fa-caret-down caret"></i></div>' +
        '<div class="tag-count-line">' + sel.length + ' / ' + IW.MAX_TAGS + ' tags selected' +
        (sel.length > 1 ? ' &middot; drag to reorder: the first is your primary tag and the second your secondary' : '') + '</div>';
      var box = IW.$('.tag-select', host);
      box.addEventListener('click', function (e) {
        var x = e.target.closest('[data-x]');
        if (x) { sel.splice(+x.getAttribute('data-x'), 1); onChange(sel.slice()); draw(); return; }
        if (e.target.closest('.tag-chip')) return;
        openPanel();
      });
      IW.$$('.tag-chip.ordered', host).forEach(function (chip) {
        chip.addEventListener('dragstart', function (e) { dragFrom = +chip.getAttribute('data-i'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'tag'); });
        chip.addEventListener('dragover', function (e) { if (dragFrom !== null) e.preventDefault(); });
        chip.addEventListener('drop', function (e) {
          e.preventDefault();
          var to = +chip.getAttribute('data-i');
          if (dragFrom === null || to === dragFrom) return;
          var t = sel.splice(dragFrom, 1)[0];
          sel.splice(to, 0, t);
          dragFrom = null;
          onChange(sel.slice()); draw();
        });
        chip.addEventListener('dragend', function () { dragFrom = null; });
      });
    }
    function openPanel() {
      IW.closePopMenu();
      var m = document.createElement('div');
      m.className = 'pop-menu tag-panel';
      function grid() {
        var full = sel.length >= IW.MAX_TAGS;
        return '<div class="tag-panel-count">' + sel.length + ' / ' + IW.MAX_TAGS + ' tags selected</div><div class="tag-grid">' + IW.TAGS.map(function (t) {
          var on = sel.indexOf(t.name) >= 0;
          return '<label class="tag-opt' + (!on && full ? ' off' : '') + '"><input type="checkbox" value="' + esc(t.name) + '"' + (on ? ' checked' : '') + (!on && full ? ' disabled' : '') + '> ' + t.icon + ' ' + esc(t.name) + '</label>';
        }).join('') + '</div>';
      }
      m.innerHTML = '<input class="field tag-filter" placeholder="Search tags"><div class="tag-grid-host">' + grid() + '</div>';
      document.body.appendChild(m);
      var r = host.getBoundingClientRect();
      m.style.left = r.left + 'px';
      m.style.width = Math.max(320, r.width) + 'px';
      var top = r.bottom + 4;
      if (top + m.offsetHeight > window.innerHeight - 8) top = Math.max(8, r.top - m.offsetHeight - 4);
      m.style.top = top + 'px';
      function wireGrid() {
        IW.$$('input[type=checkbox]', m).forEach(function (cb) {
          cb.addEventListener('change', function () {
            if (cb.checked) { if (sel.length < IW.MAX_TAGS) sel.push(cb.value); }
            else sel = sel.filter(function (t) { return t !== cb.value; });
            onChange(sel.slice()); draw();
            IW.$('.tag-grid-host', m).innerHTML = grid(); wireGrid(); filterGrid();
          });
        });
      }
      function filterGrid() {
        var q = IW.$('.tag-filter', m).value.toLowerCase();
        IW.$$('.tag-opt', m).forEach(function (o) { o.style.display = o.textContent.toLowerCase().indexOf(q) >= 0 ? '' : 'none'; });
      }
      wireGrid();
      IW.$('.tag-filter', m).addEventListener('input', filterGrid);
      m.addEventListener('mousedown', function (e) { e.stopPropagation(); });
      // Close on outside click.
      setTimeout(function () {
        function off(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('mousedown', off); } }
        document.addEventListener('mousedown', off);
      });
      IW.$('.tag-filter', m).focus();
    }
    draw();
  };

  // ===========================================================================
  // What the preview pictures depend on. Two styles with the same signature
  // draw the same pictures. Name, version and tags are left out on purpose.
  // #integrate EXISTING image_style.preview_hash (compared with `hash`) is
  //       how the live editor decides OUT OF DATE; use it.
  // ===========================================================================
  IW.genSig = function (d) {
    return JSON.stringify([d.model, !!d.separate, d.charStart || '', d.charEnd || '',
      d.separate ? d.sceneStart || '' : '', d.separate ? d.sceneEnd || '' : '',
      d.model === 'gryphon' && !!d.upscale, d.filters || []]);
  };
  // Styles that start with previews count as drawn from what they hold now.
  function ensurePreviewSig(st) {
    if (st.previewsReady && !st.previewSig) st.previewSig = IW.genSig(st);
  }

  // ===========================================================================
  // EDIT STYLE (own styles)
  // ===========================================================================
  // opts: { isNew, onSaved(style) }
  IW.openEditor = function (style, opts) {
    opts = opts || {};
    ensurePreviewSig(style);
    var draft = JSON.parse(JSON.stringify(style));
    var original = JSON.stringify(style);
    var versionTyped = false;
    var layer = IW.openModal({ cls: 'editor', dismissOnBackdrop: false });

    function isDirty() { return JSON.stringify(draft) !== original; }
    // #integrate EXTEND ImageStyle.save_style (see server.js save_style).
    function commit(target) { return call('save_style', target, draft, opts.isNew); }
    // Re-render without jumping back to the top of the editor.
    function keepScroll(fn) {
      var sc = IW.$('.editor-scroll', layer.box);
      var top = sc ? sc.scrollTop : 0;
      fn();
      sc = IW.$('.editor-scroll', layer.box);
      if (sc) sc.scrollTop = top;
    }
    function costEach() { return IW.modelById(draft.model).cost; }
    function outOfDate() { return !!draft.previewsReady && IW.genSig(draft) !== draft.previewSig; }

    function requirements() {
      return [
        { ok: !!draft.name.trim(), label: 'A style name' },
        { ok: !!draft.version && draft.version >= 0, label: 'A version number' },
        { ok: draft.tags.length > 0 && draft.tags.length <= IW.MAX_TAGS, label: 'One to ' + IW.MAX_TAGS + ' tags' },
        { ok: !!draft.previewsReady && !outOfDate(), label: 'All 5 preview pictures generated and up to date' },
      ];
    }

    function publishSection() {
      var listing = style.publishedId ? lib.community(style.publishedId) : null;
      if (listing) {
        return '<div class="ed-section"><i class="fa-solid fa-globe"></i>Publishing <span class="new-badge">New</span></div>' +
          '<div class="publish-box published"><div><i class="fa-solid fa-circle-check"></i> <b>Published</b> as ' + IW.fmtVersion(style.publishedVersion) +
          ' &middot; <i class="fa-solid fa-heart"></i> ' + IW.fmtNum(listing.likes) + ' &middot; <i class="fa-solid fa-plus"></i> ' + IW.fmtNum(listing.adds) +
          '<div class="ed-explain">When you save changes you’ll be asked whether to update the published style (everyone who added it gets an update notice) or save an unpublished copy.</div></div>' +
          '<a class="btn small" href="#/my-styles">Manage</a></div>';
      }
      var req = requirements();
      var ready = req.every(function (r) { return r.ok; });
      return '<div class="ed-section"><i class="fa-solid fa-globe"></i>Publishing <span class="new-badge">New</span></div>' +
        '<div class="ed-explain">Publish this style to <b>Community styles</b> so anyone can browse it, like it and add it to their library. You can keep editing it afterwards.</div>' +
        '<div class="publish-box"><ul class="req">' + req.map(function (r) {
          return '<li class="' + (r.ok ? 'ok' : 'no') + '"><i class="fa-solid ' + (r.ok ? 'fa-check' : 'fa-xmark') + '"></i>' + r.label + '</li>';
        }).join('') + '</ul>' +
        '<button class="btn solid publish-btn"' + (ready ? '' : ' disabled') + '><i class="fa-solid fa-upload"></i>Publish style</button></div>';
    }

    function render() {
      var models = IW.MODELS.map(function (m) {
        return '<option value="' + m.id + '"' + (m.id === draft.model ? ' selected' : '') + '>' + m.name + '</option>';
      }).join('');
      layer.box.innerHTML =
        '<div class="modal-title">' + (opts.isNew ? 'New style' : 'Edit style') + '</div>' +
        '<div class="editor-scroll">' +
        '<div class="ed-byline">by ' + IW.userLink(draft.author || IW.ME.name) + IW.basedOnLine(draft.basedOn) + '</div>' +
        '<div class="ed-section">Details</div>' +
        '<div class="ed-row-2"><div><div class="ed-caption">Name</div><input class="field" data-k="name" value="' + esc(draft.name) + '"></div>' +
        '<div class="ver-wrap"><div class="ed-caption">Version <span class="new-badge">New</span> <i class="fa-solid fa-circle-info info" title="Goes up by 0.01 each time you save changes. You can also type your own."></i></div>' +
        '<div class="ver-field"><span>v</span><input class="field" data-k="version" type="number" step="0.01" min="0" value="' + Number(draft.version).toFixed(2) + '"></div></div></div>' +
        '<div class="ed-caption">Model <i class="fa-solid fa-circle-info info" title="Styles are made for one image model: prompts that work on one model can look very different on another."></i></div>' +
        '<select class="field" data-k="model">' + models + '</select>' +
        '<div class="ed-caption">Tags <span class="new-badge">New</span> <i class="fa-solid fa-circle-info info" title="Tags help people find your style on Community styles. Choose all that fit."></i></div>' +
        '<div class="tag-host"></div>' +
        '<div class="ed-section">Prompts</div>' +
        '<div class="ed-explain">Image styles consist of bits of text which are placed at the start and end of the prompt sent to the image model.</div>' +
        '<label class="checkline"><input type="checkbox" data-k="separate"' + (draft.separate ? ' checked' : '') + '> Use different prompts for characters and scenes</label>' +
        promptFields(draft, false) +
        // Live: Prompt upscaling only exists for Gryphon.
        (draft.model === 'gryphon' ? '<div class="ed-section">Prompt upscaling</div>' +
        '<div class="ed-explain">This option asks a small AI attached to the image generator to add detail to the prompt before creating the image. This tends to create dense and interesting images, but they may be less accurate to the story as a result (the AI literally makes stuff up). Leave off by default.</div>' +
        '<label class="checkline"><input type="checkbox" data-k="upscale"' + (draft.upscale ? ' checked' : '') + '> Rewrite the prompt in detail before drawing</label>' : '') +
        '<div class="ed-section">Filters</div>' +
        '<div class="ed-explain">You can add optional filters which are applied in order, top to bottom. Drag the <i class="fa-solid fa-bars"></i> handle to change the order.</div>' +
        '<div class="filters-host">' + filterCards(draft.filters, false) + '</div>' +
        '<button class="btn small add-filter"><i class="fa-solid fa-plus"></i>Add filter</button>' +
        '<div class="ed-section">Previews <span class="ood-badge" hidden>OUT OF DATE</span></div>' +
        '<div class="previews-host">' + sampleStrip(draft, draft.previewsReady) + '</div>' +
        '<div class="regen-row"><button class="btn small regen">' + (draft.previewsReady ? 'Regenerate' : 'Generate previews') + '</button>' +
        '<span class="muted">' + costEach() * 5 + ' credits</span></div>' +
        '<div class="ed-explain regen-note"></div>' +
        '<div class="publish-host">' + publishSection() + '</div>' +
        '</div>' +
        '<div class="modal-actions"><button class="btn plain cancel">Cancel</button><button class="btn save">Save</button></div>';
      wire();
    }

    // OUT OF DATE badge + Regenerate state (see header).
    function refreshPreviewState() {
      var box = layer.box, ood = outOfDate();
      var badge = IW.$('.ood-badge', box); if (badge) badge.hidden = !ood;
      var rg = IW.$('.regen', box), note = IW.$('.regen-note', box);
      if (!rg) return;
      if (!draft.previewsReady) { rg.disabled = false; note.innerHTML = ''; return; }
      rg.disabled = !ood;
      note.innerHTML = ood
        ? '<i class="fa-solid fa-triangle-exclamation" style="color:var(--gold)"></i> The previews were drawn before your latest changes. Regenerate to see the style as it is now.'
        : '<i class="fa-solid fa-lock"></i> One set of previews per version of a style. Change the prompts, model or filters to draw again; undo the change and they’re up to date again.';
    }

    function refreshPublish() {
      refreshPreviewState();
      var h = IW.$('.publish-host', layer.box);
      h.innerHTML = publishSection();
      var pb = IW.$('.publish-btn', h);
      if (pb) pb.addEventListener('click', doPublish);
    }

    function wire() {
      var box = layer.box;
      IW.$$('[data-k]', box).forEach(function (el) {
        if (el.closest('.filter-card')) return;
        var k = el.getAttribute('data-k');
        var ev = el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input';
        el.addEventListener(ev, function () {
          if (el.type === 'checkbox') {
            draft[k] = el.checked;
            if (k === 'separate') { render(); return; }
          } else if (k === 'version') {
            draft.version = parseFloat(el.value); versionTyped = true;
          } else {
            draft[k] = el.value;
          }
          if (k === 'model') { render(); return; }
          refreshPublish();
        });
      });
      IW.tagSelect(IW.$('.tag-host', box), draft.tags, function (t) { draft.tags = t; refreshPublish(); });

      // Filters
      IW.$$('.filter-card', box).forEach(function (card) {
        var f = draft.filters[+card.getAttribute('data-f')];
        IW.$$('input', card).forEach(function (inp) {
          inp.addEventListener('input', function () {
            var k = inp.getAttribute('data-k');
            f[k] = inp.type === 'range' ? +inp.value : inp.value;
            var out = inp.parentNode.querySelector('span:last-child');
            if (inp.type === 'range' && out) out.textContent = inp.value + '%';
            refreshPublish();
          });
        });
        IW.$$('.seg', card).forEach(function (b) {
          b.addEventListener('click', function () {
            f.mode = b.getAttribute('data-mode');
            IW.$$('.seg', card).forEach(function (x) { x.classList.toggle('on', x === b); });
            refreshPublish();
          });
        });
        var del = IW.$('.del', card);
        if (del) del.addEventListener('click', function () { draft.filters.splice(+del.getAttribute('data-del'), 1); keepScroll(render); });
      });
      wireFilterDrag(IW.$('.filters-host', box), draft.filters, function () { keepScroll(render); });
      var addBtn = IW.$('.add-filter', box);
      var unused = FILTER_TYPES.filter(function (ft) { return !draft.filters.some(function (f) { return f.type === ft.type; }); });
      addBtn.disabled = !unused.length;
      addBtn.addEventListener('click', function (e) {
        if (!unused.length) return;
        IW.popMenu(e.currentTarget, unused.map(function (ft) {
          return { label: ft.name, desc: ft.desc, run: function () { draft.filters.push(ft.make()); keepScroll(render); } };
        }), 'filter-menu');
      });

      // Previews (faked: a short wait, then the style's sample pictures).
      wireStrip(box, draft);
      IW.$('.regen', box).addEventListener('click', function () {
        var cost = costEach() * 5;
        IW.$('.previews-host', box).innerHTML = '<div class="sample-strip">' + IW.SAMPLES.map(function (sm) {
          return '<div class="thumb empty"><i class="fa-solid fa-spinner spin"></i></div>';
        }).join('') + '</div>';
        IW.$('.regen', box).disabled = true;
        setTimeout(function () {
          draft.previewsReady = true;
          draft.previewSig = IW.genSig(draft);   // these previews match the style as it is now
          // #integrate EXISTING ImageStyle.start_draft_preview (see server.js).
          IW.showCredits(call('start_draft_preview', draft.model).credits);
          IW.toast('Previews generated (' + cost + ' credits). <span class="muted">Demo: existing sample pictures are reused.</span>', 'fa-image');
          keepScroll(render);   // stay at the previews, not the top
        }, 1400);
      });

      var pb = IW.$('.publish-btn', box);
      if (pb) pb.addEventListener('click', doPublish);
      refreshPreviewState();
      IW.$('.cancel', box).addEventListener('click', tryClose);
      IW.$('.save', box).addEventListener('click', function () { doSave(); });
    }

    function tryClose() {
      if (!isDirty()) { layer.close(); return; }
      IW.confirm('Discard changes?', 'You have changes that haven’t been saved.', 'Discard', 'danger').then(function (ok) {
        if (ok) layer.close();
      });
    }
    layer.onEscape = tryClose;

    // Version rule (agreed): +0.01 on a save with changes, unless typed.
    // A brand-new style saves as v1.00.
    function nextVersion() {
      if (versionTyped) return Math.round(draft.version * 100) / 100;
      if (opts.isNew) return 1.00;
      return Math.round((style.version + 0.01) * 100) / 100;
    }

    // Returns a Promise resolving to the saved style (or null if cancelled).
    function doSave(silent) {
      if (!draft.name.trim()) { IW.toast('Give your style a name first.', 'fa-triangle-exclamation'); return Promise.resolve(null); }
      if (!isDirty()) { if (!silent) layer.close(); return Promise.resolve(style); }
      draft.version = nextVersion();

      // NEW: a published style asks what to do with the change.
      if (style.publishedId) {
        var ood = outOfDate() || !draft.previewsReady;
        var btns = [{ id: 'cancel', label: 'Cancel', cls: 'plain' }, { id: 'copy', label: 'Save as unpublished copy' }];
        if (!ood) btns.push({ id: 'update', label: 'Update published style', cls: 'solid' });
        return IW.ask('Update your published style?',
          '<b>' + esc(style.name) + '</b> is published as ' + IW.fmtVersion(style.publishedVersion) + '.' +
          '<div class="sub"><b>Update published style</b> replaces the public version with ' + IW.fmtVersion(draft.version) +
          '. Everyone who added it will see an update icon and can choose to take the new version as a replacement or a copy.</div>' +
          (ood ? '<div class="sub warn"><i class="fa-solid fa-triangle-exclamation"></i> The previews are <b>OUT OF DATE</b>. A published style shows its previews to everyone, so generate new ones before updating it.</div>' : '') +
          '<div class="sub"><b>Save as unpublished copy</b> leaves the published style as it is and saves your changes as a new, private style.</div>',
          btns
        ).then(function (r) {
          if (r === 'update') {
            // Same declaration + check as publishing; the update itself
            // happens when the check approves it.
            return IW.publishFlow(draft.name, true).then(function (ok) {
              if (!ok) { draft.version = JSON.parse(original).version; return null; }
              commit(style); call('update_published_style', style.id);
              finish(); return style;
            });
          } else if (r === 'copy') {
            var copy = call('save_style_copy', draft);
            IW.toast('Saved as an unpublished copy: “' + esc(copy.name) + '”');
            style = copy;
          } else { draft.version = JSON.parse(original).version; return null; }
          finish(); return style;
        });
      }
      commit(style);
      if (!silent) IW.toast('Saved ' + IW.fmtVersion(style.version));
      finish();
      return Promise.resolve(style);
    }
    function finish() {
      original = JSON.stringify(style);
      if (opts.onSaved) opts.onSaved(style);
      layer.close();
    }

    // NEW: Publish = confirm, then save (if needed) and publish.
    function doPublish() {
      if (isDirty()) { draft.version = nextVersion(); commit(style); original = JSON.stringify(style); }
      IW.publishFlow(style.name, false, style.id).then(function (ok) {
        if (!ok) return;
        // #integrate NEW publish_style (see server.js).
        call('publish_style', style.id);
        finish();
      });
    }

    render();
    return layer;
  };

  IW.newStyle = function (onSaved) {
    var s = {
      id: IW.uid('m'), num: null, name: '', model: 'gryphon', author: IW.ME.name, authorId: IW.ME.id,
      version: 1.00, tags: [], thumb: null, separate: true, upscale: false, filters: [],
      charStart: '', charEnd: '', sceneStart: '', sceneEnd: '', basedOn: null, previewsReady: false,
      publishedId: null, publishedVersion: null,
    };
    return IW.openEditor(s, { isNew: true, onSaved: onSaved });
  };

  // ===========================================================================
  // NEW: STAR RATINGS — Consistency, Quality, Aesthetic (1–5 each).
  // #help Who can rate: players who have the style in their library and
  //       didn't make it (so they've actually used it). Everyone sees the
  //       averages. Clicking the star you already gave clears your rating.
  //       Sorting uses a weighted average (ratingScore in server.js) so a
  //       style with one 5-star vote doesn't outrank one with 300 at 4.8.
  // #integrate NEW rate_style / can_rate, NEW TABLE style_ratings.
  // ===========================================================================
  IW.ratingAvg = function (c, k) {
    var r = c.ratings && c.ratings[k];
    return r && r.count ? r.sum / r.count : 0;
  };
  function starsHtml(value, cls) {
    var h = '<span class="stars ' + (cls || '') + '">';
    for (var i = 1; i <= 5; i++) {
      var full = value >= i - 0.25, half = !full && value >= i - 0.75;
      h += '<i class="fa-' + (full || half ? 'solid' : 'regular') + ' fa-star' + (half ? '-half-stroke' : '') + '"></i>';
    }
    return h + '</span>';
  }
  IW.starsHtml = starsHtml;

  function ratingsSection(c) {
    if (!c) return '';
    var can = lib.canRate(c);
    var note = can ? 'Rate this style from your own use. Click a star again to clear it.'
      : lib.isMine(c) ? 'Other players rate your style once they’ve added it to their library.'
      : 'Add this style to your styles to rate it.';
    return '<div class="ed-section">Ratings <span class="new-badge">New</span></div>' +
      '<div class="rating-box">' +
      IW.RATING_CRITERIA.map(function (k) {
        var avg = IW.ratingAvg(c, k.id), mine = c.myRating[k.id] || 0;
        var row = '<div class="rt-row"><div class="rt-label" title="' + esc(k.help) + '">' + k.label + ' <i class="fa-solid fa-circle-info info"></i></div>' +
          '<div class="rt-avg">' + starsHtml(avg) + '<b>' + avg.toFixed(1) + '</b><span class="muted">(' + IW.fmtNum(c.ratings[k.id].count) + ')</span></div>';
        if (can) {
          row += '<div class="rt-mine"><span class="muted">Your rating</span><span class="rate-input" data-k="' + k.id + '">';
          for (var i = 1; i <= 5; i++) row += '<button class="rate-star' + (i <= mine ? ' on' : '') + '" data-v="' + i + '" title="' + i + ' star' + (i > 1 ? 's' : '') + '"><i class="fa-' + (i <= mine ? 'solid' : 'regular') + ' fa-star"></i></button>';
          row += '</span></div>';
        }
        return row + '</div>';
      }).join('') +
      '<div class="ed-explain rt-note"><i class="fa-solid fa-circle-info"></i> ' + note + '</div></div>';
  }

  // ===========================================================================
  // VIEW STYLE (read-only) — community, imported and standard styles.
  // opts: { onChange(), applyable }
  // ===========================================================================
  IW.openViewer = function (style, opts) {
    opts = opts || {};
    var layer = IW.openModal({ cls: 'editor viewer' });
    var kind = lib.kindOf(style);

    function statsBar() {
      var c = lib.listingFor(style);
      if (!c) return '';
      var mine = lib.isMine(c);
      var inLib = lib.inLibrary(c.id);
      return '<div class="stat-bar big">' +
        '<button class="stat like' + (c.liked ? ' on' : '') + '" title="' + (c.liked ? 'Unlike' : 'Like') + '"><i class="fa-' + (c.liked ? 'solid' : 'regular') + ' fa-heart"></i><span>' + IW.fmtNum(c.likes) + '</span></button>' +
        '<button class="stat add' + (inLib ? ' on' : '') + '"' + (mine ? ' disabled' : '') + ' title="' + (mine ? 'Your own style' : inLib ? 'In your library' : 'Add to your styles') + '"><i class="fa-solid ' + (inLib ? 'fa-check' : 'fa-plus') + '"></i><span>' + IW.fmtNum(c.adds) + '</span></button>' +
        '<span class="stat" title="Used as the default style of ' + c.worldUses + ' worlds"><i class="fa-solid fa-earth-americas"></i><span>' + IW.fmtNum(c.worldUses) + '</span></span>' +
        '</div>';
    }

    function render() {
      var c = lib.listingFor(style);
      var showVer = style.version !== null && style.version !== undefined;
      var upd = kind === 'imported' && lib.updateAvailable(style);
      var addLabel = c && !lib.isMine(c) ? (lib.inLibrary(c.id) ? '<i class="fa-solid fa-check"></i>In your styles' : '<i class="fa-solid fa-plus"></i>Add to your styles') : '';
      layer.box.innerHTML =
        '<div class="viewer-head">' +
          '<div class="vh-title"><h2>' + esc(style.name) + '</h2>' + (showVer ? '<span class="ver-badge">' + IW.fmtVersion(style.version) + '</span>' : '') + '</div>' +
          '<div class="vh-model">' + IW.modelById(style.model).name + (kind === 'standard' ? ' &middot; Standard style' : '') + (kind === 'imported' ? ' &middot; Imported style' : '') + '</div>' +
          (kind !== 'standard' ? '<div class="vh-by">by ' + IW.userLink(style.author) + IW.basedOnLine(style.basedOn) + '</div>' : '') +
          '<div class="vh-tags">' + IW.tagChips(style.tags) + '</div>' +
          // NEW: Created / Updated / Report, as at the foot of a world's description.
          (c ? IW.datesLine(c.publishedAt, c.updatedAt, '“' + c.name + '” by ' + c.author, 'vh-dates') : '') +
          '<div class="vh-actions">' + statsBar() + '<span class="spacer"></span>' +
            (c && !lib.isMine(c) && kind === 'community' ? '<button class="btn small primary add-btn">' + addLabel + '</button>' : '') +
            '<button class="btn small customize"><i class="fa-regular fa-copy"></i>Customize</button>' +
          '</div>' +
          (upd ? '<div class="update-box"><button class="btn update-btn"><i class="fa-solid fa-circle-arrow-up"></i>Update Style</button>' +
            '<div>' + IW.userLink(style.author) + ' has published ' + IW.fmtVersion(c.version) + ' of this style. You have ' + IW.fmtVersion(style.version) + '.' +
            '<div class="ed-explain" style="margin:2px 0 0">You can replace your copy with the new version, or add the new version alongside it.</div></div></div>' : '') +
          (kind === 'imported' ? '<div class="ed-explain readonly-note"><i class="fa-solid fa-lock"></i> Imported styles can’t be edited. Use <b>Customize</b> to make an editable copy — the original author stays credited.</div>' : '') +
        '</div>' +
        '<div class="editor-scroll">' +
        ratingsSection(c) +
        '<div class="ed-section">Prompts</div>' +
        '<label class="checkline"><input type="checkbox" disabled' + (style.separate ? ' checked' : '') + '> Use different prompts for characters and scenes</label>' +
        promptFields(style, true) +
        (style.model === 'gryphon' ? '<div class="ed-section">Prompt upscaling</div>' +
        '<label class="checkline"><input type="checkbox" disabled' + (style.upscale ? ' checked' : '') + '> Rewrite the prompt in detail before drawing</label>' : '') +
        '<div class="ed-section">Filters</div>' + filterCards(style.filters, true) +
        '<div class="ed-section">Previews</div>' + sampleStrip(style, true) +
        '</div>' +
        '<div class="modal-actions"><button class="btn plain close">Close</button>' +
        (opts.applyable ? '<button class="btn apply">Apply style</button>' : '') + '</div>';
      wire();
    }

    function changed() { render(); if (opts.onChange) opts.onChange(); }

    function wire() {
      var box = layer.box;
      var c = lib.listingFor(style);
      wireStrip(box, style);
      IW.$('.close', box).addEventListener('click', function () { layer.close(); });
      var ap = IW.$('.apply', box);
      if (ap) ap.addEventListener('click', function () { layer.close(); opts.applyable(style); });
      var like = IW.$('.stat.like', box);
      if (like) like.addEventListener('click', function () { lib.toggleLike(c); changed(); });
      function addOrRemove() {
        if (lib.isMine(c)) return;
        if (lib.inLibrary(c.id)) {
          var copies = lib.importedCopies(c.id);
          IW.confirm('Remove from your styles?', 'Remove <b>' + esc(c.name) + '</b> from your Imported styles?', 'Remove', 'danger').then(function (ok) {
            if (!ok) return;
            copies.forEach(lib.removeFromLibrary);
            IW.toast('Removed from your styles'); changed();
          });
        } else {
          lib.addToLibrary(c);
          IW.toast('Added “' + esc(c.name) + '” to your Imported styles', 'fa-plus');
          changed();
        }
      }
      IW.$$('.rate-input', box).forEach(function (ri) {
        IW.$$('.rate-star', ri).forEach(function (b) {
          b.addEventListener('click', function () {
            lib.rate(c, ri.getAttribute('data-k'), +b.getAttribute('data-v'));
            var sc = IW.$('.editor-scroll', box), top = sc.scrollTop;
            changed();
            IW.$('.editor-scroll', box).scrollTop = top;
          });
          // Hover preview: light up to the hovered star.
          b.addEventListener('mouseenter', function () {
            var v = +b.getAttribute('data-v');
            IW.$$('.rate-star', ri).forEach(function (x) { x.classList.toggle('hover', +x.getAttribute('data-v') <= v); });
          });
        });
        ri.addEventListener('mouseleave', function () { IW.$$('.rate-star', ri).forEach(function (x) { x.classList.remove('hover'); }); });
      });
      var add = IW.$('.stat.add', box);
      if (add && kind === 'community') add.addEventListener('click', addOrRemove);
      else if (add) add.disabled = true;
      var addBtn = IW.$('.add-btn', box);
      if (addBtn) addBtn.addEventListener('click', addOrRemove);
      IW.$('.customize', box).addEventListener('click', function () {
        var copy = lib.customize(style);
        layer.close();
        IW.toast('Copied to Your styles as an unpublished style', 'fa-copy');
        if (opts.onChange) opts.onChange();
        IW.openEditor(copy, { onSaved: opts.onChange });
      });
      var ub = IW.$('.update-btn', box);
      if (ub) ub.addEventListener('click', function () {
        IW.updateImported(style).then(function (res) {
          if (!res) return;
          if (res !== style) { style = res; }
          changed();
        });
      });
    }

    render();
    return layer;
  };

  // ===========================================================================
  // NEW: the publish / update flow, copied from Community Worlds (capture 07):
  //   1. Declaration (versioned; ticked again on every update).
  //   2. Gates, in the live order (see check_publish_gates in server.js).
  //   3. A background check with a progress bar ("Checking your style…"),
  //      which the player can close and be notified about.
  //   4. Approved → "Style added successfully" / "Community style updated".
  // Resolves true when approved. ownId is only needed for first publishes.
  // #integrate NEW startPublishStyleTask / startUpdateStyleTask, built like
  //       startPublishToCommunityTask (pending → BackgroundTask polled with
  //       get_state → outcome approved / rejected). AI: moderation of the
  //       prompts and the five previews, as worlds get.
  // ===========================================================================
  var DECLARATION = [
    'This style is my own work, or if it’s based on another player’s style, my changes are significant and the original author is credited.',
    'I’ve tested this style and put some thought and care into it (we want valued creations rather than spam).',
    'I’ve not taken steps to get around any of the anti-spam or moderation systems.',
    'I understand that by sharing this style, it or my account may be subject to moderation.',
    'Its preview pictures aren’t in poor taste or overly revealing.',
    'I have read and acknowledged the Infinite Worlds Terms and Conditions.',
  ];
  IW.publishFlow = function (name, isUpdate, ownId) {
    return new Promise(function (resolve) {
      var done = false;
      var layer = IW.openModal({ cls: 'narrow', onClose: function () { if (!done) resolve(false); }, html:
        '<div class="modal-title" style="font-size:24px">' + (isUpdate ? 'Update your community style' : 'Publish to Community styles') + '</div>' +
        '<div class="dialog-body"><div class="sub" style="margin-bottom:8px">' + (isUpdate ? 'Updating' : 'Publishing') + ' <b>' + esc(name) + '</b>. ' +
        (isUpdate ? 'Everyone who has it will see that a new version is available.' : 'Anyone will be able to find it, like it and add it to their styles.') + '</div>' +
        '<div class="declaration"><div class="decl-h">In sharing this style with the community, I declare that:</div><ul>' +
        DECLARATION.map(function (d) { return '<li>' + d + '</li>'; }).join('') + '</ul>' +
        '<label class="checkline"><input type="checkbox" class="decl-tick"> I declare the above</label></div>' +
        '<div class="sub"><i class="fa-solid fa-lightbulb" style="color:var(--gold)"></i> A good style has been tested for consistency with many different pictures, not only the five samples. The <b>Style Bulk Tester</b> makes that quick.</div></div>' +
        '<div class="modal-actions"><button class="btn plain cancel">Cancel</button><button class="btn solid go" disabled>' + (isUpdate ? 'Update style' : 'Publish style') + '</button></div>' });
      IW.$('.decl-tick', layer.box).onchange = function (e) { IW.$('.go', layer.box).disabled = !e.target.checked; };
      IW.$('.cancel', layer.box).onclick = function () { layer.close(); };
      IW.$('.go', layer.box).onclick = function () {
        if (ownId) {
          var gate = call('check_publish_gates', ownId, IW.DECLARATION_VERSION);
          if (!gate.ok) { IW.toast(gate.message, 'fa-triangle-exclamation'); return; }
        }
        // The background check.
        layer.box.innerHTML =
          '<div class="modal-title" style="font-size:24px">' + (isUpdate ? 'Updating your community style' : 'Adding to Community styles') + '</div>' +
          '<div class="dialog-body"><div class="sub">We’re checking your style before ' + (isUpdate ? 'updating it' : 'adding it to the community catalogue') + '.</div>' +
          '<div class="task-status">Checking your style…</div><div class="task-bar"><div class="task-fill slow"></div></div></div>' +
          '<div class="modal-actions"><button class="btn plain notify">Close and notify me when ready</button></div>';
        var fill = IW.$('.task-fill', layer.box);
        requestAnimationFrame(function () { fill.style.width = '100%'; });
        var closedEarly = false;
        IW.$('.notify', layer.box).onclick = function () { closedEarly = true; done = true; layer.close(); };
        setTimeout(function () {
          done = true;
          if (closedEarly) {
            resolve(true);
            IW.toast('Notification: “' + esc(name) + '” ' + (isUpdate ? 'was updated' : 'was added to Community styles'), 'fa-bell');
            return;
          }
          layer.box.innerHTML =
            '<div class="modal-title" style="font-size:24px">' + (isUpdate ? 'Community style updated' : 'Style added successfully') + '</div>' +
            '<div class="dialog-body"><div class="sub"><i class="fa-solid fa-circle-check" style="color:#4caf50"></i> ' +
            (isUpdate ? 'Your community style has been updated successfully.'
              : '“' + esc(name) + '” is now on Community styles. You can manage your community styles, including updating them and changing your author name, using the “Manage your community styles” button.') +
            '</div></div><div class="modal-actions"><button class="btn solid ok">OK</button></div>';
          IW.$('.ok', layer.box).onclick = function () { layer.close(); };
          resolve(true);
        }, 3200);
      };
    });
  };

  // NEW: replace an imported style with the author's newer version, or add the
  // new version separately (the old one stays where it is).
  IW.updateImported = function (imp) {
    var src = lib.community(imp.sourceId);
    return IW.ask('Update this style?',
      '<b>' + esc(src.author) + '</b> has updated <b>' + esc(src.name) + '</b> from ' + IW.fmtVersion(imp.version) + ' to ' + IW.fmtVersion(src.version) + '.' +
      '<div class="sub"><b>Replace</b> swaps your copy for the new version.</div>' +
      '<div class="sub"><b>Add separately</b> keeps your current copy where it is and adds the new version as another imported style.</div>',
      [{ id: 'cancel', label: 'Cancel', cls: 'plain' }, { id: 'sep', label: 'Add separately' }, { id: 'replace', label: 'Replace with ' + IW.fmtVersion(src.version), cls: 'solid' }]
    ).then(function (r) {
      // #integrate NEW update_library_entry (see server.js).
      if (r === 'replace') {
        call('update_library_entry', imp.id, 'replace');
        IW.toast('Updated to ' + IW.fmtVersion(src.version), 'fa-circle-arrow-up');
        return imp;
      }
      if (r === 'sep') {
        var added = call('update_library_entry', imp.id, 'separate');
        IW.toast('Added ' + IW.fmtVersion(src.version) + ' alongside your ' + IW.fmtVersion(imp.version), 'fa-circle-arrow-up');
        return added;
      }
      return null;
    });
  };
})(window.IW);
