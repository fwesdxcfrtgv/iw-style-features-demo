/* =============================================================================
   profile.js — NEW page: #/user/<name>, a player's public profile.

   #help WHAT IT IS
   Clicking any username anywhere (world rows, style cards, the style viewer,
   "Edited style based on … by X", the picker) opens this page. On the live
   site, clicking an author's name in the world browser only filters the
   list to that author's worlds; this page replaces that behaviour.

   Layout, top to bottom:
     • Name, avatar initial, member-since date.
     • Public stats: Worlds created, Styles published, Total turns played
       (across all their worlds) and Images generated with their styles.
       Nothing private (credits, ongoing games, followers) is shown.
     • A Worlds / Styles switch for the browse section.
     • World Showcase or Style Showcase (whichever is selected): up to 4
       items the player pins to the top. On your own profile each item in
       the list has an "Add to showcase" button and each pinned one an ✕;
       empty slots say how to fill them. Other players' showcases are
       read-only.
     • Everything they've published, with a sort and the world browser's
       pager. World rows copy the world browser (cover, title + version,
       heart, "by Name · N turns played", tags, description, then
       "Created · Updated · Report"); style cards are the same cards as
       Community Styles.

   #help FAKED HERE
   Worlds are generated (js/data.js, IW.db.communityWorlds) because the demo has no
   world data. Other players' showcase picks are preset. Showcase changes
   only live in memory. On the site, showcases would be two short ordered
   lists of ids on the user record.

   #integrate NEW full-page form ProfilePage, fed by ONE call: NEW
   get_author_profile (server.js). EXTEND WorldBrowser.Worlds.WorldTemplate
   .author_link_click: today it raises x-author-search (the list filters to
   that author); it opens ProfilePage instead. World rows reuse the EXISTING
   WorldTemplate look. Showcase edits: NEW set_profile_showcase.
============================================================================= */

(function (IW) {
  'use strict';
  var esc = IW.esc;
  var lib = IW.lib;
  var MAX = IW.SHOWCASE_MAX;

  // Per-profile browse state, kept while you move between profiles.
  var views = {};
  function viewFor(name) {
    return views[name] || (views[name] = { tab: 'worlds', page: 1, perPage: 20, sort: 'played', sample: 'Knight' });
  }

  var WORLD_SORTS = [
    { id: 'played', label: 'Most played', key: function (w) { return w.turns; } },
    { id: 'newest', label: 'Newest', key: function (w) { return w.createdAt; } },
    { id: 'updated', label: 'Updated recently', key: function (w) { return w.updatedAt; } },
  ];
  var STYLE_SORTS = [
    { id: 'played', label: 'Most added', key: function (s) { return s.adds; } },
    { id: 'liked', label: 'Most liked', key: function (s) { return s.likes; } },
    { id: 'newest', label: 'Newest', key: function (s) { return s.publishedAt; } },
    { id: 'updated', label: 'Updated recently', key: function (s) { return s.updatedAt; } },
  ];

  function worldTagChips(tags) {
    return tags.map(function (t) {
      var d = IW.WORLD_TAGS.find(function (x) { return x.name === t; });
      return '<span class="tag-chip">' + (d ? d.icon : '') + ' ' + esc(t) + '</span>';
    }).join('');
  }

  // One world, as a row of the world browser. Used here and on the home page.
  // opts: { showcase: 'in' | 'out' | null }  (own profile only)
  IW.worldRow = function (w, opts) {
    opts = opts || {};
    return '<div class="world-row pw-row" data-wid="' + w.id + '">' +
      '<img src="' + w.img + '" alt="">' +
      '<div><h3>' + esc(w.title) + ' <em>v' + w.version.toFixed(2) + '</em> ' +
        '<button class="heart-btn' + (w.liked ? ' on' : '') + '" title="Favourite"><i class="fa-' + (w.liked ? 'solid' : 'regular') + ' fa-heart"></i></button></h3>' +
        '<div class="by">by ' + IW.userLink(w.author) + ' &nbsp;&middot; ' + IW.fmtNum(w.turns) + ' turns played</div>' +
        '<div class="pw-tags">' + worldTagChips(w.tags) + '</div>' +
        '<p>' + esc(w.text) + '</p>' +
        IW.datesLine(w.createdAt, w.updatedAt, '“' + w.title + '” by ' + w.author, 'world') +
      '</div>' +
      '<div class="world-actions"><button class="btn-gold sm w-play"><i class="fa-solid fa-play"></i> Play "' + esc(w.title) + '"</button>' +
        '<div class="pw-links"><button class="linkbtn w-copy"><i class="fa-regular fa-copy"></i> Make copy</button>' +
        '<button class="linkbtn w-share"><i class="fa-solid fa-share"></i> Share</button></div>' +
        (opts.showcase ? '<button class="btn small sc-toggle' + (opts.showcase === 'in' ? ' on' : '') + '" data-sc="' + w.id + '">' +
          (opts.showcase === 'in' ? '<i class="fa-solid fa-star"></i>In your showcase' : '<i class="fa-regular fa-star"></i>Add to showcase') + '</button>' : '') +
      '</div></div>';
  };
  // #integrate EXISTING WorldTemplate buttons: favourite (heart), Play,
  //       Make copy (CommunityWorld.copy), Share (sharing_flows).
  IW.wireWorldRow = function (el, redraw) {
    var id = el.getAttribute('data-wid');
    IW.$('.heart-btn', el).onclick = function () { IW.server.call('toggle_world_favourite', id); redraw(); };
    IW.$('.w-play', el).onclick = function () { IW.demoOnly('Playing a world'); };
    IW.$('.w-copy', el).onclick = function () { IW.demoOnly('Copying a world'); };
    IW.$('.w-share', el).onclick = function () { IW.toast('Share link copied (demo)', 'fa-link'); };
  };

  function statTile(icon, label, value, help) {
    return '<div class="pf-stat" title="' + help + '"><i class="fa-solid ' + icon + '"></i><div class="v">' + value + '</div><div class="l">' + label + '</div></div>';
  }

  IW.pages['/user'] = {
    render: function (root) {
      var name = IW.routeArg || '';
      var me = name === IW.ME.name;

      function draw() {
        var prof = IW.server.call('get_author_profile', name);   // #integrate NEW get_author_profile
        if (!prof) {
          root.innerHTML = '<div class="page"><a class="back-link" href="#/styles"><i class="fa-solid fa-arrow-left"></i>&nbsp; Back to Community styles</a>' +
            '<h1 class="page-title">Player not found</h1><p class="center">No one called <b>' + esc(name) + '</b> has published anything.</p></div>';
          return;
        }
        var worlds = prof.worlds, styles = prof.styles;
        var v = viewFor(name);
        var isW = v.tab === 'worlds';
        var turns = prof.turns, images = prof.images;
        var sorts = isW ? WORLD_SORTS : STYLE_SORTS;
        if (!sorts.some(function (x) { return x.id === v.sort; })) v.sort = sorts[0].id;
        var sort = sorts.find(function (x) { return x.id === v.sort; });
        var list = (isW ? worlds : styles).slice().sort(function (a, b) { return sort.key(b) - sort.key(a); });
        var scIds = isW ? prof.worldShowcase : prof.styleShowcase;
        // #integrate NEW set_profile_showcase (own profile only).
        function saveShowcase() { IW.server.call('set_profile_showcase', isW ? 'worlds' : 'styles', scIds); draw(); }

        root.innerHTML =
          '<div class="page profile">' +
          '<a class="back-link" href="#/styles"><i class="fa-solid fa-arrow-left"></i>&nbsp; Back to Community styles</a>' +
          '<div class="pf-head"><div class="pf-avatar">' + esc(name.charAt(0).toUpperCase()) + '</div>' +
            '<div><h1 class="pf-name">' + esc(name) + (me ? ' <span class="pf-you">You</span>' : '') + ' <span class="new-badge">New</span></h1>' +
            '<div class="pf-since">Member since ' + IW.fmtDate(prof.joinedAt).replace(/^\d+ /, '') + '</div>' +
            (me ? '<div class="pf-since">This is your public profile. Everyone sees it this way, apart from the showcase buttons.</div>' : '') + '</div></div>' +
          '<div class="pf-stats">' +
            statTile('fa-earth-americas', 'Worlds created', IW.fmtNum(worlds.length), 'Published worlds') +
            statTile('fa-palette', 'Styles created', IW.fmtNum(styles.length), 'Published image styles') +
            statTile('fa-rotate', 'Total turns played', IW.fmtNum(turns), 'Turns played by everyone, across all of ' + esc(name) + '’s worlds') +
            statTile('fa-image', 'Images generated with styles', IW.fmtNum(images), 'Pictures drawn by everyone using ' + esc(name) + '’s styles') +
          '</div>' +
          '<div class="pf-tabs"><button class="pf-tab' + (isW ? ' on' : '') + '" data-tab="worlds"><i class="fa-solid fa-earth-americas"></i>Worlds <span>' + worlds.length + '</span></button>' +
            '<button class="pf-tab' + (!isW ? ' on' : '') + '" data-tab="styles"><i class="fa-solid fa-palette"></i>Styles <span>' + styles.length + '</span></button></div>' +
          showcaseHtml(isW, scIds, worlds, styles, v) +
          '<div class="pf-list-h"><h2>All ' + (isW ? 'worlds' : 'styles') + '</h2>' +
            '<div class="pf-list-tools">' + (!isW ? '<button class="sample-select pf-sample"><i class="fa-regular fa-image"></i>Sample image: ' + v.sample + ' <i class="fa-solid fa-caret-down" style="font-size:11px"></i></button>' : '') +
            '<select class="field pf-sort">' + sorts.map(function (x) { return '<option value="' + x.id + '"' + (x.id === v.sort ? ' selected' : '') + '>' + x.label + '</option>'; }).join('') + '</select></div></div>' +
          '<div class="cs-pager top"></div>' +
          '<div class="pf-list ' + (isW ? 'pf-worlds' : 'cs-grid') + '"></div>' +
          '<div class="cs-pager bottom"></div>' +
          '</div>';

        var shown = IW.pager(root, v, list, draw);
        IW.$('.pf-list', root).innerHTML = shown.map(function (it) {
          var sc = me ? (scIds.indexOf(it.id) >= 0 ? 'in' : 'out') : null;
          return isW ? IW.worldRow(it, { showcase: sc }) : IW.styleCard(it, v.sample, sc ? pinBtn(it.id, sc) : '');
        }).join('') || '<div class="cs-empty">Nothing published yet.</div>';

        // Wiring
        IW.$$('.pf-tab', root).forEach(function (t) {
          t.onclick = function () { v.tab = t.getAttribute('data-tab'); v.page = 1; draw(); };
        });
        IW.$('.pf-sort', root).onchange = function (e) { v.sort = e.target.value; v.page = 1; draw(); };
        var smp = IW.$('.pf-sample', root);
        if (smp) smp.onclick = function (e) {
          IW.popMenu(e.currentTarget, IW.SAMPLES.map(function (sm) {
            return { label: sm.id, icon: sm.id === v.sample ? 'fa-check' : 'fa-image', cls: sm.id === v.sample ? 'on' : '',
              run: function () { v.sample = sm.id; draw(); } };
          }));
        };
        IW.$$('.pw-row', root).forEach(function (el) { IW.wireWorldRow(el, draw); });
        IW.$$('.cs-card', root).forEach(function (el) { IW.wireStyleCard(el, draw); });
        IW.$$('.sc-tile', root).forEach(function (el) {
          var open = IW.$('.sc-open', el);
          if (open) open.onclick = function () {
            var id = el.getAttribute('data-id');
            if (isW) IW.demoOnly('Playing a world');
            else IW.openViewer(lib.community(id), { onChange: draw });
          };
        });
        // Showcase add / remove (own profile only).
        IW.$$('[data-sc]', root).forEach(function (b) {
          b.onclick = function (e) {
            e.stopPropagation();
            var id = b.getAttribute('data-sc');
            var i = scIds.indexOf(id);
            if (i >= 0) scIds.splice(i, 1);
            else if (scIds.length >= MAX) { IW.toast('Your showcase holds ' + MAX + '. Remove one first.', 'fa-circle-info'); return; }
            else scIds.push(id);
            saveShowcase();
          };
        });
        wireShowcaseDrag(root, scIds, saveShowcase);
      }

      IW.pages['/user'].refresh = draw;
      draw();
    },
  };

  function pinBtn(id, state) {
    return '<button class="pin-btn' + (state === 'in' ? ' on' : '') + '" data-sc="' + id + '" title="' + (state === 'in' ? 'Remove from your showcase' : 'Add to your showcase') + '">' +
      '<i class="fa-' + (state === 'in' ? 'solid' : 'regular') + ' fa-star"></i></button>';
  }

  function showcaseHtml(isW, ids, worlds, styles, v) {
    var name = IW.routeArg, me = name === IW.ME.name;
    if (!ids.length && !me) return '';
    var title = isW ? 'World Showcase' : 'Style Showcase';
    var tiles = ids.map(function (id, i) {
      var it = isW ? worlds.find(function (w) { return w.id === id; }) : styles.find(function (s) { return s.id === id; });
      return '<div class="sc-tile" data-id="' + id + '" data-i="' + i + '"' + (me ? ' draggable="true"' : '') + '>' +
        '<div class="sc-pic sc-open">' + (isW ? '<img src="' + it.img + '" alt="">' : IW.styleImg(it, v.sample)) +
          (me ? '<button class="sc-x" data-sc="' + id + '" title="Remove from showcase"><i class="fa-solid fa-xmark"></i></button>' : '') +
          (me ? '<span class="sc-grip" title="Drag to reorder"><i class="fa-solid fa-grip-lines"></i></span>' : '') + '</div>' +
        '<div class="sc-title sc-open">' + esc(isW ? it.title : it.name) + '</div>' +
        '<div class="sc-sub">' + (isW ? IW.fmtNum(it.turns) + ' turns played' : IW.modelById(it.model).name + ' &middot; <i class="fa-solid fa-plus"></i> ' + IW.fmtNum(it.adds)) + '</div></div>';
    });
    if (me) for (var k = ids.length; k < MAX; k++) {
      tiles.push('<div class="sc-tile empty"><div class="sc-pic"><i class="fa-regular fa-star"></i><span>Empty slot</span></div>' +
        '<div class="sc-sub">' + (isW ? 'Use “Add to showcase” on a world below' : 'Use the ☆ on a style below') + '</div></div>');
    }
    return '<div class="showcase"><div class="sc-h"><i class="fa-solid fa-star"></i>' + title +
      (me ? '<span class="sc-note">' + ids.length + ' of ' + MAX + ' &middot; drag to reorder</span>' : '') + '</div>' +
      '<div class="sc-row">' + tiles.join('') + '</div></div>';
  }

  // Reorder pinned items by dragging (own profile). save() stores and redraws.
  function wireShowcaseDrag(root, ids, save) {
    var from = null;
    IW.$$('.sc-tile[draggable]', root).forEach(function (t) {
      t.addEventListener('dragstart', function (e) { from = +t.getAttribute('data-i'); t.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(from)); });
      t.addEventListener('dragend', function () { t.classList.remove('dragging'); });
      t.addEventListener('dragover', function (e) { if (from === null) return; e.preventDefault(); t.classList.add('drop-on'); });
      t.addEventListener('dragleave', function () { t.classList.remove('drop-on'); });
      t.addEventListener('drop', function (e) {
        e.preventDefault();
        var to = +t.getAttribute('data-i');
        if (from !== null && from !== to) { var x = ids.splice(from, 1)[0]; ids.splice(to, 0, x); }
        from = null; save();
      });
    });
  }
})(window.IW);
