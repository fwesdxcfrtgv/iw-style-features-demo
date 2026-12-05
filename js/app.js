/* =============================================================================
   app.js — the demo's shell: page routing, top bar, main menu, dialogs, toasts.

   #help WHY A HASH ROUTER
   The demo must open by double-clicking index.html (file://) and also work on
   free static hosting (GitHub Pages). Hash routes (#/styles, #/tester …) work
   in both with no server. The real site uses Anvil's own routing instead, so
   none of this file carries over.

   Routes:
     #/            Home page mock (Start New Game)
     #/styles      NEW  Browse Community Styles
     #/my-styles   NEW  Manage your community styles
     #/tester      NEW  Style Bulk Tester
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
  IW.fmtDate = function (t) {
    return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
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
  // Credits (top bar). The Bulk Tester spends them.
  // ---------------------------------------------------------------------------
  IW.renderCredits = function () {
    var el = $('#credit-count');
    if (el) el.textContent = IW.fmtNum(IW.state.credits);
  };
  IW.spendCredits = function (n) {
    IW.state.credits -= n;
    IW.renderCredits();
    var c = $('.credits');
    c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash');
  };

  // ---------------------------------------------------------------------------
  // Modal stack. Several layers can be open (picker → editor → confirm).
  // Escape closes only the top one, as on the real site (IS-86).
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
  // ---------------------------------------------------------------------------
  function toggleMainMenu(force) {
    var mm = $('.main-menu');
    var show = force === undefined ? mm.hidden : force;
    mm.hidden = !show;
    $('.menu-btn').classList.toggle('open', show);
  }
  function wireTopbar() {
    $('.menu-btn').addEventListener('click', function () { toggleMainMenu(); });
    $('.logo').addEventListener('click', function () { location.hash = '#/'; });
    $$('.main-menu .mi').forEach(function (mi) {
      mi.addEventListener('click', function () {
        toggleMainMenu(false);
        var go = mi.getAttribute('data-go');
        if (go) location.hash = go;
        else IW.demoOnly(mi.getAttribute('data-name'));
      });
    });
    $('.account').addEventListener('click', function () { IW.demoOnly('Account'); });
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
    var page = IW.pages[h] || IW.pages['/'];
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

  document.addEventListener('DOMContentLoaded', function () {
    wireTopbar();
    IW.renderCredits();
    route();
  });
})(window.IW);
