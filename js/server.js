/* =============================================================================
   server.js — the demo's stand-in for the site's SERVER.

   #help WHY THIS FILE EXISTS
   Infinite Worlds is an Anvil app: its pages are Python (run in the browser
   by Skulpt) and every read or write of data goes through the server, either
   anvil.server.call('name', ...) or a @anvil.server.server_method on a model
   class such as services.model.ImageStyle. The browser never writes a data
   table row directly (ImageStyle's docstring: "every change ... is a server
   method that checks ownership itself").

   This demo copies that shape. Pages never touch the data (IW.db, in
   data.js); they call IW.server.call('<name>', ...), exactly as Anvil pages
   call anvil.server.call. Every function below is therefore one server
   method the site needs, and its `#integrate` note says which:

     #integrate EXISTING <name>  the site already has it; call that instead
     #integrate EXTEND <name>    the site has it; it needs a small addition
     #integrate NEW <name>       write it (a Python version is in
                                 anvil/server_code/community_styles.py)

   `grep -rn "#integrate" js` lists every connection point in the demo, and
   INTEGRATION.md turns them into a to-do list.

   #help HOW THIS DIFFERS FROM THE REAL SERVER (demo shortcuts)
     • Calls are instant and never fail. On the site each is a network round
       trip: show the site's loading_indicator() and handle errors, as
       report_world_dialog.py does.
     • Functions hand back the live in-memory objects; pages change what they
       show by asking again. The site returns rows / dicts and the client
       re-fetches, which behaves the same.
     • There is no signed-in check. On the site every write checks the caller
       (anvil.users.get_user(), WithOwnership._check_owner).
     • Paging is done in the browser (IW.pager). On the site the query pages
       (ServerSideSearch / CommunityPageSearch already do this for worlds).

   #help FIELD MAP — demo style fields → the site's image_style columns
     id                 uuid
     name               display_name
     model              image_model (link to image_model; demo uses its name)
     charStart / charEnd    definition.imageStyleCharacterPre / ...CharacterPost
     sceneStart / sceneEnd  definition.imageStyleNonCharacterPre / ...NonCharacterPost
     separate           (no column) the editor's "different prompts" switch;
                        off = the scenery prompts equal the character ones
     upscale            definition.imageStylePromptRewriting (only stored when True)
     filters            definition.imageStyleFilters. Demo types 'rgb' and
                        'face' are the site's 'rgbBalance' and 'faceUpscale';
                        the demo's 0–200 % sliders are the site's 0.0–2.0
                        values (RANGES in services.model.image_filters), and
                        tint's 'intensity' is its 'strength'.
     previewsReady      the style's preview pictures exist (preview_images)
     thumb / num        DEMO ONLY: which demo picture to show
     NEW on a user style:  version, tags, basedOn, publishedId, publishedVersion
     NEW listing fields:   likes, adds, worldUses, trending, publishedAt,
                           updatedAt, ratings, author/authorId (see INTEGRATION.md)
============================================================================= */

window.IW = window.IW || {};

(function (IW) {
  'use strict';
  var db = IW.db;
  var fns = {};

  IW.server = {
    // #integrate EXISTING anvil.server.call — same shape: a name, then arguments.
    call: function (name) {
      var fn = fns[name];
      if (!fn) throw new Error('No server function called "' + name + '"');
      return fn.apply(null, Array.prototype.slice.call(arguments, 1));
    },
  };

  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function byId(list, id) { return list.find(function (s) { return s.id === id; }); }
  function listing(id) { return byId(db.communityStyles, id); }
  function isMine(c) { return c.authorId === IW.ME.id; }
  function copies(cid) { return db.library.filter(function (i) { return i.sourceId === cid; }); }
  function inLibrary(cid) {
    var c = listing(cid);
    if (c && isMine(c)) return true;
    return copies(cid).length > 0;
  }
  function kindOf(s) {
    if (db.myStyles.indexOf(s) >= 0) return 'own';
    if (db.library.indexOf(s) >= 0) return 'imported';
    if (db.standardStyles.indexOf(s) >= 0) return 'standard';
    return 'community';
  }
  function listingFor(s) {
    var k = kindOf(s);
    if (k === 'community') return s;
    if (k === 'imported') return listing(s.sourceId);
    if (k === 'own' && s.publishedId) return listing(s.publishedId);
    return null;
  }

  // ===========================================================================
  // READING STYLES
  // ===========================================================================

  // Any style the caller can see, by id.
  // #integrate EXTEND ImageStyle._get_visible(uuid) (+ editor_detail) so it
  //       also finds community_styles listings and the caller's style_library
  //       entries. Today it only knows image_style rows.
  fns.get_style = function (id) {
    return byId(db.myStyles, id) || byId(db.library, id) || byId(db.standardStyles, id) || listing(id);
  };
  // #integrate NEW CommunityStyle.get(uuid): one community_styles row.
  fns.get_community_style = listing;

  // Which group a style belongs to: 'own' | 'imported' | 'standard' | 'community'.
  // #integrate EXISTING image_style.type ('user' / 'standard') covers own and
  //       standard; 'imported' = a style_library row, 'community' = a
  //       community_styles row. The picker payload can label each card.
  fns.style_kind = kindOf;
  // The published listing behind a style (for imported / own-published).
  // #integrate NEW: style_library.listing, or image_style.published_listing.
  fns.listing_for = listingFor;
  // #integrate NEW: style_library rows of the caller for one listing.
  fns.library_copies = copies;
  // #integrate NEW: "is it in my styles?" — a style_library row exists, or
  //       the caller is the listing's author.
  fns.in_library = inLibrary;
  // NEW: the green arrow. The author's listing is newer than the copy you hold.
  // #integrate NEW: compare community_styles.version with
  //       style_library.version_added. Best sent as a flag in picker_payload.
  fns.update_available = function (imp) {
    var src = listing(imp.sourceId);
    if (!src || imp.superseded) return false;
    return src.version > imp.version + 0.0001;
  };

  // Everything the Image Style picker shows, in one round trip.
  // #integrate EXTEND ImageStyle.picker_payload(): it already returns `mine`,
  //       the standard styles of every model and the applied style. Add
  //       `library` (style_library rows) and `top` (the TOP_N community
  //       styles by trending_score, per model, cached — every model's, so the
  //       model chips can filter in the browser with no call, as they do now).
  var TOP_N = 10;
  fns.picker_payload = function (model) {
    function modelOk(s) { return model === 'all' || s.model === model; }
    return {
      mine: db.myStyles,
      library: db.library,
      standard: db.standardStyles,
      top: db.communityStyles.filter(modelOk)
        .sort(function (a, b) { return b.trending - a.trending; })
        .slice(0, TOP_N),
      topN: TOP_N,
      currentStyleId: db.account.currentStyleId,
    };
  };

  // Apply a style to the game being played.
  // #integrate EXISTING the picker's apply path (ImageStyle.make_snapshot /
  //       write_into_adventure on the current game). Unchanged by this feature,
  //       except that an imported style applies its snapshot.
  fns.apply_style = function (id) {
    db.account.currentStyleId = id;
  };

  // ---------------------------------------------------------------------------
  // Community Styles search. view: { search, sort, model, tags, hideEdited }
  // #integrate NEW CommunityStyle search, built like CommunityWorld's view:
  //       searchable_columns (display_name, author_name, the four prompts),
  //       sort_criteria (below), q.all_of on tags, model as a link filter, and
  //       paged on the server (CommunityPageSearch). "Liked" reads the caller's
  //       likes, as get_favourites() does for worlds.
  // ---------------------------------------------------------------------------
  var PRIOR_VOTES = 10, PRIOR_MEAN = 3.5;
  // Weighted average, so one 5-star vote can't beat 300 votes at 4.8.
  // #integrate NEW: store this per criterion (rating_<k>_score) whenever a
  //       vote changes, and sort on the stored column.
  function ratingScore(c, k) {
    var r = c.ratings && c.ratings[k];
    if (!r) return 0;
    return (r.sum + PRIOR_VOTES * PRIOR_MEAN) / (r.count + PRIOR_VOTES);
  }
  // NEW sorts copied from the world browser's feeds (TOP, NEW_AND_RISING,
  // For You, Random). DEMO ONLY: the formulas are stand-ins.
  //   Most engaging: pictures drawn per player who has it (how much it gets
  //     used once added), damped for tiny counts.
  //   New & Rising: published in the last 60 days, by trending.
  //   For You: shares tags with styles you've liked or added.
  //   Random: shuffled once per visit (randomSeed changes on each page load).
  function engagement(s) { return (s.worldUses * 40 + s.adds * 3) / (s.adds + 400); }
  function forYouScore(s) {
    var mineTags = {};
    db.communityStyles.forEach(function (c) { if (c.liked) c.tags.forEach(function (t) { mineTags[t] = 1; }); });
    db.library.forEach(function (c) { (c.tags || []).forEach(function (t) { mineTags[t] = 1; }); });
    return s.tags.filter(function (t) { return mineTags[t]; }).length * 100 + s.trending;
  }
  var randomSeed = Math.floor(Math.random() * 1e9);
  function randomKey(s) {
    var h = randomSeed;
    for (var i = 0; i < s.id.length; i++) h = (h * 31 + s.id.charCodeAt(i)) % 1000003;
    return h;
  }
  var SORT_KEYS = {
    'trending': function (s) { return s.trending; },       // trending_score
    'engaging': engagement,                                // NEW quality/engagement score
    'new-rising': function (s) { return s.trending; },     // filtered to new ones below
    'for-you': forYouScore,
    'random': randomKey,
    'newest': function (s) { return s.publishedAt; },      // created_at
    'liked-most': function (s) { return s.likes; },        // like_count
    'added-most': function (s) { return s.adds; },         // add_count
    'updated': function (s) { return s.updatedAt; },       // last_updated_at
    'liked-mine': function (s) { return s.likes; },
    'r-consistency': function (s) { return ratingScore(s, 'consistency'); },
    'r-quality': function (s) { return ratingScore(s, 'quality'); },
    'r-aesthetic': function (s) { return ratingScore(s, 'aesthetic'); },
  };
  fns.search_community_styles = function (view) {
    var q = view.search.trim().toLowerCase();
    var list = db.communityStyles.filter(function (s) {
      if (view.model !== 'all' && s.model !== view.model) return false;
      if (view.hideEdited && s.basedOn) return false;
      if (view.sort === 'liked-mine' && !s.liked) return false;
      if (view.sort === 'new-rising' && s.publishedAt < Date.UTC(2026, 11, 5) - 60 * 864e5) return false;   // demo 'today' is 5 Dec 2026
      for (var i = 0; i < view.tags.length; i++) if (s.tags.indexOf(view.tags[i]) < 0) return false;
      if (q) {
        var hay = [s.name, s.author, s.charStart, s.charEnd, s.sceneStart, s.sceneEnd].join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    var key = SORT_KEYS[view.sort];
    return list.sort(function (a, b) { return key(b) - key(a); });
  };

  // ===========================================================================
  // LIKES, LIBRARY, RATINGS
  // ===========================================================================

  // #integrate NEW toggle_style_like(listing_uuid): a style_likes row
  //       (user, listing) or a list on user_data like world `favorites`;
  //       keep community_styles.like_count in step. Returns the new state.
  fns.toggle_style_like = function (cid) {
    var c = listing(cid);
    c.liked = !c.liked;
    c.likes += c.liked ? 1 : -1;
    return c.liked;
  };

  // Add a community style to "Imported styles" as a frozen snapshot.
  // route: how the player found it ('browse' | 'picker' | 'link' | 'profile').
  // #integrate NEW add_style_to_library(listing_uuid, route): a style_library
  //       row holding the listing's definition as it is now, plus `route`
  //       (worlds record the same in source.route: copy | link | search; it
  //       feeds "Found via" in Stats); add_count += 1.
  //       EXISTING ImageStyle.add_shared_style(code) does the same for a style
  //       shared by link — reuse its copying code.
  fns.add_style_to_library = function (cid, route) {
    var c = listing(cid);
    var snap = Object.assign({}, c, {
      id: IW.uid('i-'), sourceId: c.id, tags: c.tags.slice(), filters: clone(c.filters || []), route: route || 'browse',
    });
    db.library.push(snap);
    c.adds += 1;
    c.players = (c.players || 0) + 1;
    c.foundVia = c.foundVia || {};
    c.foundVia[snap.route] = (c.foundVia[snap.route] || 0) + 1;
    return snap;
  };
  // #integrate NEW remove_style_from_library(entry_uuid); add_count -= 1
  //       when the caller has no copies left.
  fns.remove_style_from_library = function (entryId) {
    var imp = byId(db.library, entryId);
    db.library.splice(db.library.indexOf(imp), 1);
    var c = listing(imp.sourceId);
    if (c && !copies(c.id).length) c.adds = Math.max(0, c.adds - 1);
  };

  // NEW: replace an imported style with the author's newer version, or add
  // the new version separately (the old one stays where it is).
  // #integrate NEW update_library_entry(entry_uuid, mode): 'replace' rewrites
  //       the snapshot; 'separate' marks the old row superseded and adds a new
  //       row after it.
  fns.update_library_entry = function (entryId, mode) {
    var imp = byId(db.library, entryId), src = listing(imp.sourceId);
    if (mode === 'replace') {
      var keepId = imp.id;
      Object.assign(imp, src, { id: keepId, sourceId: src.id, tags: src.tags.slice(), filters: clone(src.filters || []) });
      return imp;
    }
    imp.superseded = true;   // the old copy no longer shows the arrow
    var added = Object.assign({}, src, { id: IW.uid('i-'), sourceId: src.id, tags: src.tags.slice(), filters: clone(src.filters || []) });
    db.library.splice(db.library.indexOf(imp) + 1, 0, added);
    return added;
  };

  // #integrate NEW rate_style(listing_uuid, criterion, stars): upsert the
  //       caller's style_ratings row (stars 0 = delete it), update the cached
  //       sum / count / score columns. Refuse unless the caller has the style
  //       in their library and isn't its author (same rule as can_rate below).
  fns.rate_style = function (cid, k, stars) {
    var c = listing(cid);
    var r = c.ratings[k], old = c.myRating[k] || 0;
    if (old) { r.sum -= old; r.count -= 1; }
    if (stars === old) stars = 0;            // click the same star again to clear
    if (stars) { r.sum += stars; r.count += 1; }
    c.myRating[k] = stars;
  };
  // #integrate NEW (shared rule): in the caller's library and not their own.
  fns.can_rate = function (cid) {
    var c = listing(cid);
    return !!c && inLibrary(c.id) && !isMine(c);
  };

  // ===========================================================================
  // THE PLAYER'S OWN STYLES
  // ===========================================================================

  // Customize / Duplicate: an editable, unpublished copy in Your styles.
  // #help Attribution rule (agreed): a copy keeps "Based on <original> by
  //       <author>" — unless you copied your OWN style, in which case it is
  //       simply a new style of yours (and keeps whatever attribution the
  //       original already carried).
  // #integrate EXTEND ImageStyle.duplicate_style(): accept community listings
  //       and library entries as the source, and write the NEW based_on
  //       columns (based_on_listing, based_on_name, based_on_author).
  fns.duplicate_style = function (id) {
    var s = fns.get_style(id), k = kindOf(s), basedOn;
    if (k === 'own') basedOn = s.basedOn || null;
    else if (k === 'standard') basedOn = { id: s.id, name: s.name, author: 'Infinite Worlds' };
    else {
      var src = listingFor(s) || s;
      basedOn = isMine(src) ? (src.basedOn || null) : { id: src.id, name: src.name, author: src.author };
    }
    var copy = Object.assign({}, s, {
      // Live rule: every Customize / Duplicate is named "<name> (copy)".
      id: IW.uid('m'), name: s.name + ' (copy)', author: IW.ME.name, authorId: IW.ME.id,
      version: 1.00, tags: (s.tags || []).slice(), filters: clone(s.filters || []),
      basedOn: basedOn, publishedId: null, publishedVersion: null, previewsReady: true,
      standard: false, sourceId: undefined, liked: false,
    });
    db.myStyles.push(copy);
    return copy;
  };

  // Save the editor's draft onto one of your styles (or create it).
  // #integrate EXTEND ImageStyle.save_style(): also store the NEW version
  //       and tags. The version rule (+0.01 unless typed; new = 1.00) is
  //       shared logic: anvil/client_code/style_rules.py next_version().
  // (The demo passes the style itself, where the site would pass its uuid.)
  fns.save_style = function (target, draft, isNew) {
    var keep = { id: target.id, publishedId: target.publishedId, publishedVersion: target.publishedVersion };
    Object.assign(target, clone(draft), keep);
    if (isNew && db.myStyles.indexOf(target) < 0) db.myStyles.push(target);
    return target;
  };
  // "Save as unpublished copy" when saving a published style.
  // #integrate EXISTING ImageStyle.save_style() creating a new row (v1.00).
  fns.save_style_copy = function (draft) {
    var copy = Object.assign(clone(draft), {
      id: IW.uid('m'), name: draft.name + ' (copy)', version: 1.00, publishedId: null, publishedVersion: null,
    });
    db.myStyles.push(copy);
    return copy;
  };
  // #integrate EXISTING ImageStyle.delete_style(); NEW: also unpublish its
  //       listing (players who added it keep their snapshot).
  fns.delete_style = function (id) {
    var s = byId(db.myStyles, id);
    if (s.publishedId) fns.unpublish_style(s.publishedId);
    db.myStyles.splice(db.myStyles.indexOf(s), 1);
  };

  // Draw a style's preview pictures (editor "Generate previews").
  // #integrate EXISTING ImageStyle.start_draft_preview() / draft_progress():
  //       it already draws the previews and charges for them. AI: the image
  //       models. DEMO ONLY: nothing is drawn; credits just go down.
  fns.start_draft_preview = function (model) {
    db.account.credits -= IW.modelById(model).cost * IW.SAMPLES.length;
    return { credits: db.account.credits };
  };

  // Share link for a style. Two kinds, as on the site:
  //   private style -> the EXISTING share link: the receiver gets an
  //                    independent copy, frozen at today's version;
  //   published     -> the listing's link: always the LATEST version
  //                    (like getShareLinkForCommunityWorld for worlds).
  // #integrate EXISTING ImageStyle.start_share() + services.style_share_dialogs
  //       .share_style() for private styles. NEW share_link_for_listing
  //       (listing.reference_code) for published ones.
  var shareCodes = {};
  fns.start_share = function (id) {
    var s = fns.get_style(id);
    var cid = s && (s.publishedId || (kindOf(s) === 'community' ? s.id : null));
    var code = Object.keys(shareCodes).find(function (k) { return shareCodes[k] === (cid || id); });
    if (!code) { code = Math.random().toString(36).slice(2, 8); shareCodes[code] = cid || id; }
    return { code: code, url: 'https://infiniteworlds.app/shared/' + code, published: !!cid, name: s ? s.name : '' };
  };
  // What a share link points at now. null = gone (deleted or unpublished).
  // #integrate EXTEND the /shared/<code> route: today a dead world link just
  //       loads the page with no message (capture 07). Return a reason so
  //       the page can say "This style is no longer published".
  fns.resolve_share = function (code) {
    var target = shareCodes[code];
    if (!target) return { status: 'unknown' };
    var s = listing(target) || byId(db.myStyles, target);
    if (!s) return { status: 'gone', held: copies(target).length > 0 };
    return { status: 'ok', style: s };
  };

  // ===========================================================================
  // PUBLISHING
  // ===========================================================================

  function copyFields(from, to) {
    ['name', 'model', 'version', 'tags', 'separate', 'upscale', 'filters', 'charStart', 'charEnd',
      'sceneStart', 'sceneEnd', 'basedOn', 'thumb', 'num'].forEach(function (f) {
      to[f] = Array.isArray(from[f]) ? clone(from[f]) : from[f];
    });
  }

  // Publish an own style for the first time.
  // #integrate NEW publish_style(style_uuid): check the rules server-side
  //       (style_rules.publish_requirements: name, version, a tag, previews
  //       drawn), run the same checks worlds get before publishing
  //       (CommunityWorld.validate_for_publishing: moderation / account
  //       gates), then add a community_styles row copied from the style.
  // #help Same order as world publishing (capture 07): sharing block, email,
  //       declaration, usage bar, 24-hour cooldown, owner, duplicates. The
  //       demo account passes every gate; check_publish_gates shows the shape.
  IW.DECLARATION_VERSION = 'v1';
  fns.check_publish_gates = function (ownId, declarationVersion) {
    var own = byId(db.myStyles, ownId);
    var gates = [
      { id: 'sharing_block', ok: true, msg: 'Your account can’t share content right now.' },
      { id: 'email', ok: true, msg: 'Add an email address to your account to publish.' },
      { id: 'declaration', ok: declarationVersion === IW.DECLARATION_VERSION, msg: 'Please tick the declaration.' },
      { id: 'cooldown', ok: true, msg: 'You can publish one new style every 24 hours.' },
      { id: 'owner', ok: !!own, msg: 'You can only publish your own styles.' },
      { id: 'duplicate', ok: !db.communityStyles.some(function (c) { return c.authorId !== IW.ME.id && c.charStart === own.charStart && c.charEnd === own.charEnd; }),
        msg: 'This style is too similar to one that’s already published.' },
    ];
    var failed = gates.find(function (g) { return !g.ok; });
    return failed ? { ok: false, gate: failed.id, message: failed.msg } : { ok: true };
  };
  fns.publish_style = function (ownId) {
    var own = byId(db.myStyles, ownId);
    var row = { id: 'c-' + own.id, likes: 0, adds: 0, worldUses: 0, trending: 100, liked: false, published: true, players: 0, ownUses: 0, foundVia: {},
      author: IW.ME.name, authorId: IW.ME.id, publishedAt: Date.now(), updatedAt: Date.now() };
    copyFields(own, row);
    row.ratings = {}; row.myRating = {};
    IW.RATING_CRITERIA.forEach(function (k) { row.ratings[k.id] = { sum: 0, count: 0 }; row.myRating[k.id] = 0; });
    db.communityStyles.push(row);
    own.publishedId = row.id;
    own.publishedVersion = own.version;
    return row;
  };
  // Push an own style's current state to its listing. Everyone who imported
  // it now sees the green arrow (because listing.version > their copy).
  // #integrate NEW update_published_style(style_uuid): copy the definition,
  //       version and tags across; last_updated_at = now. NOTIFY the players
  //       who have it in their library (the site's Notifications system).
  fns.update_published_style = function (ownId) {
    var own = byId(db.myStyles, ownId), row = listing(own.publishedId);
    copyFields(own, row);
    row.updatedAt = Date.now();
    own.publishedVersion = own.version;
    return row;
  };
  // Delete a listing (Manage → Delete). Your own library copy stays, now
  // unpublished. #help Players who imported it keep their snapshot.
  // #integrate NEW unpublish_style(listing_uuid): delete (or hide) the
  //       community_styles row; clear published_listing on the author's style.
  fns.unpublish_style = function (cid) {
    var row = listing(cid);
    db.communityStyles.splice(db.communityStyles.indexOf(row), 1);
    db.myStyles.forEach(function (s) { if (s.publishedId === row.id) { s.publishedId = null; s.publishedVersion = null; } });
  };
  // #integrate NEW set_style_tags(listing_uuid, tags): owner only; at least
  //       one tag. Doesn't change the version (agreed).
  fns.set_style_tags = function (cid, tags) {
    var row = listing(cid);
    row.tags = tags.slice();
    var own = fns.own_style_for_listing(cid);
    if (own) own.tags = tags.slice();
  };
  // The author name shown on everything you publish (worlds and styles).
  // #integrate EXISTING saveAuthorName(name) / user_data.author_name: one
  //       name for worlds and styles, unique, and changing it renames the
  //       author on every existing listing at once (seen live, capture 07).
  //       An anonymous name ("Spirited Opal Leopard") is made on first publish.
  fns.save_author_name = function (name) {
    name = (name || '').trim();
    if (name.length < 3) return { success: false, message: 'Author names need at least 3 characters.' };
    var taken = db.communityStyles.concat(db.communityWorlds).some(function (x) { return x.author === name && x.authorId !== IW.ME.id; });
    if (taken) return { success: false, message: 'That author name is taken.' };
    var old = IW.ME.name;
    function fix(x) { if (x.authorId === IW.ME.id) x.author = name; if (x.basedOn && x.basedOn.author === old) x.basedOn.author = name; }
    db.communityStyles.forEach(fix); db.communityWorlds.forEach(fix); db.myStyles.forEach(fix); db.library.forEach(fix);
    if (db.profiles[old]) { db.profiles[name] = db.profiles[old]; delete db.profiles[old]; }
    IW.ME.name = name;
    return { success: true };
  };
  fns.get_author_name = function () { return IW.ME.name; };

  // #integrate NEW: the caller's community_styles rows, newest change first.
  fns.my_published_styles = function () {
    return db.communityStyles.filter(isMine).sort(function (a, b) { return b.updatedAt - a.updatedAt; });
  };
  // #integrate NEW: the image_style row a listing was published from.
  fns.own_style_for_listing = function (cid) {
    return db.myStyles.find(function (s) { return s.publishedId === cid; });
  };

  // ===========================================================================
  // STATS (Manage → Stats, and profile totals)
  // #integrate NEW style_stats(listing_uuid). The numbers come from the
  //       image-generation log grouped by style: pictures drawn, credits
  //       spent, distinct players, pictures per story turn, per day. The
  //       log has to record which style (listing / library entry) drew each
  //       picture — check it does. WorldStats does the same job for worlds.
  // DEMO ONLY: every number is made up from the listing's likes and adds.
  // ===========================================================================
  function fakeDaily(seed, n) {
    var out = [], x = seed;
    for (var i = 0; i < n; i++) {
      x = (x * 9301 + 49297) % 233280;
      out.push(Math.round(40 + (x / 233280) * 120 + i * 3));
    }
    return out;
  }
  // All-time pictures drawn with a published style. Shared by the Stats popup
  // and the profile page so the two always agree.
  function styleImages(l) {
    return fakeDaily(l.likes + l.adds, 30).reduce(function (a, b) { return a + b; }, 0) * 4 + l.adds * 9;
  }
  // #help Privacy threshold, as WorldStats: nothing but the player count is
  //       shown until 5 different players have drawn with the style; the
  //       owner can include or leave out their own use.
  IW.STATS_THRESHOLD = 5;
  function playersOf(l) {
    if (l.players === undefined) l.players = Math.round(l.adds * 0.85 + l.worldUses * 6);
    return l.players;
  }
  fns.style_stats = function (cid, includeOwn) {
    var l = listing(cid);
    var players = playersOf(l) + (includeOwn ? 1 : 0);
    if (players < IW.STATS_THRESHOLD) {
      return { unlocked: false, players: players, threshold: IW.STATS_THRESHOLD };
    }
    var images = l.players === 0 ? 0 : styleImages(l) + (includeOwn ? 37 : 0);
    var turns = Math.round(images / 1.27);
    var fv = l.foundVia && Object.keys(l.foundVia).length ? l.foundVia : {
      browse: Math.round(l.adds * 0.52), picker: Math.round(l.adds * 0.21), link: Math.round(l.adds * 0.17), profile: Math.round(l.adds * 0.10) };
    return {
      unlocked: true, threshold: IW.STATS_THRESHOLD,
      daily: fakeDaily(l.likes + l.adds, 30),
      images: images,
      turns: turns,
      players: players,
      cost: IW.modelById(l.model).cost,
      foundVia: fv,
    };
  };

  // ===========================================================================
  // PROFILES
  // ===========================================================================

  // Everything a profile page shows.
  // #integrate NEW get_author_profile(author_name): their community_worlds
  //       and community_styles (by author / user), total turns_played across
  //       their worlds (CommunityWorld._calculate_total_turns_played does this
  //       per world), images drawn with their styles (generation log), the
  //       two showcase lists from user_data, and the signed_up date. Public
  //       data only. Replaces today's author search (Worlds._on_author_search).
  fns.get_author_profile = function (name) {
    var worlds = db.communityWorlds.filter(function (w) { return w.author === name; });
    var styles = db.communityStyles.filter(function (c) { return c.author === name; });
    if (!worlds.length && !styles.length) return null;
    var prof = db.profileFor(name);
    // Drop showcase entries that were since deleted.
    prof.worldShowcase = prof.worldShowcase.filter(function (id) { return worlds.some(function (w) { return w.id === id; }); });
    prof.styleShowcase = prof.styleShowcase.filter(function (id) { return styles.some(function (s) { return s.id === id; }); });
    return {
      worlds: worlds, styles: styles, joinedAt: prof.joinedAt,
      worldShowcase: prof.worldShowcase.slice(), styleShowcase: prof.styleShowcase.slice(),
      turns: worlds.reduce(function (a, w) { return a + w.turns; }, 0),
      images: styles.reduce(function (a, s) { return a + styleImages(s); }, 0),
    };
  };
  // #integrate NEW set_profile_showcase(kind, uuids): caller's own profile
  //       only; at most SHOWCASE_MAX; every uuid must be the caller's own
  //       published world / style. Writes user_data.world_showcase or
  //       style_showcase.
  fns.set_profile_showcase = function (kind, ids) {
    var prof = db.profileFor(IW.ME.name);
    prof[kind === 'worlds' ? 'worldShowcase' : 'styleShowcase'] = ids.slice(0, IW.SHOWCASE_MAX);
  };

  // ===========================================================================
  // WORLDS (only what profiles and the home page need)
  // ===========================================================================

  // #integrate EXISTING CommunityWorld view sorted by MOST_PLAYED
  //       (turns_played desc).
  fns.top_community_worlds = function (n) {
    return db.communityWorlds.slice().sort(function (a, b) { return b.turns - a.turns; }).slice(0, n);
  };
  // #integrate EXISTING CommunityWorld.is_favourite setter
  //       (_update_is_favourite → user_data.favorites).
  fns.toggle_world_favourite = function (worldId) {
    var w = byId(db.communityWorlds, worldId);
    w.liked = !w.liked;
    return w.liked;
  };

  // ===========================================================================
  // REPORTS
  // #integrate NEW submit_style_report(listing_uuid, reason, description),
  //       built from EXISTING submit_world_report + services.report_flows
  //       (daily caps, one report per reason, can't report your own, the
  //       moderators' queue). The dialog should reuse report_world_dialog.py.
  //       Worlds' reports go to the same call. DEMO ONLY: nothing is sent.
  // ===========================================================================
  fns.submit_report = function () { return { success: true }; };

  // ===========================================================================
  // CREDITS + STYLE BULK TESTER
  // ===========================================================================

  // #integrate EXISTING top bar credit balance (callableGetTopBarStatus).
  fns.get_credits = function () { return db.account.credits; };

  // Draw one prompt with every filled tester slot.
  // slots: [{ model }], perStyle: pictures per style.
  // #integrate EXTEND ImageStyle.start_test_image() / test_image_progress():
  //       the site already draws a test picture for one style. The tester
  //       sends one request per slot × picture, in parallel, with each style's
  //       wrapper applied exactly as in a story (Character or Scenery
  //       start/end by the "Character?" switch). Charge credits_per_image per
  //       picture on the server; never trust the browser's total.
  //       DEMO ONLY: nothing is drawn; credits just go down.
  fns.start_test_images = function (slots, perStyle) {
    var cost = perStyle * slots.reduce(function (a, sl) { return a + IW.modelById(sl.model).cost; }, 0);
    db.account.credits -= cost;
    return { credits: db.account.credits, cost: cost };
  };
})(window.IW);
