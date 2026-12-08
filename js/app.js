/* =============================================================================
   app.js — the demo's shell: page routing, top bar, main menu, dialogs, toasts.

   #help WHY A HASH ROUTER
   The demo must open by double-clicking index.html (file://) and also work on
   free static hosting (GitHub Pages). Hash routes (#/styles, #/tester …) work
   in both with no server. The real site has no router: every page change is
   an open_form (TopBar.navigation.open_page), so none of the routing here
   carries over. #integrate EXISTING TopBar.navigation.open_page for every
   page below, and add each NEW page to TopBar/page_policy.py
   (PAGE_LEAVE_POLICY) or tests/unit/test_top_bar_pages.py fails.

   Routes:
     #/            Home page mock (Start New Game)
     #/styles      NEW  Browse Community Styles
     #/my-styles   NEW  Manage your community styles
     #/tester      NEW  Style Bulk Tester
     #/user/<name> NEW  A player's public profile (worlds + styles)
     #/shared/<code>    What a style share link opens (js/share.js)
   On the site each becomes a full-page form: CommunityStylesPage,
   ManageCommunityStyles, StyleBulkTesterPage, ProfilePage (names are
   suggestions). The home page is the site's existing WorldBrowser.
============================================================================= */

window.IW = window.IW || {};

(function (IW) {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  IW.$ = $; IW.$$ = $$;

  // ---------------------------------------------------------------------------
  // Small helpers
  // ---------------------------------------------------------------------------
  IW.fmtVersion = function (v) { return v === null || v === undefined ? '' : 'v' + Number(v).toFixed(2); };
  IW.fmtNum = function (n) { return Number(n).toLocaleString('en-US'); };
  // "7 Jan 2025" / "12 Feb 2026", as the world browser shows dates. Built by
  // hand because some browsers write September as "Sept" in en-GB.
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  IW.fmtDate = function (t) {
    var d = new Date(t);
    return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
  };
  IW.uid = function (p) { return (p || 'x') + Math.random().toString(36).slice(2, 9); };

  // ---------------------------------------------------------------------------
  // Toasts
  // ---------------------------------------------------------------------------
  IW.toast = function (msg, icon, cls) {
    var wrap = $('.toast-wrap');
    var t = document.createElement('div');
    t.className = 'toast ' + (cls || '');
    t.innerHTML = '<i class="fa-solid ' + (icon || 'fa-check') + '"></i>' + msg;
    wrap.appendChild(t);
    setTimeout(function () { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; }, 2600);
    setTimeout(function () { t.remove(); }, 3000);
  };
  // #help Anything that exists on the real site but is outside this demo
  //       says so instead of silently doing nothing.
  IW.demoOnly = function (what) {
    IW.toast((what ? what + ' — ' : '') + 'not part of this demo', 'fa-circle-info', 'demo');
  };

  // ---------------------------------------------------------------------------
  // NEW: links to people and styles, usable anywhere.
  // #help Every username on the site becomes a link to that player's profile
  //       (#/user/<name>). On the live site, clicking a name in the world
  //       browser only filters the list to that author; this replaces that.
  //       A style name link (e.g. in "Edited style based on ...") opens that
  //       style. One delegated click handler serves every link, including
  //       ones drawn later, so callers only need IW.userLink / IW.styleLink.
  // ---------------------------------------------------------------------------
  var NO_PROFILE = { 'Infinite Worlds': true };   // official content, no profile page
  IW.userLink = function (name, cls) {
    var n = IW.esc(name || '');
    if (!name || NO_PROFILE[name]) return '<b class="' + (cls || '') + '">' + n + '</b>';
    return '<a class="user-link ' + (cls || '') + '" data-user="' + n + '" title="View ' + n + '’s profile">' + n + '</a>';
  };
  IW.styleLink = function (id, name) {
    return '<a class="style-link" data-style="' + IW.esc(id || '') + '" title="Open this style">' + IW.esc(name || '') + '</a>';
  };
  IW.profileHash = function (name) { return '#/user/' + encodeURIComponent(name); };
  // Capture phase, so a link inside a clickable card follows the link
  // instead of also selecting / opening the card. Also serves Report buttons.
  document.addEventListener('click', function (e) {
    if (!e.target.closest) return;
    var u = e.target.closest('[data-user]');
    var st = e.target.closest('[data-style]');
    var rp = e.target.closest('[data-report]');
    if (!u && !st && !rp) return;
    e.preventDefault(); e.stopPropagation();
    if (rp) { IW.openReport(rp.getAttribute('data-report')); return; }
    if (u) {
      var h = IW.profileHash(u.getAttribute('data-user'));
      if (location.hash === h) { IW.closeAllModals(); window.scrollTo(0, 0); }
      else location.hash = h;
      return;
    }
    var s = IW.lib.findAny(st.getAttribute('data-style'));
    if (!s) { IW.toast('That style is no longer published', 'fa-circle-info'); return; }
    IW.openViewer(s, { onChange: function () { if (current && current.refresh) current.refresh(); } });
  }, true);

  // ---------------------------------------------------------------------------
  // NEW: "Created / Updated / Report" footer, copied from the world browser
  // ("World Browser Supplied Information.png"). Updated only shows when the
  // item was changed on a later day than it was created, as on the site.
  // ---------------------------------------------------------------------------
  IW.datesLine = function (created, updated, what, cls) {
    var same = IW.fmtDate(created) === IW.fmtDate(updated || created);
    return '<div class="dates-line ' + (cls || '') + '">' +
      '<span class="dl-date">Created: ' + IW.fmtDate(created) + '</span>' +
      (same ? '' : '<span class="dl-date"><span class="dl-dot">&middot;</span>Updated: ' + IW.fmtDate(updated) + '</span>') +
      '<button class="report-btn" data-report="' + IW.esc(what || 'item') + '" title="Report"><i class="fa-regular fa-flag"></i>Report</button></div>';
  };
  // #help The report form is a guess at sensible reasons.
  // #integrate EXISTING WorldBrowser/Worlds/report_world_dialog.py: reuse it
  //       for styles (its reasons, limits and wording from
  //       services.report_flows), sending NEW submit_style_report.
  IW.openReport = function (what) {
    var reasons = ['Sexual content involving minors', 'Copies another player’s work without credit', 'Hateful or harassing content',
      'Misleading name, tags or pictures', 'Spam', 'Something else'];
    var layer = IW.openModal({ cls: 'narrow', html:
      '<div class="modal-title" style="font-size:24px">Report</div>' +
      '<div class="dialog-body"><div class="sub" style="margin-bottom:10px">Reporting <b>' + IW.esc(what) + '</b>. Reports go to the moderators; the author isn’t told who sent them.</div>' +
      reasons.map(function (r, i) { return '<label class="checkline report-reason"><input type="radio" name="rr" value="' + i + '"> ' + r + '</label>'; }).join('') +
      '<textarea class="field report-details" rows="3" placeholder="Anything the moderators should know (optional)"></textarea></div>' +
      '<div class="modal-actions"><button class="btn plain cancel">Cancel</button><button class="btn solid send" disabled>Send report</button></div>' });
    $$('input[name=rr]', layer.box).forEach(function (r) { r.onchange = function () { $('.send', layer.box).disabled = false; }; });
    $('.cancel', layer.box).onclick = function () { layer.close(); };
    $('.send', layer.box).onclick = function () {
      IW.server.call('submit_report', what, +$('input[name=rr]:checked', layer.box).value, $('.report-details', layer.box).value);
      layer.close(); IW.toast('Report sent (demo only: nothing was sent)', 'fa-flag');
    };
  };

  // ---------------------------------------------------------------------------
  // Credits (top bar). The Bulk Tester and preview drawing spend them.
  // #integrate EXISTING TopBar credit display (TopBar.status_sync). The
  //       server charges; the page only shows the balance it sends back.
  // ---------------------------------------------------------------------------
  IW.renderCredits = function () {
    var el = $('#credit-count');
    if (el) el.textContent = IW.fmtNum(IW.server.call('get_credits'));
  };
  // Show a new balance after a charge, with a brief flash.
  IW.showCredits = function (balance) {
    $('#credit-count').textContent = IW.fmtNum(balance);
    var c = $('.credits');
    c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash');
  };

  // ---------------------------------------------------------------------------
  // Modal stack. Several layers can be open (picker → editor → confirm).
  // Escape closes only the top one, as on the real site (IS-86).
  // #integrate EXISTING anvil alert() / Components.house_dialog (ask, tell);
  //       the site already stacks dialogs this way.
  // ---------------------------------------------------------------------------
  var stack = [];
  IW.openModal = function (opts) {
    var back = document.createElement('div');
    back.className = 'modal-backdrop' + (stack.length ? ' top-layer' : '');
    back.style.zIndex = 100 + stack.length * 10;
    var box = document.createElement('div');
    box.className = 'modal ' + (opts.cls || '');
    box.innerHTML = opts.html || '';
    back.appendChild(box);
    document.body.appendChild(back);
    document.body.classList.add('modal-open');
    var layer = {
      back: back, box: box, onClose: opts.onClose,
      close: function () { IW.closeModal(layer); },
    };
    stack.push(layer);
    if (opts.dismissOnBackdrop !== false) {
      back.addEventListener('mousedown', function (e) { if (e.target === back) layer.close(); });
    }
    return layer;
  };
  IW.closeModal = function (layer) {
    var i = stack.indexOf(layer);
    if (i < 0) return;
    stack.splice(i, 1);
    layer.back.remove();
    if (!stack.length) document.body.classList.remove('modal-open');
    if (layer.onClose) layer.onClose();
    // When the last dialog closes, let the page behind redraw (counts,
    // newly published styles, library state may all have changed).
    if (!stack.length && current && current.refresh && !routing) current.refresh();
  };
  IW.closeAllModals = function () { while (stack.length) IW.closeModal(stack[stack.length - 1]); };
  IW.topModal = function () { return stack[stack.length - 1]; };

  // A dialog with a message and a row of buttons. Resolves with the chosen id.
  // buttons: [{ id, label, cls }]
  IW.ask = function (title, bodyHtml, buttons) {
    return new Promise(function (resolve) {
      var html =
        '<div class="modal-title" style="font-size:24px">' + title + '</div>' +
        '<div class="dialog-body">' + bodyHtml + '</div>' +
        '<div class="modal-actions">' +
        buttons.map(function (b) {
          return '<button class="btn ' + (b.cls || '') + '" data-id="' + b.id + '">' + b.label + '</button>';
        }).join('') + '</div>';
      var done = false;
      var layer = IW.openModal({ html: html, cls: 'narrow', onClose: function () { if (!done) resolve(null); } });
      $$('[data-id]', layer.box).forEach(function (b) {
        b.addEventListener('click', function () { done = true; layer.close(); resolve(b.getAttribute('data-id')); });
      });
    });
  };
  IW.confirm = function (title, bodyHtml, okLabel, okCls) {
    return IW.ask(title, bodyHtml, [
      { id: 'cancel', label: 'Cancel', cls: 'plain' },
      { id: 'ok', label: okLabel || 'OK', cls: okCls || 'primary' },
    ]).then(function (r) { return r === 'ok'; });
  };

  // ---------------------------------------------------------------------------
  // Pop-up menus (card "⋮" menus, sample picker). items: [{label, icon, cls, run} | 'sep']
  // ---------------------------------------------------------------------------
  var openMenu = null;
  // An item with `desc` and no icon renders as a two-line entry (title +
  // small description), like the site's "Add filter" menu.
  IW.popMenu = function (anchor, items, menuCls) {
    IW.closePopMenu();
    var m = document.createElement('div');
    m.className = 'pop-menu ' + (menuCls || '');
    m.innerHTML = items.map(function (it, i) {
      if (it === 'sep') return '<div class="sep"></div>';
      if (it.desc && !it.icon) {
        return '<div class="pm pm-desc ' + (it.cls || '') + '" data-i="' + i + '"><div class="pm-t">' + it.label + '</div><div class="pm-d">' + it.desc + '</div></div>';
      }
      return '<div class="pm ' + (it.cls || '') + '" data-i="' + i + '"><i class="fa-solid ' + (it.icon || 'fa-circle') + '"></i>' + it.label + '</div>';
    }).join('');
    document.body.appendChild(m);
    var r = anchor.getBoundingClientRect();
    var left = Math.min(r.left, window.innerWidth - m.offsetWidth - 8);
    var top = r.bottom + 4;
    if (top + m.offsetHeight > window.innerHeight - 8) top = Math.max(8, r.top - m.offsetHeight - 4);
    m.style.left = left + 'px';
    m.style.top = top + 'px';
    $$('.pm', m).forEach(function (el) {
      el.addEventListener('click', function (e) {
        e.stopPropagation();
        var it = items[+el.getAttribute('data-i')];
        IW.closePopMenu();
        if (it.run) it.run();
      });
    });
    openMenu = m;
  };
  IW.closePopMenu = function () { if (openMenu) { openMenu.remove(); openMenu = null; } };
  document.addEventListener('mousedown', function (e) {
    if (openMenu && !openMenu.contains(e.target)) IW.closePopMenu();
    var mm = $('.main-menu');
    if (mm && !mm.hidden && !mm.contains(e.target) && !e.target.closest('.menu-btn')) toggleMainMenu(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (openMenu) { IW.closePopMenu(); return; }
    var top = IW.topModal();
    if (top) {
      if (top.onEscape) top.onEscape(); else top.close();
    }
  });
  window.addEventListener('scroll', IW.closePopMenu, true);

  // ---------------------------------------------------------------------------
  // Main menu. One NEW item: "Community styles".
  // #help On the site this is TopBar's menu (form:TopBar, #729). The new item
  //       sits below Comic Maker, matching "Menu Button Example.png".
  // #integrate EXTEND TopBar menu: one new item opening CommunityStylesPage.
  // ---------------------------------------------------------------------------
  function toggleMainMenu(force) {
    var mm = $('.main-menu');
    var show = force === undefined ? mm.hidden : force;
    mm.hidden = !show;
    $('.menu-btn').classList.toggle('open', show);
  }
  function wireTopbar() {
    $('.menu-btn').addEventListener('click', function () { toggleMainMenu(); });
    $$('.logo').forEach(function (l) { l.addEventListener('click', function () { location.hash = '#/'; }); });
    $$('.main-menu .mi').forEach(function (mi) {
      mi.addEventListener('click', function () {
        toggleMainMenu(false);
        var go = mi.getAttribute('data-go');
        if (go) location.hash = go;
        else IW.demoOnly(mi.getAttribute('data-name'));
      });
    });
    // The account icon opens the account menu, as on the site (its menu
    // shows who's logged in, then Account and Log out). NEW item: "Your
    // public profile".
    // #integrate EXTEND TopBar._fill_profile_menu: add the "Your public
    //       profile" item (not for guests, who have no author name).
    $('.account').addEventListener('click', function (e) {
      IW.popMenu(e.currentTarget, [
        { label: '<span class="pm-who"><b>' + IW.esc(IW.ME.name) + '</b><small>Logged in</small></span>', icon: 'fa-circle-user', cls: 'pm-head' },
        'sep',
        { label: 'Account', icon: 'fa-gear', run: function () { IW.demoOnly('Account'); } },
        { label: 'Your public profile <span class="new-badge">New</span>', icon: 'fa-id-badge', run: function () { location.hash = IW.profileHash(IW.ME.name); } },
        { label: 'Log out', icon: 'fa-right-from-bracket', run: function () { IW.demoOnly('Log out'); } },
      ], 'account-menu');
    });
    $('.credits').addEventListener('click', function () { IW.demoOnly('Buying credits'); });

    // #help DEMO ONLY. All demo state lives in memory (js/data.js), so a
    //       reset is simply a page reload, pointed at the home page.
    //       Not part of the feature: drop it when building for real.
    $('.demo-reset').addEventListener('click', function () {
      IW.confirm('Reset the demo?',
        'This puts every style, like, library change, published style, Bulk Tester slot and credit back the way they were at the start, and returns you to the home page.',
        'Reset demo', 'danger').then(function (ok) {
        if (!ok) return;
        history.replaceState(null, '', location.pathname + location.search + '#/');
        location.reload();
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Router
  // ---------------------------------------------------------------------------
  IW.pages = {};
  var current = null;
  var routing = false;
  function route() {
    var h = location.hash.replace(/^#/, '') || '/';
    // "/user/Vesper" -> page "/user", argument "Vesper".
    var parts = h.split('/');
    IW.routeArg = null;
    var page = IW.pages[h];
    if (!page && parts.length > 2 && IW.pages['/' + parts[1]]) {
      page = IW.pages['/' + parts[1]];
      IW.routeArg = decodeURIComponent(parts.slice(2).join('/'));
    }
    page = page || IW.pages['/'];
    routing = true;
    IW.closeAllModals();
    routing = false;
    IW.closePopMenu();
    var mm = $('.main-menu');
    if (mm && !mm.hidden) toggleMainMenu(false);
    if (current && current.leave) current.leave();
    current = page;
    var root = $('#page');
    root.innerHTML = '';
    page.render(root);
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);

  // #help DEMO ONLY. Every visit starts as a fresh demo on the home page (the
  //       quick links and instructions), at the top. Browsers otherwise bring
  //       back the last page (#/styles …) and scroll position on reload or
  //       when a tab is restored. Not part of the feature.
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  if (location.hash && location.hash !== '#/') {
    history.replaceState(null, '', location.pathname + location.search + '#/');
  }
  // Coming back with the Back button can revive the old page from the
  // browser's cache with its old state; reload it so it starts fresh too.
  window.addEventListener('pageshow', function (e) {
    if (e.persisted) {
      history.replaceState(null, '', location.pathname + location.search + '#/');
      location.reload();
    }
  });

  document.addEventListener('DOMContentLoaded', function () {
    wireTopbar();
    IW.renderCredits();
    route();
  });
})(window.IW);
