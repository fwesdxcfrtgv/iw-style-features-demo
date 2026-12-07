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
     • A Publish section with a requirements checklist and a confirm popup.
     • Saving a published style asks: update the published style, or save an
       unpublished copy?
   View Style (NEW) is the editor's layout with every field read-only, plus a
   like / add-to-library / used-in-worlds bar, Customize, and — for an
   imported style whose author has published a newer version — Update Style.

   #help WHERE THIS LIVES ON THE SITE
   The picker, preview and editor are one Anvil form today
   (image style picker, "rebuilt for #716"). These additions slot into its
   editor layer; the read-only view is the same layer with inputs disabled.
============================================================================= */

(function (IW) {
  'use strict';
  var esc = function (s) { return IW.esc(s == null ? '' : s); };

  // ===========================================================================
  // Library: the few operations that change who-owns-what.
  // #help Each of these would be a server call on the real site.
  // ===========================================================================
  var lib = IW.lib = {};

  lib.community = function (id) { return IW.community.find(function (c) { return c.id === id; }); };
  lib.findAny = function (id) {
    return IW.myStyles.find(function (s) { return s.id === id; }) ||
      IW.imported.find(function (s) { return s.id === id; }) ||
      IW.standard.find(function (s) { return s.id === id; }) ||
      lib.community(id);
  };
  lib.kindOf = function (s) {
    if (IW.myStyles.indexOf(s) >= 0) return 'own';
    if (IW.imported.indexOf(s) >= 0) return 'imported';
    if (IW.standard.indexOf(s) >= 0) return 'standard';
    return 'community';
  };
  // The community listing behind a style (for imported / own-published).
  lib.listingFor = function (s) {
    var k = lib.kindOf(s);
    if (k === 'community') return s;
    if (k === 'imported') return lib.community(s.sourceId);
    if (k === 'own' && s.publishedId) return lib.community(s.publishedId);
    return null;
  };
  lib.isMine = function (c) { return c.authorId === IW.ME.id; };
  lib.importedCopies = function (cid) { return IW.imported.filter(function (i) { return i.sourceId === cid; }); };
  lib.inLibrary = function (cid) {
    var c = lib.community(cid);
    if (c && lib.isMine(c)) return true;
    return lib.importedCopies(cid).length > 0;
  };
  // NEW: the green arrow. The author's listing is newer than the copy you hold.
  lib.updateAvailable = function (imp) {
    var src = lib.community(imp.sourceId);
    if (!src || imp.superseded) return false;
    return src.version > imp.version + 0.0001;
  };

  lib.toggleLike = function (c) {
    c.liked = !c.liked;
    c.likes += c.liked ? 1 : -1;
    return c.liked;
  };

  // Add a community style to "Imported styles" as a frozen snapshot.
  lib.addToLibrary = function (c) {
    var snap = Object.assign({}, c, {
      id: IW.uid('i-'), sourceId: c.id, tags: c.tags.slice(), filters: JSON.parse(JSON.stringify(c.filters || [])),
    });
    IW.imported.push(snap);
    c.adds += 1;
    return snap;
  };
  lib.removeFromLibrary = function (imp) {
    IW.imported.splice(IW.imported.indexOf(imp), 1);
    var c = lib.community(imp.sourceId);
    if (c && !lib.importedCopies(c.id).length) c.adds = Math.max(0, c.adds - 1);
  };

  // Customize: an editable, unpublished copy in Your styles.
  // #help Attribution rule (agreed): a copy keeps "Based on <original> by
  //       <author>" — unless you copied your OWN style, in which case it is
  //       simply a new style of yours (and keeps whatever attribution the
  //       original already carried).
  lib.customize = function (s) {
    var k = lib.kindOf(s);
    var basedOn;
    if (k === 'own') basedOn = s.basedOn || null;
    else if (k === 'standard') basedOn = { id: s.id, name: s.name, author: 'Infinite Worlds' };
    else {
      var src = lib.listingFor(s) || s;
      basedOn = lib.isMine(src) ? (src.basedOn || null) : { id: src.id, name: src.name, author: src.author };
    }
    var copy = Object.assign({}, s, {
      id: IW.uid('m'), name: s.name + (k === 'own' ? ' (copy)' : ''), author: IW.ME.name, authorId: IW.ME.id,
      version: 1.00, tags: (s.tags || []).slice(), filters: JSON.parse(JSON.stringify(s.filters || [])),
      basedOn: basedOn, publishedId: null, publishedVersion: null, previewsReady: true,
      standard: false, sourceId: undefined, liked: false,
    });
    IW.myStyles.push(copy);
    return copy;
  };

  var FIELDS = ['name', 'model', 'version', 'tags', 'separate', 'upscale', 'filters', 'charStart', 'charEnd', 'sceneStart', 'sceneEnd', 'basedOn', 'thumb', 'num'];
  function copyFields(from, to) {
    FIELDS.forEach(function (f) { to[f] = Array.isArray(from[f]) ? JSON.parse(JSON.stringify(from[f])) : from[f]; });
  }

  // Publish an own style for the first time.
  lib.publish = function (own) {
    var listing = { id: 'c-' + own.id, likes: 0, adds: 0, worldUses: 0, trending: 100, liked: false, published: true,
      author: IW.ME.name, authorId: IW.ME.id, publishedAt: Date.now(), updatedAt: Date.now() };
    copyFields(own, listing);
    IW.community.push(listing);
    own.publishedId = listing.id;
    own.publishedVersion = own.version;
    return listing;
  };
  // Push an own style's current state to its listing. Everyone who imported
  // it now sees the green arrow (because listing.version > their copy).
  lib.updatePublished = function (own) {
    var listing = lib.community(own.publishedId);
    copyFields(own, listing);
    listing.updatedAt = Date.now();
    own.publishedVersion = own.version;
    return listing;
  };
  // Delete a listing (Manage → Delete). Your own library copy stays, now
  // unpublished. #help Players who imported it keep their snapshot.
  lib.deleteListing = function (listing) {
    IW.community.splice(IW.community.indexOf(listing), 1);
    IW.myStyles.forEach(function (s) { if (s.publishedId === listing.id) { s.publishedId = null; s.publishedVersion = null; } });
  };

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
  IW.samplesFor = samplesFor;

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
  IW.FILTER_TYPES = FILTER_TYPES;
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
  // Tag multi-select (NEW). Same look as world tags.
  // ===========================================================================
  IW.tagSelect = function (host, selected, onChange) {
    var sel = selected.slice();
    function draw() {
      host.innerHTML = '<div class="tag-select" tabindex="0">' +
        (sel.length ? IW.tagChips(sel, 'removable') : '<span class="ph">Choose tags…</span>') +
        '<i class="fa-solid fa-caret-down caret"></i></div>';
      IW.$('.tag-select', host).addEventListener('click', function (e) {
        var chip = e.target.closest('.tag-chip');
        if (chip) {
          var name = chip.textContent.trim().replace(/^\S+\s/, '');
          sel = sel.filter(function (t) { return t !== name; });
          onChange(sel.slice()); draw(); return;
        }
        openPanel();
      });
    }
    function openPanel() {
      IW.closePopMenu();
      var m = document.createElement('div');
      m.className = 'pop-menu tag-panel';
      m.innerHTML = '<input class="field tag-filter" placeholder="Search tags">' +
        '<div class="tag-grid">' + IW.TAGS.map(function (t) {
          return '<label class="tag-opt"><input type="checkbox" value="' + esc(t.name) + '"' + (sel.indexOf(t.name) >= 0 ? ' checked' : '') + '> ' + t.icon + ' ' + esc(t.name) + '</label>';
        }).join('') + '</div>';
      document.body.appendChild(m);
      var r = host.getBoundingClientRect();
      m.style.left = r.left + 'px';
      m.style.width = Math.max(320, r.width) + 'px';
      var top = r.bottom + 4;
      if (top + m.offsetHeight > window.innerHeight - 8) top = Math.max(8, r.top - m.offsetHeight - 4);
      m.style.top = top + 'px';
      IW.$$('input[type=checkbox]', m).forEach(function (cb) {
        cb.addEventListener('change', function () {
          if (cb.checked) sel.push(cb.value); else sel = sel.filter(function (t) { return t !== cb.value; });
          sel = IW.TAGS.map(function (t) { return t.name; }).filter(function (n) { return sel.indexOf(n) >= 0; });
          onChange(sel.slice()); draw();
        });
      });
      IW.$('.tag-filter', m).addEventListener('input', function (e) {
        var q = e.target.value.toLowerCase();
        IW.$$('.tag-opt', m).forEach(function (o) { o.style.display = o.textContent.toLowerCase().indexOf(q) >= 0 ? '' : 'none'; });
      });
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
  // EDIT STYLE (own styles)
  // ===========================================================================
  // opts: { isNew, onSaved(style) }
  IW.openEditor = function (style, opts) {
    opts = opts || {};
    var draft = JSON.parse(JSON.stringify(style));
    var original = JSON.stringify(style);
    var versionTyped = false;
    var layer = IW.openModal({ cls: 'editor', dismissOnBackdrop: false });

    function isDirty() { return JSON.stringify(draft) !== original; }
    // Re-render without jumping back to the top of the editor.
    function keepScroll(fn) {
      var sc = IW.$('.editor-scroll', layer.box);
      var top = sc ? sc.scrollTop : 0;
      fn();
      sc = IW.$('.editor-scroll', layer.box);
      if (sc) sc.scrollTop = top;
    }
    function costEach() { return IW.modelById(draft.model).cost; }

    function requirements() {
      return [
        { ok: !!draft.name.trim(), label: 'A style name' },
        { ok: !!draft.version && draft.version >= 0, label: 'A version number' },
        { ok: draft.tags.length > 0, label: 'At least one tag' },
        { ok: !!draft.previewsReady, label: 'All 5 preview pictures generated' },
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
        '<div class="ed-section">Prompt upscaling</div>' +
        '<div class="ed-explain">This option asks a small AI attached to the image generator to add detail to the prompt before creating the image. This tends to create dense and interesting images, but they may be less accurate to the story as a result (the AI literally makes stuff up). Leave off by default.</div>' +
        '<label class="checkline"><input type="checkbox" data-k="upscale"' + (draft.upscale ? ' checked' : '') + '> Rewrite the prompt in detail before drawing</label>' +
        '<div class="ed-section">Filters</div>' +
        '<div class="ed-explain">You can add optional filters which are applied in order, top to bottom. Drag the <i class="fa-solid fa-bars"></i> handle to change the order.</div>' +
        '<div class="filters-host">' + filterCards(draft.filters, false) + '</div>' +
        '<button class="btn small add-filter"><i class="fa-solid fa-plus"></i>Add filter</button>' +
        '<div class="ed-section">Previews</div>' +
        '<div class="previews-host">' + sampleStrip(draft, draft.previewsReady) + '</div>' +
        '<div class="regen-row"><button class="btn small regen">' + (draft.previewsReady ? 'Regenerate' : 'Generate previews') + '</button>' +
        '<span class="muted">' + costEach() * 5 + ' credits</span></div>' +
        '<div class="publish-host">' + publishSection() + '</div>' +
        '</div>' +
        '<div class="modal-actions"><button class="btn plain cancel">Cancel</button><button class="btn save">Save</button></div>';
      wire();
    }

    function refreshPublish() {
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
          });
        });
        IW.$$('.seg', card).forEach(function (b) {
          b.addEventListener('click', function () {
            f.mode = b.getAttribute('data-mode');
            IW.$$('.seg', card).forEach(function (x) { x.classList.toggle('on', x === b); });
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
          IW.spendCredits(cost);
          IW.toast('Previews generated (' + cost + ' credits). <span class="muted">Demo: existing sample pictures are reused.</span>', 'fa-image');
          render();
        }, 1400);
      });

      var pb = IW.$('.publish-btn', box);
      if (pb) pb.addEventListener('click', doPublish);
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

      function commit(target) {
        var keep = { id: target.id, publishedId: target.publishedId, publishedVersion: target.publishedVersion };
        Object.assign(target, JSON.parse(JSON.stringify(draft)), keep);
        if (opts.isNew && IW.myStyles.indexOf(target) < 0) IW.myStyles.push(target);
        return target;
      }

      // NEW: a published style asks what to do with the change.
      if (style.publishedId) {
        return IW.ask('Update your published style?',
          '<b>' + esc(style.name) + '</b> is published as ' + IW.fmtVersion(style.publishedVersion) + '.' +
          '<div class="sub"><b>Update published style</b> replaces the public version with ' + IW.fmtVersion(draft.version) +
          '. Everyone who added it will see an update arrow and can choose to take the new version.</div>' +
          '<div class="sub"><b>Save as unpublished copy</b> leaves the published style as it is and saves your changes as a new, private style.</div>',
          [{ id: 'cancel', label: 'Cancel', cls: 'plain' }, { id: 'copy', label: 'Save as unpublished copy' }, { id: 'update', label: 'Update published style', cls: 'solid' }]
        ).then(function (r) {
          if (r === 'update') {
            commit(style); lib.updatePublished(style);
            IW.toast('Saved and published ' + IW.fmtVersion(style.version));
          } else if (r === 'copy') {
            var copy = Object.assign(JSON.parse(JSON.stringify(draft)), {
              id: IW.uid('m'), name: draft.name + ' (copy)', version: 1.00, publishedId: null, publishedVersion: null,
            });
            IW.myStyles.push(copy);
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
      IW.ask('Publish this style?',
        'Are you sure you’re ready to publish <b>' + esc(draft.name) + '</b> (' + IW.modelById(draft.model).name + ')?' +
        '<div class="sub"><i class="fa-solid fa-lightbulb" style="color:var(--gold)"></i> A good style has been tested for consistency, and with different custom images — not only the five samples. ' +
        'The <b>Style Bulk Tester</b> makes that quick.</div>',
        [{ id: 'cancel', label: 'Not yet', cls: 'plain' }, { id: 'ok', label: 'Publish', cls: 'solid' }]
      ).then(function (r) {
        if (r !== 'ok') return;
        var keepOnSaved = opts.onSaved;
        opts.onSaved = null;
        var saved;
        if (isDirty()) {
          draft.version = nextVersion();
          var keep = { id: style.id, publishedId: null, publishedVersion: null };
          Object.assign(style, JSON.parse(JSON.stringify(draft)), keep);
          if (opts.isNew && IW.myStyles.indexOf(style) < 0) IW.myStyles.push(style);
        }
        saved = style;
        lib.publish(saved);
        opts.onSaved = keepOnSaved;
        finish();
        IW.toast('Published “' + esc(saved.name) + '” ' + IW.fmtVersion(saved.version) + ' to Community styles', 'fa-globe');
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
  //       Sorting uses a weighted average (see IW.ratingScore) so a style
  //       with one 5-star vote doesn't outrank one with 300 votes at 4.8.
  // ===========================================================================
  IW.ratingAvg = function (c, k) {
    var r = c.ratings && c.ratings[k];
    return r && r.count ? r.sum / r.count : 0;
  };
  var PRIOR_VOTES = 10, PRIOR_MEAN = 3.5;
  IW.ratingScore = function (c, k) {
    var r = c.ratings && c.ratings[k];
    if (!r) return 0;
    return (r.sum + PRIOR_VOTES * PRIOR_MEAN) / (r.count + PRIOR_VOTES);
  };
  lib.canRate = function (c) { return !!c && lib.inLibrary(c.id) && !lib.isMine(c); };
  lib.rate = function (c, k, stars) {
    var r = c.ratings[k], old = c.myRating[k] || 0;
    if (old) { r.sum -= old; r.count -= 1; }
    if (stars === old) stars = 0;            // click the same star again to clear
    if (stars) { r.sum += stars; r.count += 1; }
    c.myRating[k] = stars;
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
        '<div class="ed-section">Prompt upscaling</div>' +
        '<label class="checkline"><input type="checkbox" disabled' + (style.upscale ? ' checked' : '') + '> Rewrite the prompt in detail before drawing</label>' +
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
      if (r === 'replace') {
        var keepId = imp.id;
        Object.assign(imp, src, { id: keepId, sourceId: src.id, tags: src.tags.slice(), filters: JSON.parse(JSON.stringify(src.filters || [])) });
        IW.toast('Updated to ' + IW.fmtVersion(src.version), 'fa-circle-arrow-up');
        return imp;
      }
      if (r === 'sep') {
        imp.superseded = true;   // the old copy no longer shows the arrow
        var added = Object.assign({}, src, { id: IW.uid('i-'), sourceId: src.id, tags: src.tags.slice(), filters: JSON.parse(JSON.stringify(src.filters || [])) });
        IW.imported.splice(IW.imported.indexOf(imp) + 1, 0, added);
        IW.toast('Added ' + IW.fmtVersion(src.version) + ' alongside your ' + IW.fmtVersion(imp.version), 'fa-circle-arrow-up');
        return added;
      }
      return null;
    });
  };
})(window.IW);
