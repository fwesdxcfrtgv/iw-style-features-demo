/* =============================================================================
   home.js — a static mock of the site's home page ("Start New Game").

   #help This page is scenery: it exists so the demo opens somewhere familiar
   and the main menu has a natural place to live. Everything here except the
   menu is inert and shows a "not part of this demo" note when clicked. World
   pictures and titles are the site's own example worlds (from the saved
   home page).

   #help NEW: a short "Community Worlds" list (top 5 by turns played) under
   the example worlds, so author names can be clicked from the home page
   too. Clicking a name opens that player's profile (js/profile.js) instead
   of filtering the list, which is what the live site does today.

   #integrate EXISTING WorldBrowser page. Nothing to build here except the
   author links (see profile.js) and the menu item (app.js).
============================================================================= */

(function (IW) {
  'use strict';

  var worlds = [
    { img: 'assets/official/worlds/college-of-magic.webp', title: 'College of Magic', ver: 'v2.23',
      text: 'Embark on a mystical journey as a new student at the College of Magic. Pursue the study of magic while trying to uncover the dark secret at the heart of the college - and perhaps find romance along the way.' },
    { img: 'assets/official/worlds/outbreak.jpg', title: 'Outbreak', ver: '',
      text: 'After a weekend of drowning your sorrows, you step outside to find the city overrun by the undead. Can you survive the zombie apocalypse, find allies, and secure a safe haven?' },
    { img: 'assets/official/worlds/tortuga.jpg', title: 'Tortuga', ver: '',
      text: 'Play as the victim of a shipwreck, washed ashore on the famous pirate den of Tortuga. Will you be able to survive and escape the island? Will you avoid the pirate crews, fight them - or join them?' },
  ];

  function worldRow(w) {
    return '<div class="world-row">' +
      '<img src="' + w.img + '" alt="">' +
      '<div><h3>' + w.title + (w.ver ? ' <em>' + w.ver + '</em>' : '') + '</h3><p>' + w.text + '</p></div>' +
      '<div class="world-actions"><button class="btn-gold sm inert"><i class="fa-solid fa-play"></i> Play "' + w.title + '"</button>' +
      '<button class="linkbtn inert"><i class="fa-regular fa-copy"></i> Make copy</button></div></div>';
  }

  IW.pages['/'] = {
    render: function (root) {
      root.innerHTML =
        '<div class="page">' +
        '<a class="back-link inert"><i class="fa-solid fa-arrow-left"></i>&nbsp; Back to current adventure</a>' +
        '<h1 class="page-title">Start New Game</h1>' +
        '<h2 style="font-size:24px;margin:0 0 18px">Select your world</h2>' +
        '<p>Example worlds are listed below - if you\'re a new player, you may want to pick one of those first to see how the game works.</p>' +
        '<p>Creating your own adventure is half the fun of Infinite Worlds. You can create any adventure you\'ve ever dreamed of - the system only needs a few words of guidance. You can also manually edit adventures to get them exactly how you want them.</p>' +
        '<div class="center" style="margin:30px 0"><button class="btn-gold inert">Create your own adventure</button></div>' +
        '<p class="gold-italic">Infinite Worlds is designed to allow you to build great adventures and share them with your friends and communities.</p>' +
        '<p class="gold-italic">You even get bonus credits whenever someone plays one of your shared adventures! Read more about the bonus credit system in the FAQ.</p>' +
        // NEW: a pointer to the feature, so a first-time visitor finds it.
        '<div class="demo-callout"><i class="fa-solid fa-palette"></i><div><b>Demo:</b> open <b>Menu → Community styles</b> to see the new style features, ' +
        'or jump straight to <a href="#/styles">Community styles</a> · <a href="#/tester">Style Bulk Tester</a>.</div></div>' +
        '<div class="section-h"><i class="fa-solid fa-chevron-down"></i>Example Worlds</div>' +
        worlds.map(worldRow).join('') +
        '<div class="section-h"><i class="fa-solid fa-chevron-down"></i>Community Worlds</div>' +
        '<p>These are worlds built and shared by other players. <span class="new-badge">New</span> Click an author’s name to see their profile.</p>' +
        '<div class="home-cw"></div>' +
        '</div>';
      function drawCw() {
        var top = IW.server.call('top_community_worlds', 5);   // #integrate EXISTING CommunityWorld view
        var host = IW.$('.home-cw', root);
        host.innerHTML = top.map(function (w) { return IW.worldRow(w); }).join('');
        IW.$$('.pw-row', host).forEach(function (el) { IW.wireWorldRow(el, drawCw); });
      }
      drawCw();
      IW.$$('.inert', root).forEach(function (el) {
        el.addEventListener('click', function () { IW.demoOnly(); });
      });
    },
  };
})(window.IW);
