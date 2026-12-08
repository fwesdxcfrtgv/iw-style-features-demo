/* =============================================================================
   share.js — the Share dialog, and the page a share link opens (#/shared/<code>).

   #help WHAT IS NEW HERE vs. THE LIVE SITE
   • The dialog copies the live style share dialog step for step:
     "Preparing your share link" (a short progress bar while the server
     checks the style) → "Your share link is ready!" with the link,
     Copy link and Show QR code.
   • Two kinds of link, as the site already has for styles and worlds:
       private style   → the existing style share link: whoever follows it
                         gets an independent copy, frozen at today's version.
       published style → the listing's link: always the LATEST version, the
                         way a community world's share link works.
   • A dead link says so. On the live site an old world link loads the page
     with no message at all (seen live, capture 07). Here it says "This style
     is no longer published", and tells players who already have it that
     their copy still works.

   #integrate EXISTING services.style_share_dialogs.share_style (dialog),
   ImageStyle.start_share (private links), and the /shared/<code> route.
   NEW share_link_for_listing and resolve_share (see server.js).
============================================================================= */

(function (IW) {
  'use strict';
  var esc = IW.esc;

  // A QR-looking pattern made from the link text. DEMO ONLY: not scannable.
  // #integrate EXISTING the share dialog's real QR code.
  function fakeQr(text) {
    var n = 25, cells = '', h = 7;
    for (var i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 1000003;
    function finder(x, y) { return x < 7 && y < 7 || x >= n - 7 && y < 7 || x < 7 && y >= n - 7; }
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var on;
      if (finder(x, y)) {
        var fx = x >= n - 7 ? x - (n - 7) : x, fy = y >= n - 7 ? y - (n - 7) : y;
        on = fx === 0 || fx === 6 || fy === 0 || fy === 6 || (fx >= 2 && fx <= 4 && fy >= 2 && fy <= 4);
      } else { h = (h * 1103515245 + 12345) % 2147483648; on = h % 100 < 46; }
      if (on) cells += '<rect x="' + x + '" y="' + y + '" width="1" height="1"/>';
    }
    return '<svg class="qr" viewBox="-2 -2 ' + (n + 4) + ' ' + (n + 4) + '"><rect x="-2" y="-2" width="' + (n + 4) + '" height="' + (n + 4) + '" fill="#fff"/><g fill="#111">' + cells + '</g></svg>';
  }

  // style: one of your own styles, or a published listing.
  IW.openShare = function (style) {
    var layer = IW.openModal({ cls: 'narrow share-modal', html:
      '<div class="modal-title" style="font-size:24px">Preparing your share link</div>' +
      '<div class="dialog-body"><div class="sub">Checking the style before making its link…</div>' +
      '<div class="task-bar"><div class="task-fill"></div></div></div>' });
    var fill = IW.$('.task-fill', layer.box);
    requestAnimationFrame(function () { fill.style.width = '100%'; });
    setTimeout(function () {
      if (IW.topModal() !== layer) return;
      // #integrate EXISTING ImageStyle.start_share / NEW share_link_for_listing.
      var link = IW.server.call('start_share', style.id);
      var what = link.published
        ? 'Anyone following the link will have the <b>latest version</b> of “' + esc(link.name) + '” added to their styles, and will see future updates.'
        : 'Anyone with this link can add an <b>independent copy</b> of “' + esc(link.name) + '” to their own styles. Changing or deleting your style later on won’t affect anyone else’s copy.';
      layer.box.innerHTML =
        '<div class="modal-title" style="font-size:24px">Your share link is ready!</div>' +
        '<div class="dialog-body"><div class="share-url"><input class="field" readonly value="' + esc(link.url) + '">' +
        '<button class="btn small copy"><i class="fa-regular fa-copy"></i>Copy link</button></div>' +
        '<div class="sub" style="margin-top:10px">' + what + '</div>' +
        '<div class="qr-host" hidden>' + fakeQr(link.url) + '</div>' +
        '<div class="demo-note" style="margin-top:12px"><i class="fa-solid fa-flask"></i> <b>Demo:</b> the link isn’t real. ' +
        '<a class="open-link">Open it here</a> to see what a player who follows it gets.</div></div>' +
        '<div class="modal-actions"><button class="btn plain qr-btn"><i class="fa-solid fa-qrcode"></i>Show QR code</button><button class="btn solid done">Done</button></div>';
      IW.$('.copy', layer.box).onclick = function () {
        var inp = IW.$('.share-url input', layer.box);
        inp.select();
        try { navigator.clipboard.writeText(inp.value); } catch (e) { /* demo */ }
        IW.toast('Link copied', 'fa-link');
      };
      IW.$('.qr-btn', layer.box).onclick = function (e) {
        var q = IW.$('.qr-host', layer.box); q.hidden = !q.hidden;
        e.currentTarget.innerHTML = '<i class="fa-solid fa-qrcode"></i>' + (q.hidden ? 'Show QR code' : 'Hide QR code');
      };
      IW.$('.open-link', layer.box).onclick = function () { location.hash = '#/shared/' + link.code; };
      IW.$('.done', layer.box).onclick = function () { layer.close(); };
    }, 1300);
    return layer;
  };

  // ---------------------------------------------------------------------------
  // The page a share link opens: #/shared/<code>
  // #help On the site a style link opens the picker on a preview of the
  //       style first (a world link adds the world at once). The demo shows
  //       the same choice as a page: preview, then Add to your styles.
  // ---------------------------------------------------------------------------
  IW.pages['/shared'] = {
    render: function (root) {
      var code = IW.routeArg || '';
      function draw() {
        // #integrate NEW resolve_share (EXTEND the /shared/<code> route).
        var r = IW.server.call('resolve_share', code);
        var body;
        if (r.status === 'ok') {
          var s = r.style, kind = IW.lib.kindOf(s), mine = kind === 'own' || IW.lib.isMine(s);
          var inLib = kind === 'community' && IW.lib.inLibrary(s.id);
          body = '<div class="shared-card"><div class="style-pic">' + IW.styleImg(s, 'Knight') + '</div><div>' +
            '<h2>' + esc(s.name) + ' <em class="muted">' + IW.fmtVersion(s.version) + '</em></h2>' +
            '<div class="muted">' + IW.modelById(s.model).name + ' &middot; by ' + IW.userLink(s.author) + '</div>' +
            '<div class="vh-tags" style="margin:8px 0">' + IW.tagChips(s.tags) + '</div>' +
            '<p>' + (kind === 'community' ? 'This is a published style: adding it keeps it linked to its author, so you’ll see when there’s a new version.'
              : 'Adding this style gives you an independent copy. The author’s later changes won’t reach it.') + '</p>' +
            '<div class="shared-actions">' +
              (mine ? '<span class="muted"><i class="fa-solid fa-user"></i> This is your own style.</span>'
                : inLib ? '<span class="muted"><i class="fa-solid fa-check"></i> Already in your styles.</span>'
                : '<button class="btn solid add"><i class="fa-solid fa-plus"></i>Add to your styles</button>') +
              '<button class="btn view">Details</button></div></div></div>';
        } else if (r.status === 'gone') {
          body = '<div class="dead-link"><i class="fa-solid fa-link-slash"></i><h2>This style is no longer published</h2>' +
            '<p>Its author has deleted or unpublished it, so it can’t be added any more.</p>' +
            (r.held ? '<p><b>You already have it:</b> your copy in Imported styles still works, and any games using it keep their pictures.</p>' : '') +
            '<a class="btn-gold sm" href="#/styles"><i class="fa-solid fa-palette"></i>Browse Community styles</a></div>';
        } else {
          body = '<div class="dead-link"><i class="fa-solid fa-link-slash"></i><h2>This link doesn’t lead anywhere</h2>' +
            '<p>Check that you copied the whole link.</p><a class="btn-gold sm" href="#/styles">Browse Community styles</a></div>';
        }
        root.innerHTML = '<div class="page"><a class="back-link" href="#/styles"><i class="fa-solid fa-arrow-left"></i>&nbsp; Community styles</a>' +
          '<h1 class="page-title">Shared style</h1>' + body + '</div>';
        var add = IW.$('.add', root);
        if (add) add.onclick = function () {
          if (kind === 'community') IW.lib.addToLibrary(s, 'link');
          else IW.server.call('duplicate_style', s.id);
          IW.toast('Added “' + esc(s.name) + '” to your styles', 'fa-plus');
          draw();
        };
        var vw = IW.$('.view', root);
        if (vw) vw.onclick = function () { IW.openViewer(s, { onChange: draw }); };
      }
      IW.pages['/shared'].refresh = draw;
      draw();
    },
  };
})(window.IW);
