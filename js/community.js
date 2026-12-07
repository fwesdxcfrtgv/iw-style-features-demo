/* =============================================================================
   community.js — NEW pages:
     #/styles      Browse Community Styles
     #/my-styles   Manage your community styles (+ Edit Tags, Stats popups)

   #help DESIGN NOTES
   • The page copies the "Community Worlds" section of the home page (search
     box, sort dropdown with a one-line explanation, "Filter by tags") so it
     feels native. The results are a grid of style cards rather than world
     rows, because a style is judged by its picture.
   • Sort options (agreed): Trending (default), Newest, Most liked, Most added,
     Updated recently, Liked (only styles you've liked), and NEW:
     Consistency Rating, Quality Rating, Aesthetic Rating (star ratings; see
     IW.ratingScore in style-editor.js). With a rating sort on, each card
     shows that rating.
   • Search looks at names, all four prompts, and author names.
   • "Hide edited styles" hides styles customised from someone else's style.
   • Cards: picture (chosen sample scene) with the version on it; name and
     model; author, and a branch icon if it's based on another style; then
     ♥ likes (click to like), + adds (click to add to your library), and a
     globe for how many worlds use it as their default style (read-only).

   • Each card ends with "Created: 7 Mar 2026 · Updated: 9 Apr 2026 ⚑ Report",
     copied from the foot of a world's description in the world browser.
     Updated only shows if the style changed on a later day.
   • Author names (and "based on" style names) are links: see app.js.

   • Page navigation (top and bottom) copies the world browser's pager:
     "1-20 of 1,267   Page Size [20]   Prev 1 2 3 4 5 Next". Page sizes are
     20 / 40 / 60 / 80 / 100. Any change to search, sort or filters goes
     back to page 1. On the site, paging would be done by the server query.

   #help FAKED HERE
   • "Trending" is a stored number per style. On the site it would be
     something like likes + adds over the last 7 days, decayed by age.
   • All counts are invented and change only in memory.
============================================================================= */

(function (IW) {
  'use strict';
  var esc = function (s) { return IW.esc(s == null ? '' : s); };
  var lib = IW.lib;

  var SORTS = [
    { id: 'trending', label: 'Trending', help: 'Styles gaining likes and adds fastest right now.' },
    { id: 'newest', label: 'Newest', help: 'Most recently published first.' },
    { id: 'liked-most', label: 'Most liked', help: 'All-time likes.' },
    { id: 'added-most', label: 'Most added', help: 'How many players have added the style to their library.' },
    { id: 'updated', label: 'Updated recently', help: 'Styles whose authors published a new version most recently.' },
    { id: 'liked-mine', label: 'Liked', help: 'Only the styles you’ve liked.' },
    // NEW: star-rating sorts. Ranked by a weighted average, so a handful of
    // votes can't beat a style rated well by hundreds of players.
    { id: 'r-consistency', label: 'Consistency Rating', help: 'Highest Consistency rating from players who use the style.', rating: 'consistency' },
    { id: 'r-quality', label: 'Quality Rating', help: 'Highest Quality rating from players who use the style.', rating: 'quality' },
    { id: 'r-aesthetic', label: 'Aesthetic Rating', help: 'Highest Aesthetic rating from players who use the style.', rating: 'aesthetic' },
  ];

  var view = { search: '', sort: 'trending', model: 'all', tags: [], hideEdited: false, sample: 'Knight', tagsOpen: false, page: 1, perPage: 20 };
  var PAGE_SIZES = [20, 40, 60, 80, 100];

  // The world browser's pager: range, page size, Prev, a window of 5 page
  // numbers around the current page, Next. Prev/Next hide when unusable.
  // #help Shared with the profile page: any state object with page/perPage.
  function pagerHtml(total, view) {
    var pages = Math.max(1, Math.ceil(total / view.perPage));
    var from = total ? (view.page - 1) * view.perPage + 1 : 0;
    var to = Math.min(total, view.page * view.perPage);
    var start = Math.max(1, Math.min(view.page - 2, pages - 4));
    var end = Math.min(pages, start + 4);
    var nums = '';
    for (var n = start; n <= end; n++) nums += '<button class="pg-btn' + (n === view.page ? ' active' : '') + '" data-page="' + n + '">' + n + '</button>';
    return '<span class="pg-range">' + IW.fmtNum(from) + '-' + IW.fmtNum(to) + ' of ' + IW.fmtNum(total) + '</span>' +
      '<label class="pg-size">Page Size <select class="pg-size-sel">' + PAGE_SIZES.map(function (z) {
        return '<option' + (z === view.perPage ? ' selected' : '') + '>' + z + '</option>';
      }).join('') + '</select></label>' +
      (view.page > 1 ? '<button class="pg-btn" data-page="' + (view.page - 1) + '">Prev</button>' : '') +
      nums +
      (view.page < pages ? '<button class="pg-btn" data-page="' + (view.page + 1) + '">Next</button>' : '');
  }
  // Fills every .cs-pager inside root and wires it. Returns the slice to show.
  IW.pager = function (root, view, list, draw) {
    var pages = Math.max(1, Math.ceil(list.length / view.perPage));
    if (view.page > pages) view.page = pages;
    IW.$$('.cs-pager', root).forEach(function (pg) {
      pg.innerHTML = list.length ? pagerHtml(list.length, view) : '';
      IW.$$('.pg-btn', pg).forEach(function (b) {
        b.onclick = function () {
          view.page = +b.getAttribute('data-page');
          draw();
          // From the bottom pager, jump back up to the first row.
          if (pg.classList.contains('bottom')) IW.$('.cs-pager.top', root).scrollIntoView({ block: 'start' });
        };
      });
      var sz = IW.$('.pg-size-sel', pg);
      if (sz) sz.onchange = function () {
        // Keep the first item on screen in view when the size changes.
        var first = (view.page - 1) * view.perPage;
        view.perPage = +sz.value;
        view.page = Math.floor(first / view.perPage) + 1;
        draw();
      };
    });
    return list.slice((view.page - 1) * view.perPage, view.page * view.perPage);
  };

  function results() {
    var q = view.search.trim().toLowerCase();
    var list = IW.community.filter(function (s) {
      if (view.model !== 'all' && s.model !== view.model) return false;
      if (view.hideEdited && s.basedOn) return false;
      if (view.sort === 'liked-mine' && !s.liked) return false;
      for (var i = 0; i < view.tags.length; i++) if (s.tags.indexOf(view.tags[i]) < 0) return false;
      if (q) {
        var hay = [s.name, s.author, s.charStart, s.charEnd, s.sceneStart, s.sceneEnd].join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    var key = {
      'trending': function (s) { return s.trending; },
      'newest': function (s) { return s.publishedAt; },
      'liked-most': function (s) { return s.likes; },
      'added-most': function (s) { return s.adds; },
      'updated': function (s) { return s.updatedAt; },
      'liked-mine': function (s) { return s.likes; },
      'r-consistency': function (s) { return IW.ratingScore(s, 'consistency'); },
      'r-quality': function (s) { return IW.ratingScore(s, 'quality'); },
      'r-aesthetic': function (s) { return IW.ratingScore(s, 'aesthetic'); },
    }[view.sort];
    return list.sort(function (a, b) { return key(b) - key(a); });
  }

  // #help Also used by the profile page (IW.styleCard / IW.wireStyleCard).
  // ratingKey: when set, the card shows that star rating (rating sorts).
  function card(s, sample, extra, ratingKey) {
    var inLib = lib.inLibrary(s.id);
    var mine = lib.isMine(s);
    return '<div class="cs-card" data-id="' + s.id + '">' +
      '<div class="style-pic open-view">' + IW.styleImg(s, sample || view.sample) + (extra || '') +
        '<span class="ver-on-pic">' + IW.fmtVersion(s.version) + '</span>' +
        (mine ? '<span class="mine-on-pic">Yours</span>' : '') + '</div>' +
      '<div class="cs-name open-view">' + esc(s.name) + ' <span class="cs-model">(' + IW.modelById(s.model).name + ')</span></div>' +
      '<div class="cs-by">by ' + IW.userLink(s.author) +
        (s.basedOn ? ' <span class="edited-ico" title="Edited style based on “' + esc(s.basedOn.name) + '” by ' + esc(s.basedOn.author) + '"><i class="fa-solid fa-code-branch"></i></span>' : '') + '</div>' +
      '<div class="stat-bar">' +
        '<button class="stat like' + (s.liked ? ' on' : '') + '" title="' + (s.liked ? 'Unlike' : 'Like') + '"><i class="fa-' + (s.liked ? 'solid' : 'regular') + ' fa-heart"></i><span>' + IW.fmtNum(s.likes) + '</span></button>' +
        '<button class="stat add' + (inLib ? ' on' : '') + '"' + (mine ? ' disabled' : '') + ' title="' + (mine ? 'Your own style' : inLib ? 'In your styles — click to remove' : 'Add to your styles') + '"><i class="fa-solid ' + (inLib ? 'fa-check' : 'fa-plus') + '"></i><span>' + IW.fmtNum(s.adds) + '</span></button>' +
        '<span class="stat" title="Default style of ' + s.worldUses + ' worlds"><i class="fa-solid fa-earth-americas"></i><span>' + IW.fmtNum(s.worldUses) + '</span></span>' +
      '</div>' +
      (ratingKey ? '<div class="cs-rating" title="' + IW.RATING_CRITERIA.find(function (k) { return k.id === ratingKey; }).label + ' rating">' +
        IW.starsHtml(IW.ratingAvg(s, ratingKey)) + '<b>' + IW.ratingAvg(s, ratingKey).toFixed(1) + '</b> <span>(' + IW.fmtNum(s.ratings[ratingKey].count) + ')</span></div>' : '') +
      IW.datesLine(s.publishedAt, s.updatedAt, '“' + s.name + '” by ' + s.author, 'card') +
      '</div>';
  }
  IW.styleCard = card;

  function wireCard(el, draw) {
    var s = lib.community(el.getAttribute('data-id'));
    IW.$$('.open-view', el).forEach(function (o) {
      o.onclick = function () { IW.openViewer(s, { onChange: draw }); };
    });
    IW.$('.stat.like', el).onclick = function () { lib.toggleLike(s); draw(); };
    IW.$('.stat.add', el).onclick = function () {
      if (lib.isMine(s)) return;
      if (lib.inLibrary(s.id)) {
        IW.confirm('Remove from your styles?', 'Remove <b>' + esc(s.name) + '</b> from your Imported styles?', 'Remove', 'danger').then(function (ok) {
          if (ok) { lib.importedCopies(s.id).forEach(lib.removeFromLibrary); draw(); }
        });
      } else {
        lib.addToLibrary(s);
        IW.toast('Added “' + esc(s.name) + '” to your Imported styles', 'fa-plus');
        draw();
      }
    };
  }
  IW.wireStyleCard = wireCard;

  // ---------------------------------------------------------------------------
  // Browse Community Styles
  // ---------------------------------------------------------------------------
  IW.pages['/styles'] = {
    render: function (root) {
      root.innerHTML =
        '<div class="page">' +
        '<a class="back-link" href="#/"><i class="fa-solid fa-arrow-left"></i>&nbsp; Back to Start New Game</a>' +
        '<h1 class="page-title">Community Styles <span class="new-badge big">New</span></h1>' +
        '<p class="center">These are image styles built and shared by other players. Like the ones you love, and add any of them to your own styles.</p>' +
        '<div class="cs-top-buttons">' +
          '<button class="btn-gold sm open-picker"><i class="fa-solid fa-swatchbook"></i>View or edit your styles</button>' +
          '<a class="btn-gold sm" href="#/my-styles"><i class="fa-solid fa-globe"></i>Manage your community styles</a>' +
        '</div>' +
        '<div class="cs-controls">' +
          '<input class="field cs-search" placeholder="Search names, prompts and authors" value="' + esc(view.search) + '">' +
          '<select class="field cs-sort">' + SORTS.map(function (s) { return '<option value="' + s.id + '"' + (s.id === view.sort ? ' selected' : '') + '>' + s.label + '</option>'; }).join('') + '</select>' +
          '<div class="sort-help"></div>' +
          '<div class="cs-row">' +
            '<div class="model-chips"><span class="lbl">Model</span><button class="chip' + (view.model === 'all' ? ' on' : '') + '" data-model="all">All</button>' +
              IW.MODELS.map(function (m) { return '<button class="chip' + (view.model === m.id ? ' on' : '') + '" data-model="' + m.id + '">' + m.name + '</button>'; }).join('') + '</div>' +
            '<button class="sample-select cs-sample"><i class="fa-regular fa-image"></i>Sample image: <span class="sv"></span> <i class="fa-solid fa-caret-down" style="font-size:11px"></i></button>' +
          '</div>' +
          '<label class="checkline"><input type="checkbox" class="hide-edited"' + (view.hideEdited ? ' checked' : '') + '> Hide edited styles <span class="edited-ico"><i class="fa-solid fa-code-branch"></i></span></label>' +
          '<div class="tags-toggle"><i class="fa-solid fa-caret-right"></i> Filter by tags <span class="tag-count"></span></div>' +
          '<div class="tag-filter-box" hidden></div>' +
        '</div>' +
        '<div class="cs-pager top"></div>' +
        '<div class="cs-grid"></div>' +
        '<div class="cs-pager bottom"></div>' +
        '</div>';
      wire(root);
    },
  };

  function wire(root) {
    function draw() {
      var list = results();
      var s = SORTS.find(function (x) { return x.id === view.sort; });
      IW.$('.sort-help', root).innerHTML = esc(s.help) + ' <i class="fa-solid fa-circle-info"></i>';
      IW.$('.sv', root).textContent = view.sample;
      IW.$('.tag-count', root).textContent = view.tags.length ? '(' + view.tags.length + ')' : '';
      var shown = IW.pager(root, view, list, draw);
      IW.$('.cs-grid', root).innerHTML = list.length ? shown.map(function (x) { return card(x, null, '', s.rating); }).join('') :
        '<div class="cs-empty">' + (view.sort === 'liked-mine' ? 'You haven’t liked any styles that match.' : 'No styles match. Try fewer tags or a different search.') + '</div>';
      IW.$$('.cs-card', root).forEach(function (el) { wireCard(el, draw); });
    }
    function drawTags() {
      var box = IW.$('.tag-filter-box', root);
      box.hidden = !view.tagsOpen;
      IW.$('.tags-toggle i', root).className = 'fa-solid ' + (view.tagsOpen ? 'fa-caret-down' : 'fa-caret-right');
      box.innerHTML = IW.TAGS.map(function (t) {
        return '<button class="tag-chip toggle' + (view.tags.indexOf(t.name) >= 0 ? ' on' : '') + '" data-tag="' + esc(t.name) + '">' + t.icon + ' ' + esc(t.name) + '</button>';
      }).join('') + (view.tags.length ? '<button class="linkbtn clear-tags">Clear</button>' : '');
      IW.$$('[data-tag]', box).forEach(function (b) {
        b.onclick = function () {
          var t = b.getAttribute('data-tag');
          view.tags = view.tags.indexOf(t) >= 0 ? view.tags.filter(function (x) { return x !== t; }) : view.tags.concat(t);
          view.page = 1;
          drawTags(); draw();
        };
      });
      var cl = IW.$('.clear-tags', box);
      if (cl) cl.onclick = function () { view.tags = []; view.page = 1; drawTags(); draw(); };
    }

    IW.$('.cs-search', root).addEventListener('input', function (e) { view.search = e.target.value; view.page = 1; draw(); });
    IW.$('.cs-sort', root).addEventListener('change', function (e) { view.sort = e.target.value; view.page = 1; draw(); });
    IW.$('.hide-edited', root).addEventListener('change', function (e) { view.hideEdited = e.target.checked; view.page = 1; draw(); });
    IW.$$('[data-model]', root).forEach(function (c) {
      c.onclick = function () {
        view.model = c.getAttribute('data-model');
        view.page = 1;
        IW.$$('[data-model]', root).forEach(function (x) { x.classList.toggle('on', x === c); });
        draw();
      };
    });
    IW.$('.cs-sample', root).onclick = function (e) {
      IW.popMenu(e.currentTarget, IW.SAMPLES.map(function (sm) {
        return { label: sm.id, icon: sm.id === view.sample ? 'fa-check' : 'fa-image', cls: sm.id === view.sample ? 'on' : '',
          run: function () { view.sample = sm.id; draw(); } };
      }));
    };
    IW.$('.tags-toggle', root).onclick = function () { view.tagsOpen = !view.tagsOpen; drawTags(); };
    IW.$('.open-picker', root).onclick = function () { IW.openPicker({ mode: 'apply' }); };
    IW.refreshCommunity = draw;
    IW.pages['/styles'].refresh = draw;
    drawTags();
    draw();
  }

  // ---------------------------------------------------------------------------
  // Manage your community styles
  // #help Mirrors "Manage your community worlds". Each published style has:
  //       Update (opens the editor), Edit Tags, Share, Delete, Stats.
  // ---------------------------------------------------------------------------
  function myListings() {
    return IW.community.filter(lib.isMine).sort(function (a, b) { return b.updatedAt - a.updatedAt; });
  }
  function ownFor(listing) {
    return IW.myStyles.find(function (s) { return s.publishedId === listing.id; });
  }

  IW.pages['/my-styles'] = {
    render: function (root) {
      function draw() {
        var list = myListings();
        root.innerHTML =
          '<div class="page">' +
          '<a class="back-link" href="#/styles"><i class="fa-solid fa-arrow-left"></i>&nbsp; Back to Community styles</a>' +
          '<h1 class="page-title">Your Community Styles</h1>' +
          '<p class="center">Styles you’ve published. To publish another, open it in <a class="open-picker">your styles</a>, then use <b>Publish</b> in the editor.</p>' +
          '<p class="center"><a href="' + IW.profileHash(IW.ME.name) + '"><i class="fa-solid fa-id-badge"></i> View your public profile</a> &middot; choose which styles to showcase there.</p>' +
          (list.length ? list.map(row).join('') : '<div class="cs-empty">You haven’t published any styles yet.</div>') +
          '</div>';
        IW.$('.open-picker', root).onclick = function () { IW.openPicker({ mode: 'apply' }); };
        IW.$$('.ms-row', root).forEach(function (el) {
          var l = lib.community(el.getAttribute('data-id'));
          IW.$('.m-update', el).onclick = function () {
            var own = ownFor(l);
            if (!own) { IW.toast('The library copy of this style was deleted', 'fa-triangle-exclamation'); return; }
            IW.openEditor(own, { onSaved: draw });
          };
          IW.$('.m-tags', el).onclick = function () { editTags(l, draw); };
          IW.$('.m-share', el).onclick = function () { IW.toast('Share link copied (demo)', 'fa-link'); };
          IW.$('.m-stats', el).onclick = function () { openStats(l); };
          IW.$('.m-delete', el).onclick = function () {
            IW.confirm('Delete style', 'Are you sure you wish to delete “' + esc(l.name) + '”? This cannot be un-done.', 'Delete', 'danger').then(function (ok) {
              if (!ok) return;
              lib.deleteListing(l);
              IW.toast('Deleted “' + esc(l.name) + '” from Community styles');
              draw();
            });
          };
          IW.$('.ms-pic', el).onclick = function () { IW.openViewer(l, { onChange: draw }); };
        });
      }
      IW.pages['/my-styles'].refresh = draw;
      draw();
    },
  };

  function row(l) {
    return '<div class="ms-row" data-id="' + l.id + '">' +
      '<div class="ms-pic">' + IW.styleImg(l, 'Knight') + '</div>' +
      '<div class="ms-main">' +
        '<h3>' + esc(l.name) + ' <em>' + IW.fmtVersion(l.version) + '</em></h3>' +
        '<div class="by">' + IW.modelById(l.model).name + ' &middot; <i class="fa-solid fa-heart"></i> ' + IW.fmtNum(l.likes) +
          ' &middot; <i class="fa-solid fa-plus"></i> ' + IW.fmtNum(l.adds) + ' added &middot; <i class="fa-solid fa-earth-americas"></i> ' + IW.fmtNum(l.worldUses) + ' worlds</div>' +
        '<div class="ms-tags">' + (l.tags.length ? IW.tagChips(l.tags) : '<span class="muted">No tags</span>') + '</div>' +
        (l.basedOn ? '<div style="margin-top:6px">' + IW.basedOnLine(l.basedOn) + '</div>' : '') +
        '<div class="ms-dates">Published: ' + IW.fmtDate(l.publishedAt) + ' &middot; Updated: ' + IW.fmtDate(l.updatedAt) + '</div>' +
      '</div>' +
      '<div class="ms-actions">' +
        '<button class="btn-gold sm m-update"><i class="fa-solid fa-pen"></i>Update</button>' +
        '<div class="ms-links">' +
          '<button class="linkbtn m-tags"><i class="fa-solid fa-tags"></i>Edit Tags</button>' +
          '<button class="linkbtn m-share"><i class="fa-solid fa-share"></i>Share</button>' +
          '<button class="linkbtn m-stats"><i class="fa-solid fa-chart-column"></i>Stats</button>' +
          '<button class="linkbtn m-delete danger-link"><i class="fa-solid fa-trash"></i>Delete</button>' +
        '</div>' +
      '</div></div>';
  }

  function editTags(l, done) {
    var sel = l.tags.slice();
    var layer = IW.openModal({ cls: 'narrow', html:
      '<div class="modal-title" style="font-size:24px">Edit tags</div>' +
      '<div class="dialog-body"><b>' + esc(l.name) + '</b><div class="sub" style="margin-bottom:12px">Tags change how people find your style. Changing them doesn’t create a new version.</div>' +
      '<div class="tag-host"></div></div>' +
      '<div class="modal-actions"><button class="btn plain cancel">Cancel</button><button class="btn solid save">Save tags</button></div>' });
    IW.tagSelect(IW.$('.tag-host', layer.box), sel, function (t) { sel = t; });
    IW.$('.cancel', layer.box).onclick = function () { layer.close(); };
    IW.$('.save', layer.box).onclick = function () {
      if (!sel.length) { IW.toast('A published style needs at least one tag', 'fa-triangle-exclamation'); return; }
      l.tags = sel.slice();
      var own = ownFor(l); if (own) own.tags = sel.slice();
      layer.close(); IW.toast('Tags saved'); done();
    };
  }

  // ---------------------------------------------------------------------------
  // Stats popup (agreed: basic). Totals + a 30-day chart of pictures drawn.
  // #help Every number is derived from the fake counts so it looks consistent.
  //       Real values would come from the site's generation log by style id.
  // ---------------------------------------------------------------------------
  function openStats(l) {
    var cost = IW.modelById(l.model).cost;
    var daily = IW.fakeDaily(l.likes + l.adds, 30);
    var images = IW.styleImages(l);
    var turns = Math.round(images / 1.27);
    var players = Math.round(l.adds * 0.85 + l.worldUses * 6);
    var avg = (images / turns).toFixed(2);
    function tile(icon, label, value, help) {
      return '<div class="st-tile" title="' + help + '"><div class="st-label"><i class="fa-solid ' + icon + '"></i>' + label + '</div><div class="st-value">' + value + '</div></div>';
    }
    var max = Math.max.apply(null, daily);
    var W = 620, H = 150, bw = W / daily.length;
    var bars = daily.map(function (v, i) {
      var h = Math.max(2, (v / max) * (H - 24));
      return '<rect x="' + (i * bw + 2).toFixed(1) + '" y="' + (H - h).toFixed(1) + '" width="' + (bw - 4).toFixed(1) + '" height="' + h.toFixed(1) + '" rx="2"><title>Day ' + (i + 1) + ': ' + v + ' pictures</title></rect>';
    }).join('');
    var layer = IW.openModal({ cls: 'stats-modal', html:
      '<div class="modal-title" style="font-size:26px">Stats</div>' +
      '<div class="dialog-body"><div class="st-head"><b>' + esc(l.name) + '</b> <span class="muted">' + IW.fmtVersion(l.version) + ' &middot; ' + IW.modelById(l.model).name + ' &middot; all time</span></div>' +
      '<div class="st-grid">' +
        tile('fa-heart', 'Likes', IW.fmtNum(l.likes), 'Players who liked it') +
        tile('fa-plus', 'Added to libraries', IW.fmtNum(l.adds), 'Players who added it to their styles') +
        tile('fa-earth-americas', 'Worlds using it', IW.fmtNum(l.worldUses), 'Worlds with this as their default style') +
        tile('fa-image', 'Images generated', IW.fmtNum(images), 'Pictures drawn with this style') +
        tile('fa-coins', 'Credits spent', IW.fmtNum(images * cost), 'Images generated × ' + cost + ' credits (' + IW.modelById(l.model).name + ')') +
        tile('fa-users', 'Unique players', IW.fmtNum(players), 'Different players who generated a picture with it') +
        tile('fa-rotate', 'Avg. generations per turn', avg, 'Pictures per story turn. Close to 1 means players usually keep the first picture; higher means they regenerate to get one they like.') +
      '</div>' +
      '<div class="st-chart-h">Images generated per day <span class="muted">(last 30 days)</span></div>' +
      '<svg class="st-chart" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' + bars + '</svg>' +
      '<div class="st-axis"><span>30 days ago</span><span>Today</span></div>' +
      '<div class="ed-explain" style="margin-top:10px"><i class="fa-solid fa-circle-info"></i> Demo numbers. On the site these come from the image-generation log.</div>' +
      '</div><div class="modal-actions"><button class="btn close">Close</button></div>' });
    IW.$('.close', layer.box).onclick = function () { layer.close(); };
  }
})(window.IW);
