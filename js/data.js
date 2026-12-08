/* =============================================================================
   data.js — ALL of the demo's fake data lives here: the demo's "data tables".

   #help WHAT THIS FILE IS
   The real site reads styles from its Anvil data tables (the `image_style`
   table, wrapped by `services.model.ImageStyle`). This demo has no server, so
   every style, author, count and stat below is invented and held in memory.
   Nothing is saved: reloading the page resets the demo to exactly this data.
   That is deliberate — it makes screenshots repeatable.

   #help THE RULE THAT MAKES THIS PORTABLE
   Only js/server.js reads or writes IW.db. Every page goes through
   IW.server.call('<name>', ...), the demo's copy of anvil.server.call. So
   each IW.db container below is one data table on the site, and each
   server.js function is one server method. INTEGRATION.md lists them all.

     IW.db.communityStyles   #integrate NEW TABLE community_styles (published listings)
     IW.db.myStyles          #integrate EXISTING TABLE image_style, type='user', user=me
     IW.db.library           #integrate NEW TABLE style_library (what you've added)
     IW.db.standardStyles    #integrate EXISTING TABLE image_style, type='standard'
     IW.db.communityWorlds   #integrate EXISTING TABLE community_worlds
     IW.db.profiles          #integrate NEW COLUMNS on user_data (showcases)
     IW.db.account           #integrate EXISTING credits + the game's current style

   #help HOW TO SWAP IN REAL DATA
   Each community style has a `num` (01, 02, …). That number is how the demo
   finds the style's sample pictures in /assets/style-images (see images.js
   and assets/style-images/README.txt). When the real style list arrives, the
   rows in COMMUNITY_ROWS below are replaced with it — one row per style.

   #help FOR THE SITE'S DEVELOPERS
   Fields marked NEW are the ones this feature adds to a style record.
   Everything else already exists on the site's image_style rows, under the
   names in the FIELD MAP at the top of js/server.js (name → display_name,
   charStart → definition.imageStyleCharacterPre, and so on).
============================================================================= */

window.IW = window.IW || {};

(function (IW) {
  'use strict';

  // The demo's data tables. Only js/server.js touches them (see header).
  var db = IW.db = {};

  // One seeded random-number generator, so every load builds identical data.
  // #help DEMO ONLY: invented data. Each use below has its own seed so that
  //       adding styles doesn't reshuffle the worlds, and so on.
  function seeded(seed) {
    return function () { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  }

  // ---------------------------------------------------------------------------
  // Image models. Names are the site's own public nicknames.
  // #help Costs are per picture, as confirmed by the requester:
  //       every model is 4 credits except Gryphon, which is 8.
  // #integrate EXISTING image_model table (services.model.image_model):
  //       ImageModel.offered_rows() for the list, credits_per_image(name) for
  //       the cost. `id` is the table's `name` ('gryphon', 'wyvern', …); the
  //       Flux.1 / SD1.5 ids here are guesses. Don't copy this list: read it.
  // ---------------------------------------------------------------------------
  // #help `niche` (as on the live picker): Manticore and Wyvern get their
  //       own chips; every other model sits under a "Niche models" dropdown.
  //       `label` is the live status label shown next to the model name.
  //       Live ids are 'flux.1' and four SD1.5 ids (anime, default,
  //       extrarealistic, dreamshaper); the demo folds SD1.5 into one.
  IW.MODELS = [
    { id: 'manticore', name: 'Manticore', cost: 4 },
    { id: 'wyvern',    name: 'Wyvern',    cost: 4, label: 'Unreliable' },
    { id: 'gryphon',   name: 'Gryphon',   cost: 8, niche: true, label: 'Style competition ongoing' },
    { id: 'flux1',     name: 'Flux.1',    cost: 4, niche: true, label: 'Obsolete' },
    { id: 'sd15',      name: 'SD1.5',     cost: 4, niche: true, label: 'Obsolete' },
  ];
  IW.MAIN_MODELS = IW.MODELS.filter(function (m) { return !m.niche; });
  IW.NICHE_MODELS = IW.MODELS.filter(function (m) { return m.niche; });
  IW.modelById = function (id) {
    return IW.MODELS.find(function (m) { return m.id === id; }) || IW.MODELS[2];
  };

  // ---------------------------------------------------------------------------
  // The five sample scenes every style is previewed with. The first four are
  // character pictures; Jungle is a scenery picture (no character), which is
  // why it is drawn with the style's Scenery start/end instead.
  // #integrate EXISTING preview_subject_catalogue() (server module
  //       style_preview_generation): the site's own preview subjects. Use its
  //       keys and names; these five are the requester's.
  // ---------------------------------------------------------------------------
  IW.SAMPLES = [
    { id: 'Knight',    character: true },
    { id: 'Cyberpunk', character: true },
    { id: 'Rogue',     character: true },
    { id: 'Office',    character: true },
    { id: 'Jungle',    character: false },
  ];

  // ---------------------------------------------------------------------------
  // NEW: style tags. Agreed list (requester's list + additions).
  // #help Worlds already have tags with small emoji icons; styles reuse that
  //       look. Icons here are emoji so they need no extra assets.
  // #integrate NEW style tag list. Either rows in the existing `tags` table
  //       with a new kind='style' column (worlds' tags live there, with
  //       usage_count kept by CommunityWorld.set_tags), or a constant list in a
  //       shared client module like services.tag_vocabulary. Stored on a
  //       listing as `tags` (simple list of names).
  // ---------------------------------------------------------------------------
  IW.TAGS = [
    ['Lifelike', '🧍'], ['Photograph', '📷'], ['Candid', '🤳'], ['Cinematic', '🎬'],
    ['Anime', '🌸'], ['Manga', '📖'], ['Animation', '🎞️'], ['Western Animation', '🤠'],
    ['Comic Book', '💥'], ['3D Render', '🧊'], ['Claymation', '🏺'], ['Pixel Art', '👾'],
    ['Painted', '🎨'], ['Oil Painting', '🖼️'], ['Watercolor', '💧'], ['Hand Drawn', '✏️'],
    ['Ink/Sketch', '✒️'], ['Digital', '💻'], ['Fantasy Art', '🐉'], ['Sci-Fi Concept Art', '🚀'],
    ['Stylistic', '✨'], ['Noir', '🕵️'], ['Retro/Vintage', '📻'], ['Chibi', '🍡'],
    ['Existing IP', '©️'], ['Other', '🔹'],
  ].map(function (t) { return { name: t[0], icon: t[1] }; });
  IW.MAX_TAGS = 8;   // as world tags: up to 8; the first two are primary / secondary
  IW.tagIcon = function (name) {
    var t = IW.TAGS.find(function (x) { return x.name === name; });
    return t ? t.icon : '🔹';
  };

  // The signed-in demo user. Fictional on purpose.
  // #integrate EXISTING anvil.users.get_user() for the id, and the player's
  //       author name (user_data.author_name, the name worlds are published
  //       under) for `name`. Profiles and "by X" lines use the author name.
  IW.ME = { id: 'u-me', name: 'Wanderer' };

  // Credits shown in the top bar, and the style the current game uses.
  // #integrate EXISTING the top bar's credit balance (callableGetTopBarStatus)
  //       and the game's image style link (ImageStyle.write_into_adventure).
  db.account = { credits: 3077 };

  // ---------------------------------------------------------------------------
  // Prompt helpers. Real styles have long hand-written prompts; these build
  // believable ones from a few words so the editor/viewer has text to show.
  // ---------------------------------------------------------------------------
  function prompts(look, detail) {
    return {
      charStart: 'A ' + look + ' depicting',
      charEnd: detail + ' Preserve each character’s described age, ancestry, facial identity, hair and body type, translated faithfully into this style. Expressions and body language are readable and true to the character.',
      sceneStart: 'A ' + look + ' of',
      sceneEnd: detail + ' Every element of the scene keeps its own described materials and lighting, rendered consistently in this style.',
    };
  }

  // ---------------------------------------------------------------------------
  // COMMUNITY_ROWS — the published styles shown on Browse Community Styles.
  //
  // Columns:  num, name, model, author, version, tags, thumb, likes, adds,
  //           worldUses, trending, daysSincePublish, daysSinceUpdate,
  //           look (prompt start), detail (prompt end), basedOn
  //
  // `thumb` points at one of the 23 OFFICIAL style thumbnails pulled from the
  // site (assets/official/style-thumbs). They are Knight pictures only, so
  // until the requester's real images arrive the other four samples show a
  // placeholder. `basedOn` (NEW) names the style this one was customised from.
  // #integrate NEW TABLE community_styles: one row per published style.
  //       See INTEGRATION.md for every column. Each row points at its
  //       author's own image_style row (style), so the author keeps editing
  //       their copy and "Update published style" copies it across.
  // ---------------------------------------------------------------------------
  var COMMUNITY_ROWS = [
    [1,  'Grimdark Cinema',        'gryphon', 'Vesper',        1.12, ['Lifelike', 'Cinematic', 'Photograph'], 2,  1840, 3122, 412, 98, 61, 3,  'moody, desaturated cinematic film still', 'Low-key lighting, deep shadows, anamorphic lens flare, fine film grain.', null],
    [2,  'Clean Cel Anime',        'gryphon', 'PixelPaladin',  2.04, ['Anime', 'Animation'],                  8,  2210, 3990, 530, 95, 140, 9, 'clean modern cel-shaded anime frame', 'Crisp line art, flat cel shading with one shadow tone, bright saturated palette.', null],
    [3,  'Storybook Watercolor',   'wyvern',  'InkWitch',      1.31, ['Watercolor', 'Painted', 'Hand Drawn'], 18, 1502, 2611, 288, 90, 200, 12, 'soft storybook watercolor illustration', 'Visible paper texture, wet-on-wet blooms, gentle pencil underdrawing.', null],
    [4,  '16-Bit Hero',            'manticore','PixelPaladin', 1.05, ['Pixel Art', 'Digital', 'Retro/Vintage'], 12, 990, 1764, 97, 88, 75, 1, 'detailed 16-bit pixel art sprite scene', 'Limited palette, hard pixel edges, no anti-aliasing, dithered gradients.', null],
    [5,  'Noir Ink Wash',          'gryphon', 'RedQuill',      1.08, ['Noir', 'Ink/Sketch', 'Stylistic'],     19, 1201, 1588, 140, 86, 33, 6, 'high-contrast black and white ink wash drawing', 'Heavy blacks, dry-brush edges, rain-slick highlights, no colour at all.', null],
    [6,  'Golden Hour Candid',     'gryphon', 'Brightwater',   1.03, ['Lifelike', 'Candid', 'Photograph'],    3,  1730, 2402, 365, 84, 22, 4, 'candid smartphone photograph taken at golden hour', 'Natural skin texture, slight motion blur, warm backlight, unposed framing.', null],
    [7,  'Saturday Morning Cartoon','wyvern', 'Mossbrook',     1.17, ['Western Animation', 'Animation'],      6,  870, 1320, 102, 81, 95, 30, 'classic western TV cartoon cel', 'Bold outlines, simple shapes, flat colour fills, painted background.', null],
    [8,  'Graphite Sketchbook',    'flux1',   'Thistle',       1.00, ['Hand Drawn', 'Ink/Sketch'],            1,  640, 905, 41, 79, 12, 12, 'graphite pencil sketch on textured sketchbook paper', 'Loose construction lines, smudged shading, white of the paper left showing.', null],
    [9,  'Heroic Fantasy Digital', 'gryphon', 'CaptainCanvas', 1.22, ['Digital', 'Fantasy Art'],              7,  1105, 1470, 210, 77, 160, 20, 'epic digital fantasy painting', 'Dramatic rim light, painterly brushwork, rich saturated colour.', null],
    [10, 'Neon Ink',               'gryphon', 'NeonNomad',     1.09, ['Stylistic', 'Digital', 'Sci-Fi Concept Art'], 13, 1350, 1601, 175, 76, 48, 2, 'neon-drenched ink and spray-paint illustration', 'Magenta and cyan glow, splatter textures, deep black backgrounds.', null],
    [11, 'Film Still 35mm',        'gryphon', 'Kestrel',        1.02, ['Cinematic', 'Photograph', 'Retro/Vintage'], 4, 760, 1013, 120, 74, 8, 8, 'still frame from a 35mm feature film', 'Kodak colour science, halation around highlights, shallow depth of field.', [1, 'Grimdark Cinema', 'Vesper']],
    [12, 'Dark Oil Portrait',      'sd15',    'OldManFresco',  1.06, ['Painted', 'Oil Painting'],              5,  540, 732, 66, 72, 210, 50, 'old-master oil painting', 'Chiaroscuro lighting, visible impasto brush strokes, varnished patina.', null],
    [13, 'Character Design Sheet', 'flux1',   'InkWitch',       1.04, ['Hand Drawn', 'Ink/Sketch', 'Other'],   14, 611, 950, 18, 70, 40, 14, 'character concept design sheet', 'Pencil turnarounds, annotations in the margins, aged parchment.', [8, 'Graphite Sketchbook', 'Thistle']],
    [14, 'Shoujo Sparkle',         'manticore','Lumen', 1.11, ['Anime', 'Manga'],                      15, 980, 1408, 133, 69, 120, 5, 'shoujo anime illustration', 'Large sparkling eyes, soft pastel bloom, floating petals.', [2, 'Clean Cel Anime', 'PixelPaladin']],
    [15, '90s OVA',                'wyvern',  'Kestrel',       1.03, ['Anime', 'Retro/Vintage'],              16, 1022, 1290, 150, 68, 300, 100, 'frame from a 1990s anime OVA', 'Hand-painted cels, chromatic aberration, VHS softness.', null],
    [16, 'Big Eyes 3D',            'gryphon', 'Lumen',         1.10, ['3D Render', 'Animation'],              17, 1460, 2075, 260, 66, 65, 15, 'feature-animation 3D render', 'Subsurface skin, big expressive eyes, soft global illumination.', null],
    [17, 'Concept Art Realism',    'flux1',   'NeonNomad', 1.01, ['Digital', 'Fantasy Art'],              9,  402, 650, 30, 60, 18, 18, 'semi-realistic game concept art painting', 'Painterly realism, atmospheric perspective, readable silhouettes.', [9, 'Heroic Fantasy Digital', 'CaptainCanvas']],
    [18, 'Natural Light Portrait', 'gryphon', 'Brightwater',   1.05, ['Lifelike', 'Photograph'],              11, 820, 1101, 144, 58, 260, 90, 'professional natural light portrait photograph', '85mm lens, soft window light, true-to-life colour.', null],
    [19, 'Groovy Poster',          'wyvern',  'Mossbrook',     1.00, ['Stylistic', 'Painted', 'Retro/Vintage'], 0, 310, 402, 22, 55, 6, 6, 'psychedelic 1970s concert poster', 'Swirling op-art border, flat saturated inks, hand-lettered feel.', null],
    [20, 'Soft Glam Portrait',     'gryphon', 'Lumen',         1.07, ['Lifelike', 'Photograph'],              20, 700, 870, 95, 52, 180, 60, 'soft-focus glamour portrait photograph', 'Beauty dish lighting, creamy bokeh, polished retouching.', null],
    [21, 'Ren Faire Snapshot',     'manticore','Mossbrook',  1.02, ['Candid', 'Photograph'],                21, 288, 341, 19, 50, 4, 4, 'candid snapshot at a renaissance fair', 'Point-and-shoot flash, crowded background, everyday realism.', [6, 'Golden Hour Candid', 'Brightwater']],
    [22, 'Vintage Pin-Up Poster',  'sd15',    'OldManFresco',  1.04, ['Painted', 'Retro/Vintage'],            22, 450, 515, 40, 48, 400, 300, 'vintage 1950s painted poster illustration', 'Gouache rendering, halftone print texture, warm faded inks.', null],
    [23, 'Felt Puppet Show',       'gryphon', 'Kestrel',       1.00, ['Existing IP', 'Other', 'Stylistic'],   -1, 512, 640, 58, 63, 10, 10, 'photograph of a felt puppet television set', 'Fuzzy felt textures, ping-pong-ball eyes, studio lighting.', null],
    [24, 'Stop-Motion Clay',       'flux1',   'Mossbrook',     1.02, ['Claymation', '3D Render', 'Animation'], -1, 433, 580, 37, 57, 28, 11, 'stop-motion claymation film frame', 'Visible thumbprints in the clay, miniature sets, shallow macro focus.', null],
    [25, 'Inked Comic Panel',      'wyvern',  'RedQuill',      1.06, ['Comic Book', 'Digital'],               -1, 690, 902, 81, 62, 90, 26, 'modern American comic book panel', 'Bold inks, Ben-Day dot shading, dynamic foreshortening.', null],
  ];

  var DAY = 24 * 3600 * 1000;
  var NOW = Date.UTC(2026, 11, 5);

  function makeStyle(r) {
    var p = prompts(r[13], r[14]);
    return {
      id: 'c' + r[0],
      num: r[0],                         // links the style to its image files
      name: r[1],
      model: r[2],
      author: r[3],
      authorId: 'u-' + r[3].toLowerCase(),
      version: r[4],                     // NEW
      tags: r[5],                        // NEW
      thumb: r[6] >= 0 ? r[6] : null,
      likes: r[7],                       // NEW
      adds: r[8],                        // NEW
      worldUses: r[9],                   // NEW (already derivable on the site)
      trending: r[10],                   // NEW: see sort notes in community.js
      publishedAt: NOW - r[11] * DAY,    // NEW
      updatedAt: NOW - r[12] * DAY,      // NEW
      separate: true,
      upscale: false,
      filters: r[0] % 3 === 0 ? [{ type: 'colour', brightness: 100, contrast: 110, saturation: 105 }] : [],
      charStart: p.charStart, charEnd: p.charEnd, sceneStart: p.sceneStart, sceneEnd: p.sceneEnd,
      basedOn: r[15] ? { id: 'c' + r[15][0], name: r[15][1], author: r[15][2] } : null, // NEW
      liked: false,
      published: true,
    };
  }

  db.communityStyles = COMMUNITY_ROWS.map(makeStyle);

  // ---------------------------------------------------------------------------
  // FILLER styles, so the page navigation has thousands-of-styles scale to
  // show. #help Generated from word lists with a fixed seed, so every load
  // is identical. Their numbers are kept below the 25 hand-made styles, so
  // those still lead the default sorts. They have no sample pictures of their
  // own: Knight reuses an official thumbnail and the rest are placeholders.
  // Set FILLER_COUNT to 0 to remove them.
  // #integrate DEMO ONLY: delete. The real table supplies the volume.
  // ---------------------------------------------------------------------------
  var FILLER_COUNT = 1240;
  var rnd = seeded(20261205);
  function pick(a) { return a[Math.floor(rnd() * a.length)]; }
  function int(lo, hi) { return lo + Math.floor(rnd() * (hi - lo + 1)); }
  var ADJ = ['Velvet', 'Rusted', 'Moonlit', 'Pastel', 'Gritty', 'Dreamy', 'Gilded', 'Faded', 'Electric', 'Misty', 'Sunburnt', 'Frosted',
    'Smoky', 'Crisp', 'Lush', 'Muted', 'Vivid', 'Dusky', 'Ashen', 'Chrome', 'Paper', 'Copper', 'Ivory', 'Cobalt', 'Amber', 'Jade', 'Hazy', 'Bold'];
  var NOUN = ['Lens', 'Sketch', 'Cel', 'Fresco', 'Poster', 'Frame', 'Reel', 'Canvas', 'Panel', 'Print', 'Diorama', 'Portrait', 'Dream',
    'Noir', 'Comic', 'Matte', 'Mural', 'Etching', 'Gouache', 'Render', 'Snapshot', 'Woodcut', 'Lithograph', 'Pixel', 'Storyboard'];
  var EXTRA = ['', '', '', ' II', ' v2', ' Redux', ' Lite', ' XL', ' Classic', ' Deluxe'];
  var AUTHORS = ['Ashfall', 'Bramble', 'CopperFox', 'DuskRider', 'Emberly', 'Fable', 'Gloam', 'Hollow', 'IronQuill', 'Juniper',
    'KiteRunner', 'Larkspur', 'Mirage', 'Nimbus', 'Oriel', 'Pebble', 'Quartz', 'Rook', 'Sable', 'Tansy', 'Umber', 'Vale', 'Wisp', 'Yarrow', 'Zephyr'];
  var LOOKS = ['stylised illustration', 'painted scene', 'photograph', 'animated film frame', 'comic panel', 'concept painting', 'sketch'];
  for (var fi = 0; fi < FILLER_COUNT; fi++) {
    var nm = pick(ADJ) + ' ' + pick(NOUN) + pick(EXTRA);
    var tagCount = int(1, 3), tg = [];
    while (tg.length < tagCount) { var t = pick(IW.TAGS).name; if (tg.indexOf(t) < 0) tg.push(t); }
    var pub = int(15, 900);
    var base = rnd() < 0.15 ? COMMUNITY_ROWS[int(0, COMMUNITY_ROWS.length - 1)] : null;
    var p = prompts(nm.toLowerCase() + ' ' + pick(LOOKS), 'A distinctive look with consistent lighting and colour.');
    var author = pick(AUTHORS);
    db.communityStyles.push({
      id: 'f' + fi, num: null, filler: true, name: nm, model: pick(['gryphon', 'gryphon', 'gryphon', 'wyvern', 'manticore', 'flux1', 'sd15']),
      author: author, authorId: 'u-' + author.toLowerCase(), version: Math.round((1 + int(0, 40) / 100) * 100) / 100, tags: tg,
      thumb: int(0, 22), likes: int(1, 280), adds: int(1, 330), worldUses: int(0, 15), trending: int(1, 44),
      publishedAt: NOW - pub * DAY, updatedAt: NOW - int(1, pub) * DAY,
      separate: true, upscale: false, filters: [],
      charStart: p.charStart, charEnd: p.charEnd, sceneStart: p.sceneStart, sceneEnd: p.sceneEnd,
      basedOn: base ? { id: 'c' + base[0], name: base[1], author: base[3] } : null,
      liked: false, published: true,
    });
  }

  // A few hand-made styles get the site's other filter types, so the viewer
  // shows them too.
  db.communityStyles[4].filters = [{ type: 'monochrome' }, { type: 'colour', brightness: 95, contrast: 125, saturation: 100 }];
  db.communityStyles[5].filters = [{ type: 'face', mode: 'normal' }, { type: 'rgb', red: 108, green: 100, blue: 92 }];
  db.communityStyles[19].filters = [{ type: 'face', mode: 'smooth' }];

  // A couple of styles the demo user has already liked, so "Liked" sort has rows.
  ['c2', 'c5', 'c16'].forEach(function (id) {
    var s = db.communityStyles.find(function (x) { return x.id === id; });
    s.liked = true;
  });

  // ---------------------------------------------------------------------------
  // The demo user's OWN styles ("Your styles" in the picker).
  // #help One is already published so the "update or copy?" save flow,
  //       Manage page and Stats popup all have something to show.
  // #integrate EXISTING image_style rows with type='user' and user=me — the
  //       same "Your styles" the picker already lists (picker_payload's
  //       `mine`). NEW fields: version, tags, basedOn, publishedId,
  //       publishedVersion (see INTEGRATION.md).
  // ---------------------------------------------------------------------------
  var myPub = prompts('brooding cinematic photograph with teal and amber grading', 'Cool shadows, warm practical lights, wet reflective surfaces.');
  db.myStyles = [
    {
      id: 'm1', num: null, name: 'Teal & Amber Nights', model: 'gryphon', author: IW.ME.name, authorId: IW.ME.id,
      version: 1.04, tags: ['Cinematic', 'Lifelike', 'Photograph'], thumb: 3,
      separate: true, upscale: false,
      filters: [{ type: 'colour', brightness: 100, contrast: 110, saturation: 110 }, { type: 'tint', colour: '#0a84ff', intensity: 15 }],
      charStart: myPub.charStart, charEnd: myPub.charEnd, sceneStart: myPub.sceneStart, sceneEnd: myPub.sceneEnd,
      basedOn: null, previewsReady: true,
      publishedId: 'c-m1',             // NEW: link to its community listing
      publishedVersion: 1.04,          // NEW: version the public sees
    },
    {
      id: 'm2', num: null, name: 'Watercolor Experiments', model: 'wyvern', author: IW.ME.name, authorId: IW.ME.id,
      version: 1.02, tags: [], thumb: 18,
      separate: true, upscale: false, filters: [],
      charStart: 'A loose, bright watercolor sketch depicting', charEnd: 'Extra bloom and granulation, more white paper left showing than the original.',
      sceneStart: 'A loose, bright watercolor sketch of', sceneEnd: 'Extra bloom and granulation.',
      basedOn: { id: 'c3', name: 'Storybook Watercolor', author: 'InkWitch' }, // customised from someone else's
      previewsReady: true, publishedId: null, publishedVersion: null,
    },
    {
      id: 'm3', num: null, name: 'Untitled test', model: 'gryphon', author: IW.ME.name, authorId: IW.ME.id,
      version: 1.00, tags: [], thumb: null,
      separate: false, upscale: false, filters: [],
      charStart: 'A photograph of', charEnd: '', sceneStart: '', sceneEnd: '',
      basedOn: null, previewsReady: false, publishedId: null, publishedVersion: null,
    },
  ];

  var myComic = prompts('bold graphic-novel illustration with ember-orange spot colour', 'Thick brush inks, flat greys, one warm accent colour, halftone dots in the shadows.');
  db.myStyles.splice(1, 0, {
    id: 'm4', num: null, name: 'Ink & Ember Comics', model: 'wyvern', author: IW.ME.name, authorId: IW.ME.id,
    version: 1.11, tags: ['Comic Book', 'Ink/Sketch', 'Stylistic'], thumb: 7,
    separate: true, upscale: false, filters: [{ type: 'colour', brightness: 100, contrast: 120, saturation: 90 }],
    charStart: myComic.charStart, charEnd: myComic.charEnd, sceneStart: myComic.sceneStart, sceneEnd: myComic.sceneEnd,
    basedOn: null, previewsReady: true, publishedId: 'c-m4', publishedVersion: 1.11,
  });

  // The published copies of the user's two published styles, as others see them.
  db.communityStyles.push(Object.assign({}, db.myStyles[0], {
    id: 'c-m1', num: null, likes: 214, adds: 388, worldUses: 47, trending: 64,
    publishedAt: NOW - 45 * DAY, updatedAt: NOW - 7 * DAY, liked: false, published: true,
    tags: db.myStyles[0].tags.slice(),
  }));
  db.communityStyles.push(Object.assign({}, db.myStyles[1], {
    id: 'c-m4', num: null, likes: 96, adds: 151, worldUses: 12, trending: 45,
    publishedAt: NOW - 120 * DAY, updatedAt: NOW - 33 * DAY, liked: false, published: true,
    tags: db.myStyles[1].tags.slice(),
  }));

  // ---------------------------------------------------------------------------
  // NEW: star ratings (1–5) on three criteria. Only players who have the
  // style in their library (and didn't make it) can rate it.
  // #help Stored per style as a running sum + count per criterion, plus the
  //       demo user's own rating (0 = not rated). On the site this would be a
  //       ratings table (user, style, criterion, stars) with cached totals.
  //       Starting numbers are invented, from a fixed seed.
  // #integrate NEW TABLE style_ratings (user, listing, criterion, stars) +
  //       NEW cached columns on community_styles (rating_<criterion>_sum and
  //       _count) so sorting never has to add up every vote.
  // ---------------------------------------------------------------------------
  IW.RATING_CRITERIA = [
    { id: 'consistency', label: 'Consistency', help: 'Does it give the same look turn after turn, across characters and scenes?' },
    { id: 'quality', label: 'Quality', help: 'Clean, detailed pictures without glitches, extra fingers or muddy faces.' },
    { id: 'aesthetic', label: 'Aesthetic', help: 'How good it looks: would you want your story drawn this way?' },
  ];
  var rr = seeded(4242);
  db.communityStyles.forEach(function (c) {
    var votes = Math.max(3, Math.round(c.adds * (0.08 + rr() * 0.12)));
    var base = c.filler ? 2.6 + rr() * 1.9 : 3.6 + rr() * 1.3; // hand-made styles rate higher
    c.ratings = {};
    c.myRating = {};
    IW.RATING_CRITERIA.forEach(function (k) {
      var avg = Math.min(4.95, Math.max(1.2, base + (rr() - 0.5) * 0.9));
      c.ratings[k.id] = { sum: Math.round(avg * votes), count: votes };
      c.myRating[k.id] = 0;
    });
  });

  // ---------------------------------------------------------------------------
  // NEW: Imported styles. Each one is a frozen snapshot of a community style
  // at the version the user added. `updateAvailable` drives the green arrow.
  // #help On the site this would be a link row (user, community style id,
  //       version added) — the snapshot here just stands in for that.
  // #integrate NEW TABLE style_library (user, listing, version_added,
  //       definition snapshot, superseded). A snapshot, not a live link: the
  //       author changing their style must not change a player's pictures
  //       until the player chooses Update.
  // ---------------------------------------------------------------------------
  function snapshot(id, version) {
    var s = db.communityStyles.find(function (x) { return x.id === id; });
    return Object.assign({}, s, {
      id: 'i-' + id + '-' + version, sourceId: id, version: version, tags: s.tags.slice(), filters: s.filters.slice(),
    });
  }
  db.library = [snapshot('c2', 2.04), snapshot('c4', 1.02), snapshot('c5', 1.08)];
  // NEW: how each copy was found (see add_style_to_library in server.js).
  db.library[0].route = 'browse'; db.library[1].route = 'link'; db.library[2].route = 'picker';
  // 16-Bit Hero was added at v1.02; the author has since published v1.05.
  db.library[1].charEnd = 'Limited palette, hard pixel edges, no anti-aliasing.';

  // ---------------------------------------------------------------------------
  // Standard styles (the site's defaults) per model, as in the real picker.
  // #integrate EXISTING image_style rows with type='standard' (seeded by
  //       image_style_service; picker_payload already returns them in seed
  //       order). Nothing new here.
  // ---------------------------------------------------------------------------
  function std(id, name, model, thumb, look) {
    var p = prompts(look, 'Balanced exposure and natural colour.');
    return Object.assign({ id: id, num: null, name: name, model: model, author: 'Infinite Worlds', thumb: thumb,
      version: null, tags: [], separate: true, upscale: false, filters: [], standard: true }, p);
  }
  // The live site's 62 standard styles, by their real display names (seed
  // order, from the picker payload). DEMO ONLY: pictures reuse the 23
  // official thumbnails in turn, and the prompts are invented from the name.
  var STANDARD_NAMES = {
    manticore: ['Photorealistic 1 (Default)', 'Photorealistic 2 (Hollywood movie)', 'Photorealistic 3 (Everyone is beautiful)',
      'Photorealistic 4 (Dramatic)', 'Photorealistic 5 (Candid photo)', 'Anime', 'Pseudorealistic CGI', 'Pulp fantasy', 'Dark fantasy',
      'Colorful fantasy', 'Comic book', 'Cyberpunk', 'Retro video game', 'Noir drawing', 'Pencil drawing', 'Digital illustration',
      'Vector art', 'Retro illustration', 'Anime 2', 'Anime 3 (retro)', 'Concept art', 'Pop art poster'],
    wyvern: ['Anime 1', 'Anime 2', 'Anime 3 (Classic)', 'Comic book', 'CGI', '2.5D illustration', 'Pixel art 1', 'Pixel art 2',
      'Photorealistic 1 (Cinematic)', 'Photorealistic 2 (Modern noir)', 'Lego', 'Minecraft'],
    gryphon: ['Example photograph 1', 'Example photograph 2', 'Example anime', 'Example painting (cyberpunk)'],
    flux1: ['Photorealistic 2', 'Photorealistic 1', 'Classic', 'Anime', 'Illustration 2', 'Illustration', 'Comic artbook', 'Modern comic',
      'Epic fantasy', 'Retro video game 2', 'Retro video game', 'Classic comic', 'Ink drawing', 'Cartoon', 'Pixar', 'Anime2',
      'Anime3 (JoJo style)', 'Amigurumi', 'Claymation nightmare', 'Muppets'],
    sd15: ['Anime', 'Classic', 'Extra realistic', 'Dreamshaper'],
  };
  db.standardStyles = [];
  ['manticore', 'wyvern', 'gryphon', 'flux1', 'sd15'].forEach(function (m) {
    STANDARD_NAMES[m].forEach(function (name) {
      var n = db.standardStyles.length;
      db.standardStyles.push(std('s' + (n + 1), name, m, (n * 7) % 23, name.toLowerCase().replace(/\s*\(.*\)/, '') + ' picture'));
    });
  });

  // The style the "current adventure" is using (shown as CURRENT STYLE).
  // #integrate EXISTING the game's applied style (picker_payload's
  //       `applied`). The ids here are demo ids, not image_style uuids.
  db.account.currentStyleId = 's1';   // Photorealistic 1 (Default), Manticore

  // ---------------------------------------------------------------------------
  // NEW: COMMUNITY WORLDS, so profile pages have worlds to list.
  // #help Entirely invented, from word lists with a fixed seed, so every load
  //       is the same. Every style author also gets 1–8 worlds. Covers reuse
  //       the site's own example-world pictures and style thumbnails. On the
  //       site this is the existing published-worlds table.
  // #integrate EXISTING TABLE community_worlds (services.model.worlds.community
  //       .CommunityWorld): author_name, title, version, tag_display,
  //       description, turns_played, created_at, last_updated_at,
  //       preview_image_url. DEMO ONLY: the generator below — delete it.
  // ---------------------------------------------------------------------------
  IW.WORLD_TAGS = [
    ['Fantasy', '🧙'], ['Sci-Fi', '🚀'], ['Mystery', '🔍'], ['Horror', '👻'], ['Romance', '💕'], ['Adventure', '🗺️'],
    ['Magic', '✨'], ['Modern Day', '🏙️'], ['School/College', '🎓'], ['Survival', '🏕️'], ['Supernatural', '🕯️'],
    ['Slice-of-Life', '☕'], ['Post-Apocalyptic', '☢️'], ['Pirates', '🏴‍☠️'], ['Comedy', '🎭'], ['Historical', '🏛️'],
  ].map(function (t) { return { name: t[0], icon: t[1] }; });
  var W_START = ['The', 'Beyond the', 'Beneath the', 'Return to the', 'Secrets of the', 'Escape from the', 'Heirs of the', 'Night at the'];
  var W_ADJ = ['Clockwork', 'Sunken', 'Forgotten', 'Burning', 'Silent', 'Crimson', 'Hollow', 'Starlit', 'Shattered', 'Gilded', 'Frozen',
    'Haunted', 'Endless', 'Iron', 'Whispering', 'Neon', 'Last', 'Wandering'];
  var W_NOUN = ['Academy', 'Kingdom', 'Station', 'Library', 'Harbour', 'Citadel', 'Carnival', 'Expedition', 'Archive', 'Frontier',
    'Manor', 'Colony', 'Labyrinth', 'Court', 'Railway', 'Island', 'Observatory', 'Guild'];
  var W_HOOK = [
    'You arrive with nothing but a borrowed name and a letter you were told never to open.',
    'A storm strands you somewhere that does not appear on any map, and the locals seem to have been expecting you.',
    'Your first day on the job goes wrong in every way that matters, and one way nobody could have predicted.',
    'An old friend sends a single word in the middle of the night: run.',
    'The rules here are simple, everyone says. Nobody agrees on what they are.',
    'You wake up with a debt, a map, and a talking cat who insists it is your lawyer.',
  ];
  var W_GOAL = [
    'Find out who you can trust before the season turns.',
    'Build alliances, uncover the truth, and decide what you are willing to lose.',
    'Survive long enough to learn why you were chosen.',
    'Every choice reshapes the world, and the world remembers.',
    'Romance, rivalry and ruin are all on the table.',
  ];
  var COVERS = ['assets/official/worlds/college-of-magic.webp', 'assets/official/worlds/outbreak.jpg', 'assets/official/worlds/tortuga.jpg',
    'assets/official/worlds/hogwarts-professor.jpg'];
  for (var ci = 0; ci < 23; ci++) COVERS.push('assets/official/style-thumbs/thumb-' + (ci < 10 ? '0' : '') + ci + '.webp');

  var wr = seeded(777);
  function wpick(a) { return a[Math.floor(wr() * a.length)]; }
  function wint(lo, hi) { return lo + Math.floor(wr() * (hi - lo + 1)); }

  var authorNames = [];
  db.communityStyles.forEach(function (c) { if (authorNames.indexOf(c.author) < 0) authorNames.push(c.author); });
  db.communityWorlds = [];
  authorNames.forEach(function (name) {
    var n = name === IW.ME.name ? 3 : wint(1, 8);
    var big = !db.communityStyles.find(function (c) { return c.author === name && c.filler; }); // hand-made authors get busier worlds
    for (var k = 0; k < n; k++) {
      var tg = [], tc = wint(2, 5);
      while (tg.length < tc) { var t = wpick(IW.WORLD_TAGS).name; if (tg.indexOf(t) < 0) tg.push(t); }
      var made = wint(20, 700);
      db.communityWorlds.push({
        id: 'w' + db.communityWorlds.length, author: name, authorId: 'u-' + name.toLowerCase(),
        title: wpick(W_START) + ' ' + wpick(W_ADJ) + ' ' + wpick(W_NOUN),
        version: Math.round((1 + wint(0, 30) / 100) * 100) / 100,
        tags: tg, img: wpick(COVERS),
        text: wpick(W_HOOK) + ' ' + wpick(W_GOAL),
        turns: big ? wint(400, 14000) : wint(20, 2400),
        createdAt: NOW - made * DAY,
        updatedAt: wr() < 0.4 ? NOW - made * DAY : NOW - wint(1, made) * DAY,
        liked: false,
      });
    }
  });
  db.communityWorlds.forEach(function (w) { if (w.authorId === 'u-' + IW.ME.name.toLowerCase()) w.authorId = IW.ME.id; });

  // ---------------------------------------------------------------------------
  // NEW: profile showcases — up to 4 worlds and 4 styles a player pins to the
  // top of their profile. Other players' picks are preset (their most played
  // / most added); yours start with one style so the empty slots show.
  // #integrate NEW COLUMNS on user_data: world_showcase and style_showcase
  //       (simple lists of up to SHOWCASE_MAX uuids, in display order).
  //       joinedAt = the user's signed_up date. DEMO ONLY: the preset picks.
  // ---------------------------------------------------------------------------
  IW.SHOWCASE_MAX = 4;
  db.profiles = {};
  // Lazily makes a player's profile row the first time it's asked for.
  db.profileFor = function (name) {
    if (!db.profiles[name]) {
      var ws = db.communityWorlds.filter(function (w) { return w.author === name; }).sort(function (a, b) { return b.turns - a.turns; });
      var ss = db.communityStyles.filter(function (c) { return c.author === name; }).sort(function (a, b) { return b.adds - a.adds; });
      var take = name.length % 3 + 2; // 2–4, so profiles differ
      db.profiles[name] = {
        worldShowcase: ws.slice(0, Math.min(take, ws.length)).map(function (w) { return w.id; }),
        styleShowcase: ss.slice(0, Math.min(take, ss.length)).map(function (c) { return c.id; }),
        joinedAt: Math.min.apply(null, ws.map(function (w) { return w.createdAt; }).concat(ss.map(function (c) { return c.publishedAt; }), [NOW])) - 30 * DAY,
      };
    }
    return db.profiles[name];
  };
  db.profileFor(IW.ME.name);
  db.profiles[IW.ME.name].worldShowcase = [];
  db.profiles[IW.ME.name].styleShowcase = ['c-m4'];
})(window.IW);
