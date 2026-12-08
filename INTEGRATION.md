# Integrating Community Styles, Player Profiles and the Style Bulk Tester into Infinite Worlds

**For:** the Infinite Worlds team.
**Demo:** https://fwesdxcfrtgv.github.io/iw-style-features-demo/ (source: this repository).
**Status:** a proposal with a working mock-up and a specification. Nothing here has been run inside the real app.

## How to read this

The demo is a static web page with invented data. It is built so that moving it into the site is mostly a matter of filling in known blanks:

- **The data boundary matches Anvil's.** The demo's pages never touch data. Every read and write goes through `IW.server.call('<name>', …)` in [js/server.js](js/server.js), the demo's copy of `anvil.server.call`. Each of the 36 functions there is one server method, named after the site's own method where one exists.
- **Every connection point is tagged.** `#integrate` comments mark each place the demo stands in for the site: **EXISTING** (reuse what the site has), **EXTEND** (add to it), **NEW** (write it) or **DEMO ONLY** (leave it out). Run `grep -rn "#integrate" js` to list them. [Appendix B](#appendix-b-every-integrate-note) lists them all.
- **The site's language is supplied where it saves work.** [anvil/](anvil/) holds Python: a shared rules module (tested), a server module written against proposed tables, and tests.

### What this is based on

The site's browser code is public: the Anvil client Python is delivered to every visitor. Names here come from that code, for example `services.model.ImageStyle`, `picker_payload`, `MainForm.ChangeImageModelForm`, `CommunityWorld`, `report_world_dialog.py`, `TopBar.navigation` and `page_policy.py`. The **server code and table schemas were not visible**, so:

- anything about server internals or column names not seen in client code is marked **ASSUMPTION**;
- the Python server module is a precise specification in code, not tested code.

The guide was then checked against the live site (version 1.2220, December 2026) by using it normally on a test account: customising a standard style, drawing a test image, regenerating previews, sharing, and browsing and searching worlds. The calls and data shapes it describes are the ones the site actually sends. Nothing was published, rated or reported, and no server function was called directly. A clearly labelled test world was then published, updated and managed on the test account (after the account met the 30-turn rule), so the publishing, update, tags, share and stats steps in [4.4](#44-how-world-publishing-works-today) are confirmed on the live site.

### Sizes, roughly

| Part | Size | Why |
|---|---|---|
| Data: 4 new tables, new columns on 3 | Small | Plain rows; nothing unusual |
| Server: ~20 new calls, ~8 extended | Medium | Ownership checks and transactions, as the site already does |
| Picker changes (Imported group, Top group, version, publish) | Medium | The picker form is large; the changes are additions |
| New pages: Community Styles, Manage, Profile, Bulk Tester | Large | Four full-page forms, mostly built from existing world-browser parts |
| Notifications, reports, stats, trending task | Medium | Each reuses an existing system |

You can ship it in stages; [section 12](#12-suggested-order) suggests an order.

---

## 1. Checklist

Each item links to its detail below.

**Data**
- [ ] New table `community_styles` ([2.1](#21-new-table-community_styles))
- [ ] New table `style_library` ([2.2](#22-new-table-style_library))
- [ ] New table `style_likes` ([2.3](#23-new-tables-style_likes-and-style_ratings))
- [ ] New table `style_ratings` ([2.3](#23-new-tables-style_likes-and-style_ratings))
- [ ] New columns on `image_style`: `version`, `tags`, `based_on`, `published_listing` ([2.4](#24-new-columns-on-existing-tables))
- [ ] New columns on `user_data`: `world_showcase`, `style_showcase` ([2.4](#24-new-columns-on-existing-tables))
- [ ] Style tags: a `kind` on the `tags` table, or a fixed list ([2.5](#25-style-tags))
- [ ] Backfill: existing user styles get `version = 1.00` and `tags = []` ([2.6](#26-backfill))

**Server**
- [ ] Add `anvil/client_code/style_rules.py` as `services/style_rules.py` ([3](#3-shared-rules-module))
- [ ] Extend existing `ImageStyle` methods ([4.1](#41-existing-methods-to-extend))
- [ ] Write the new calls ([4.2](#42-new-server-calls))
- [ ] Scheduled task: trending score and picker top-N cache ([4.3](#43-scheduled-task))

**Pages and dialogs**
- [ ] Image Style picker additions in `MainForm.ChangeImageModelForm` ([5.1](#51-the-image-style-picker-mainformchangeimagemodelform))
- [ ] Edit style additions: version, tags, attribution, Publishing ([5.2](#52-edit-style-and-the-new-view-style))
- [ ] New read-only View Style, with Ratings ([5.2](#52-edit-style-and-the-new-view-style))
- [ ] New page `CommunityStylesPage` ([5.3](#53-new-pages))
- [ ] New page `ManageCommunityStyles` (+ Edit tags, Stats) ([5.3](#53-new-pages))
- [ ] New page `ProfilePage` ([5.3](#53-new-pages))
- [ ] New page `StyleBulkTesterPage` ([5.3](#53-new-pages))
- [ ] Add every new page to `TopBar/page_policy.py` ([5.4](#54-navigation-and-the-top-bar))
- [ ] Top bar: "Community styles" menu item; "Your public profile" in the profile menu ([5.4](#54-navigation-and-the-top-bar))
- [ ] Author names open `ProfilePage` instead of the author search ([5.5](#55-author-links))
- [ ] Created / Updated / Report line on style cards ([5.6](#56-created--updated--report))

**Systems the feature plugs into**
- [ ] Images: previews and test pictures ([6](#6-images-ai-and-credits))
- [ ] Credits: server-side charging for the tester ([6](#6-images-ai-and-credits))
- [ ] Notifications: "author updated a style you use" ([7](#7-notifications))
- [ ] Reports and moderation for styles ([8](#8-reports-and-moderation))
- [ ] Generation log: record the style used, for Stats and profiles ([9](#9-stats-and-the-generation-log))
- [ ] Theme roles for the new UI ([10](#10-styling))
- [ ] Tests ([11](#11-tests))
- [ ] Product decisions still open ([13](#13-open-product-decisions))

---

## 2. Data

Types are Anvil Data Tables column types. "Link" = link to a row.

### 2.1 New table `community_styles`

One row per published style. The author keeps editing their own `image_style` row. Publishing copies it here, and "Update published style" copies it again.

Worlds do this with a catalogue row (`community_worlds`) that links to an immutable `shared_world_snapshots` row; every update adds a new snapshot and keeps the old ones, and stats add up across them by `creator_title_sig`. Doing the same for styles (a `community_style_snapshots` table, with `community_styles.snapshot` pointing at the current one) costs one more table and gives version history and per-version stats for free. The columns below work either way.

| Column | Type | Notes |
|---|---|---|
| `uuid` | Text | Public id |
| `user` | Link → users | Author |
| `style` | Link → image_style | The author's own style it was published from |
| `author_name` | Text | As `community_worlds.author_name` |
| `display_name` | Text | Copied from the style |
| `image_model` | Link → image_model | |
| `definition` | Simple object | Copied from the style: the four `imageStyle*Pre/Post` prompts, `imageStylePromptRewriting`, `imageStyleFilters` |
| `version` | Number | e.g. 1.04 |
| `tags` | Simple object | List of tag names |
| `based_on` | Simple object | `None` or `{uuid, display_name, author_name}` of the original. Carried through every copy |
| `preview_hash` | Text | Which preview pictures to show (**ASSUMPTION**: previews are keyed by hash, as `image_style.preview_hash` suggests) |
| `created_at`, `last_updated_at` | Datetime | Card line: "Created … · Updated …" |
| `like_count`, `add_count`, `world_use_count` | Number | Cached counts |
| `trending_score` | Number | From the scheduled task |
| `rating_<k>_sum`, `rating_<k>_count`, `rating_<k>_score` | Number | For k in `consistency`, `quality`, `aesthetic` (9 columns). `_score` is the weighted average that the rating sorts use |
| `image_count` | Number | Pictures drawn with it (generation log; see [9](#9-stats-and-the-generation-log)) |
| `search_text`, `tag_search_text` | Text | Lower-cased name, author and prompts; `" Anime Manga "` for tag matching. Refreshed on publish and update |
| `is_hidden` | Boolean | Moderation |

### 2.2 New table `style_library`

The player's "Imported styles": a **frozen copy**, not a live link, so an author's change never alters a player's pictures until the player chooses Update.

| Column | Type | Notes |
|---|---|---|
| `uuid` | Text | |
| `user` | Link → users | |
| `listing` | Link → community_styles | Set to `None` if the author unpublishes. The copy stays, but can no longer update |
| `display_name`, `author_name` | Text | Copied |
| `image_model` | Link → image_model | |
| `definition` | Simple object | The snapshot that is used when the style is applied |
| `version_added` | Number | Compared with `listing.version` for the update arrow |
| `superseded` | Boolean | Set when the player chose "Add separately"; hides that copy's arrow |
| `preview_hash` | Text | |
| `added_at` | Datetime | Also feeds trending |

### 2.3 New tables `style_likes` and `style_ratings`

- `style_likes`: `user`, `listing`, `created_at`.
- `style_ratings`: `user`, `listing`, `criterion` (text), `stars` (number 1–5), `updated_at`. One row per player per style per criterion.

Likes could instead be a list on `user_data`, as world favourites (`favorites`) are. A table makes "likes in the last 7 days" (trending) a simple query.

### 2.4 New columns on existing tables

| Table | Column | Type | Notes |
|---|---|---|---|
| `image_style` | `version` | Number | Shown as v#.##. Rule: `style_rules.next_version` |
| `image_style` | `tags` | Simple object | |
| `image_style` | `based_on` | Simple object | As on `community_styles` |
| `image_style` | `published_listing` | Link → community_styles | `None` when unpublished |
| `user_data` | `world_showcase`, `style_showcase` | Simple object | Ordered lists of at most 4 uuids |

`ImageStyle.view_columns` and `list_fetch_spec` need the new `image_style` columns so the picker receives them. Add the new columns to `_server_safe_fields` only if the backfill writes them.

### 2.5 Style tags

There are 26 tags; the list is in `style_rules.STYLE_TAGS`, with icons. You can either:

- add a `kind` column to the existing `tags` table and add the tags as `kind='style'` rows, reusing `TagFilterPanel` and `usage_count` as worlds do; or
- keep them as the constant list in `style_rules.py`.

Either way, copy the world **Edit tags** dialog: up to 8 tags, drag to reorder, the first two marked *Primary* and *Secondary*, tags grouped by category with an emoji and a usage count. Worlds get AI-suggested tags on first publish (`tag_ai.set_world_tags_by_slugs`), and the author's later edits survive updates; on the live test all four suggested tags were right. Suggesting a style's first tags from its prompts would work the same way.

### 2.6 Backfill

Existing user styles: `version = 1.00`, `tags = []`, `based_on = None`, `published_listing = None`. Run it from the same path as the image-style seed and backfill (`images.image_style_service`).

---

## 3. Shared rules module

Copy [anvil/client_code/style_rules.py](anvil/client_code/style_rules.py) to `client_code/services/style_rules.py`. It works like `services.report_flows`: the browser shows the rules and the server enforces the same ones. It uses no Anvil imports and nothing Skulpt can't run, and has 17 passing tests ([anvil/tests](anvil/tests)). It holds:

- the version rule;
- the publish checklist;
- the attribution rule for copies;
- who may rate, vote arithmetic and the weighted score;
- tag cleaning;
- showcase limits;
- the rating criteria with their help text.

---

## 4. Server

[anvil/server_code/community_styles.py](anvil/server_code/community_styles.py) has a Python version of each new call. Every call checks the signed-in user and writes inside `@tables.in_transaction`, as the site's model methods do. It could become `@anvil.server.server_method`s on a new `services.model.CommunityStyle` portable class, matching `CommunityWorld` and `ImageStyle`.

The demo function in [js/server.js](js/server.js) with the same name shows exactly how each call should behave.

### 4.1 Existing methods to extend

| Site method | Change | Demo function |
|---|---|---|
| `ImageStyle.picker_payload` | Also return `library` (the caller's `style_library` rows, each with an `update_available` flag) and `top` (the top 10 community styles for each offered model, from a cache). It is still one round trip | `picker_payload` |
| `ImageStyle.save_style` | Store `version` and `tags`. It already receives `source_uuid` (the style a customised one came from) — **store it**: that is the `based_on` link, nearly free. "Save as unpublished copy" is a save to a new row at v1.00 | `save_style`, `save_style_copy` |
| `ImageStyle.duplicate_style` | Accept a community listing, a library entry or a standard style as the source. Write `based_on` by `style_rules.based_on_for_copy` | `duplicate_style` |
| `ImageStyle.delete_style` | If the style is published, also unpublish it | `delete_style` |
| `ImageStyle._get_visible` / `editor_detail` | Also return community listings and the caller's library entries (read-only) | `get_style` |
| `ImageStyle.start_test_image` / `test_image_progress` | The Bulk Tester starts many at once (see `start_test_images`). Today it takes `(model_name, definition, subject_name, illustration, session_id)`, where `illustration` holds exactly the tester's fields: `illustrationSubject`, `illustrationSubjectIsACharacter`, `illustrationAppearance`, `illustrationClothing`, `illustrationExpression`, `illustrationSetting`. The tester sends its own values instead of the game picture's | `start_test_images` |
| Apply path (`make_snapshot` / `write_into_adventure`) | Applying a library entry uses its snapshot | `apply_style` |
| `CommunityWorld` list for an author | Used by the profile page; no change if `author_name` is indexed | `get_author_profile` |

**Reuse unchanged:**
- `ImageStyle.start_draft_preview`, which draws and charges for editor previews.
- `ImageStyle.start_share` / `style_share_dialogs.share_style`. Style share links already exist, and they already give the receiver "an independent copy" that later changes don't touch: the same model as Imported styles. **Publishing is a public version of a share link**, so the `images.style_sharing` pipeline (`start_style_share`, `shared_style_detail`, `add_shared_style`) is the natural base for `publish_style` and `add_style_to_library`.
- `ImageStyle.add_shared_style`, whose copying code `add_style_to_library` can share.
- **Not the style-judging page.** `/judge-styles` is a one-off competition, run only when a new image model is added and needs default styles. It is blind and judges single pictures, which suits picking defaults but not rating styles: the ratings we use (how good, how consistent, how well it fits a world) can only be given honestly after using the style in a game. Ratings therefore come from players who have the style in their library, in the new `style_ratings` table.
- `CommunityWorld` favourites, for the heart on world rows.
- `submit_world_report` and `services.report_flows`, as the pattern for style reports.

### 4.2 New server calls

| Call | Who may call | What it does |
|---|---|---|
| `search_community_styles(view, page, per_page)` | anyone | Filter by model, tags (all must match), "hide edited", text in name, author or prompts. Sort by trending, newest, likes, adds, updated, your likes, or one of the three rating scores. Paged on the server |
| `toggle_style_like(listing)` | signed in | Like or unlike, keeping `like_count` in step |
| `add_style_to_library(listing)` | signed in, not the author | Frozen copy; `add_count += 1` |
| `remove_style_from_library(entry)` | owner of the entry | `add_count -= 1` when no copies remain |
| `update_library_entry(entry, 'replace' or 'separate')` | owner of the entry | Take the author's newer version, replacing this copy or adding it alongside |
| `rate_style(listing, criterion, stars)` | in library, not the author | Upsert or clear a vote; update the cached sum, count and score |
| `publish_style(style, declaration_version)` | owner | Checklist (`can_publish`), then the same gates and steps as worlds ([4.4](#44-how-world-publishing-works-today)), then a new listing. Run as a background task |
| `update_published_style(style, declaration_version)` | owner | Declaration again, moderation, re-classify; copy the style to the listing; notify holders ([7](#7-notifications)). No usage bar or cooldown, as for worlds |
| `unpublish_style(listing)` | owner | Remove the listing. Holders keep their copies, now unlinked |
| `set_style_tags(listing, tags)` | owner | At least one tag; the version doesn't change |
| `my_published_styles()` | signed in | For Manage Community Styles |
| `style_stats(listing)` | owner | Totals plus 30 days per day ([9](#9-stats-and-the-generation-log)) |
| `get_author_profile(author_name)` | anyone | Public data only: worlds, styles, the two showcases, turns played across their worlds, images drawn with their styles, join date |
| `set_profile_showcase('worlds' or 'styles', uuids)` | signed in | Own items only, at most 4, order kept |
| `submit_style_report(listing, type, description)` | signed in | As `submit_world_report` |
| `start_test_images(slots, per_style, prompt)` | signed in | 1–20 styles × 1–5 pictures. Charge on the server, then start one `start_test_image` per picture |

### 4.3 Scheduled task

`refresh_style_trending_scores` (in the Python module) runs hourly. It recomputes `trending_score` from likes and adds in the last 7 days, decayed by age. It's also a good moment to refresh the picker's cached top-10 per model and each listing's `image_count`. The demo's formula is a placeholder: match whatever worlds' `trending_score` uses.

### 4.4 How world publishing works today

Seen on the live site: "Add community world" calls `startPublishToCommunityTask(user_world_uuid, declaration_version="v2")`. For a new account it returned `{status:"error", reason:"insufficientTurns", detail:{turns_taken, turns_required, worlds_added}}`; once the account had 30 turns it returned `{status:"pending", notification_uuid, preview_url}`, and the browser polled an Anvil `BackgroundTask` (`get_state`: `progress`, `status:"Checking your world…"`, `estimated_duration_seconds`) until `{outcome:"approved", finished:true}` (about 40 s, with "Close and notify me when ready"). Updates go through `startUpdateCommunityWorldTask(community_uuid, user_world_uuid, declaration_version)` the same way. The steps below are from the site's client code (`CommunityWorld.validate_for_publishing`, `create_from_snapshot`, `update_from_user_world`) and match what the live run showed. Publishing a style should follow the same steps.

**Checks, in order:** a moderator's sharing block → `sharingBlocked`; a verified email → `emailRequired`; the current declaration version (`services.sharing_declaration`) → `declarationRequired`; enough turns played, max(30, 20 × N) for the Nth world, counted by a `community_worlds_added` counter that deleting never lowers → `insufficientTurns`; a 24-hour cooldown → `sharingTooQuickly`; the caller is the creator or sharer → `notCreator`; no duplicate snapshot, signature or (normalised) title → `alreadyPresent` / `nameAlreadyPresent`.

**Then:** an author name (generated if missing); AI moderation of the whole document (`moderateWorldForSharing`; blocked → a row in `rejected_shared_worlds`); a unique 6-character share code; Permissions copied from the source; AI mature / NSFW / tag classification; `CommunityWorldDeclaration.record(…, PUBLISH, version)`; a similarity index for moderators; the cooldown stamp and counter bump.

**Updates** (`startUpdateCommunityWorldTask(community_uuid, user_world_uuid, declaration_version)`): the declaration is ticked again, moderation and classification run again (a moderator's mature/NSFW flag can't be lowered; hand-edited tags survive), a new snapshot keeps the original creator, and an UPDATE declaration is recorded. No turns bar and no cooldown.

**For styles:**

| World step | Style equivalent |
|---|---|
| Declaration text and version | Its own text (own work or credited, not spam, previews in good taste, Terms), its own version, re-ticked on every update |
| 30 turns, +20 per world | A bar suited to styles, e.g. a number of turns or test pictures drawn with the style; same never-decreasing counter |
| 24-hour cooldown | Reuse as is |
| Duplicate title / signature | Same, per model |
| `moderateWorldForSharing` on the JSON | Moderate the four prompts and the name; the preview pictures are already moderated when drawn |
| Mature / NSFW classification, tags | Style tags are chosen by the author ([2.5](#25-style-tags)); classification only sets mature / NSFW |
| Similarity index | Very useful for styles: near-identical prompt pairs are the main spam risk |
| Background task + progress dialog | Same |
| Server-only writes on the catalogue; owner deletes through a server function | Same (`unpublish_style`) |
| Share link (`getShareLinkForCommunityWorld(reference_code)`) adds **the latest version** to the follower's library | Same for a published style's link (private style share links copy instead) |
| Anonymous author name on first publish ("Spirited Opal Leopard") | Same; style and world authors share one author name |

**Live results that change the style design:**
- **Worlds never tell copy holders about updates.** Copies (by Make copy or share link) stay on the version they took, with no hint and no notification. The Imported-style "update available" notice and *Update Style* choice ([7](#7-notifications)) are therefore new behaviour, not a reuse; build them in full. **The same logic would suit worlds:** an icon on a copied world when its source has a newer published version, and clicking it offers the update as a replacement or as a separate copy.
- **Updating a world picks the source from a title-matched dropdown** that also lists the author's own copies (told apart only by version and date), so the wrong one is easy to push. Bind *Update published style* to `image_style.published_listing` instead, so there's nothing to choose.
- **Test pictures: one generation per version.** In the live style editor, changing anything that affects generation (prompt, filters, model; not the name) shows an OUT OF DATE badge and enables Regenerate; reverting the change removes the badge and disables it again. Regenerate can't be pressed twice on the same version, so authors can't reroll until the samples look good: a consistent prompt is the only way to good samples. Published styles should show these same samples.
- **Tags save instantly** (`CommunityWorld.set_tags(row, slugs)`): no moderation, no declaration, no version change. Do the same for `set_style_tags`.
- **Author names are shared and live:** `saveAuthorName` renames the author on every existing listing. Styles should use the same `user_data.author_name`.
- **Record how a style was reached**, as worlds do in `source.route` (`copy`, `link`, `search`); it feeds "found via" stats. For styles: picker, browse page, share link, profile.
- **Curation columns:** `community_worlds` also has `quality_score`, `trending_score_override`, `trending_random_boost`, `was_on_front_page_yesterday` and `is_flagged`; give `community_styles` the same so moderators can curate.

**Unpublishing, seen live.** Deleting from *Manage your community worlds* calls `delete_own_community_world(uuid)` → `{success:true}`. The listing leaves search and favourites at once; the author name stays; copies already taken keep working, with a `source` that now points at nothing; games already started keep working (a game is its own copy). The old share link then loads the home page **with no message at all**. For styles: same behaviour for copies (already the plan for `unpublish_style`), but a dead style link or listing should say "This style is no longer published" — and tell a holder their copy still works.

The Manage page's **Stats** call is `get_creator_stats_for_uuid(uuid, include_owner_plays)`; with fewer than 5 unique players it shows "This world has 0 of 5 unique players so far. Once a 5th player starts it, you'll see its stats here."

---

## 5. Pages and dialogs

The site has no router: pages change with `open_form`, through `TopBar.navigation.open_page`. The demo's `#/…` addresses are demo-only; each becomes a form.

### 5.1 The Image Style picker (`MainForm.ChangeImageModelForm`)

The picker opens from `MainForm.showSelectImageModelMenu` and `EditAdventureForm.button_change_image_model_click`. Additions, all fed by the extended `picker_payload`:

1. **Two buttons at the top**, *Community styles* and *Style Bulk Tester*.
2. **Imported styles group**, between Your styles and Standard styles. Imported styles can be previewed, applied, viewed and customised, but never edited. A green ↑ appears when the author has a newer version. The card menu offers Update style, View details, Customize, and Remove from your styles.
3. **Top community styles group**, last: the 10 trending for the chosen model, with rank, likes and adds. Each can be previewed, applied, added or customised.
4. **One model-chip row** at the top, with an *All models* chip, filtering every group in the browser as today.
5. **Your styles** cards show their version, plus a globe when published. The card menu gains *Publish…* or *Manage published*.
6. **Author names** link to profiles.
7. **"Select" mode** for the Bulk Tester: the same dialog, but the footer button picks a style for a tester slot.

### 5.2 Edit style, and the new View style

**Edit style** (the picker's editor layer) gains:

- a **Version** field. It goes up by 0.01 on each save with changes, unless the player typed a value; a new style saves as 1.00;
- **Tags**, a multi-select;
- an **"Edited style based on 'X' by Y"** line under "by", where X opens the original and Y opens the profile;
- a **Publishing** section: the checklist, then *Publish style*, then a confirmation that recommends the Bulk Tester;
- for a published style, saving asks: **Update published style** or **Save as unpublished copy**.

**View style** (new) is the editor layout read-only, for community, imported and standard styles. It has:

- likes, adds and worlds-using counts;
- Add / Remove;
- Customize;
- *Update Style* when a newer version exists;
- the Created / Updated / Report line;
- **Ratings**: averages for all three criteria for everyone, and star buttons for players who may rate. Clicking the same star again clears your rating.

### 5.3 New pages

Each is a full-page form with the top bar.

| Page | Build it from | Contents |
|---|---|---|
| `CommunityStylesPage` | `WorldBrowser.Worlds` (search box, sort dropdown with its help line, `TagFilterPanel`, pager with 20/40/60/80/100 per page) | Style cards: picture of the chosen sample scene with the version, name (model), author link, ♥ likes, + adds, 🌍 worlds, and the Created / Updated / Report line. The 9 sorts. Model chips, "Hide edited styles", sample-scene menu |
| `ManageCommunityStyles` | `WorldBrowser.ManageCommunityWorlds` | Each published style: Update (opens the editor), Edit Tags, Share, Delete, Stats. The Stats popup is built like `WorldStats` / `BasicPlot`; world stats stay locked until 5 unique players (`world_stats_privacy.PRIVACY_THRESHOLD`) and let the owner leave out their own plays — do the same |
| `ProfilePage` | `WorldTemplate` rows and the community style cards | Name, join month, 4 public stats, a Worlds / Styles switch, a showcase of up to 4 (on your own profile: pin, unpin, drag to reorder), all published items with sort and pager |
| `StyleBulkTesterPage` | New | 1–20 slots (choose a style with the picker in select mode; edit, clear or remove a slot; "+" inserts a slot), 1–5 images per style, the Character? Yes/No prompt fields, total cost, Generate. Results have ‹ › per tile and an enlarged view with Previous / Next image |

### 5.4 Navigation and the top bar

- **`TopBar/page_policy.py`:** add each new page to `PAGE_LEAVE_POLICY`, or `tests/unit/test_top_bar_pages.py` fails.
  - `CommunityStylesPage`, `ManageCommunityStyles` and `ProfilePage` have nothing to lose ("browsing only").
  - `StyleBulkTesterPage` holds an unsaved prompt and may have pictures drawing, so decide whether it is `GUARDED`. Pictures keep drawing on the server either way.
- **Main menu:** add *Community styles* below *Comic Maker*.
- **Profile menu (`TopBar._fill_profile_menu`):** add *Your public profile*, but not for guests, who have no author name. In the demo the account icon goes straight to your profile; on the site it already opens this menu, so don't replace that.

### 5.5 Author links

Today, `WorldTemplate.author_link_click` raises `x-author-search`, and `Worlds._on_author_search` filters the list to that author. Change it to open `ProfilePage(author_name)`. Make every author name in the new UI open it too.

`services.discovery_route` reports an `"author"` route. Profile visits need their own route name if analytics should tell them apart.

### 5.6 Created / Updated / Report

Use the line the world browser shows under a world's description: "Created: 7 Jan 2025 · Updated: 12 Feb 2026 ⚑ Report". *Updated* only appears when it falls on a later day. Put it on every community style card, in View style, and on profile world rows.

---

## 6. Images, AI and credits

| Need | Use |
|---|---|
| A style's 5 preview pictures | EXISTING previews (`ImageStyle.preview_images`, `card_pictures`, subjects from `preview_subject_catalogue`). A listing and a library entry show the previews of the version they hold (`preview_hash`) |
| Card picture by sample scene | EXISTING `card_pictures(style_uuids, subject_key)` |
| Editor "Generate previews" | EXISTING `start_draft_preview`, which already charges |
| Bulk Tester pictures | EXTEND `start_test_image`. One per slot × picture, in parallel, with each style's wrapper applied exactly as in a story: Character or Scenery start/end, by the Character? switch |
| Cost | EXISTING `credits_per_image(model)` (4, Gryphon 8). Pictures are already charged one by one (each preview and test image is its own credit entry, purpose "image style preview"). The tester should keep that, adding a purpose such as "style bulk test" |
| Top-bar balance | EXISTING `TopBar.status_sync` |

The demo draws nothing. Previews reuse the site's 23 official thumbnails or a placeholder, and the tester shows the requester's sample pictures for its 5 starting slots.

---

## 7. Notifications

When an author runs **Update published style**, tell every player whose `style_library` holds that listing (and isn't superseded), through the existing Notifications system (`Notifications.notification_handlers`, a `WorldActionContent`-like card). For example: "Vesper updated Grimdark Cinema to v1.13". It should open the style's View, which offers *Update Style*.

---

## 8. Reports and moderation

- The Report button on styles should reuse `report_world_dialog.py` and `services.report_flows`, through a new `submit_style_report`. The reasons may need adjusting for styles: plagiarism of another style, inappropriate preview pictures, content.
- Moderators need to hide a listing (`community_styles.is_hidden`). `WithModeration` and `ModerationToolsPanel` are the models to follow.
- Publishing should pass the same account and moderation gates as worlds (`CommunityWorld.validate_for_publishing`; see [4.4](#44-how-world-publishing-works-today)). Moderator flags set on a listing must survive the author's updates, as `apply_pins` does for worlds.
- Style names, tags and prompts are player text. Show them only through components that escape HTML, as `report_world_dialog.py` does.

---

## 9. Stats and the generation log

The Stats popup shows:

- likes;
- adds;
- worlds using the style;
- images generated;
- credits spent;
- unique players;
- average generations per turn;
- pictures per day for 30 days.

The profile shows "images generated with their styles".

All of these need the **image-generation log to record which style drew each picture**: the listing or library entry, or a definition hash, plus the user, the credits and the game turn. The credit history the browser receives (`getRecentCreditTransactions`) has `type`, `purpose`, `num_images` and `total_cost` but no style. If the server-side log doesn't record the style either, that's the first thing to add. A nightly task can then cache totals on `community_styles` (`image_count` and so on).

`world_use_count` needs a way to see which worlds use a listing as their default style (**ASSUMPTION**: the world's style is stored as a definition snapshot, so match by `preview_hash`, or record the listing when a world author applies one).

---

## 10. Styling

[css/features.css](css/features.css) holds only the new UI's styling. Its rules become Anvil roles in the theme, next to the existing `anvil-role-style-*` picker roles (`style-card`, `style-group`, `style-model-chips`…).

[css/site.css](css/site.css) is a copy of the site's look for the demo and is not needed.

The gold **NEW** badges are for reviewers only; leave them out.

---

## 11. Tests

- **Rules:** add [anvil/tests/test_style_rules.py](anvil/tests/test_style_rules.py) to the unit tests. It runs on plain Python.
- **Server:** cover each new call's permission checks:
  - can't rate your own style, or one that isn't in your library;
  - can't publish someone else's style;
  - showcase only holds your own items.
- **Pages:** `test_top_bar_pages.py` covers the new pages once they're in `page_policy.py`.
- **Behaviour reference:** the demo. A click-through script was used to confirm that this restructure changed nothing visible: 127 screens and dialogs, identical before and after.

---

## 12. Suggested order

Each step is usable on its own.

1. **Versions and tags** on your own styles (columns, editor fields, backfill).
2. **Publishing and Community Styles**: the listings table, publish / update / unpublish, the browse page, likes, Manage.
3. **Imported styles**: the library table, add / remove, the picker group, the update arrow, notifications.
4. **Top community styles** in the picker, and the trending task.
5. **Ratings.**
6. **Profiles and author links.**
7. **Style Bulk Tester.**
8. **Stats**, once the generation log records the style.

---

### 6.x Notes from the live site

- The in-game "View/modify image instructions" → Edit details → Save calls `updateCharacterAndImageInfoAndRegenerateImages(subject, {isACharacter, imagePromptInfo:{illustrationAppearance, illustrationClothing, illustrationExpression, illustrationSetting}, …}, turnNumber)`. The Bulk Tester's per-slot prompts have the same shape, so its picture requests can reuse this structure.
- Turn pictures are 4 credits each, and the site's own Illustration options say "Images are much cheaper than text".
- The site has two more style systems besides image styles: **comic styles** in Comic Maker (a reference picture plus an "ART STYLE:" sentence; players can save their own with `comic_save_style`) and **video director styles** (Drama, Action, Heroic, Epic, Musical, Horror, Noir, Comedy, Custom). Community Styles is designed for image styles, but its listing, library, tags and ratings model could later carry these too.

## 13. Open product decisions

The demo had to pick something for each of these:

| Question | The demo's answer |
|---|---|
| Do a player's ratings stay after they remove the style from their library? | Yes, they stay counted |
| When an author unpublishes, what happens to players' copies? | They keep them, unlinked; no more updates |
| Does changing tags change the version? | No |
| Can a published style be renamed? | Yes; the new name shows after Update published style |
| Trending formula | Placeholder; use the worlds' formula |
| Report reasons for styles | Placeholder list |
| Is the Bulk Tester page GUARDED? | Not decided |
| Should the picker's model chips filter **Your styles** and **Imported styles** too? | Yes, one row filters every group. The live picker deliberately doesn't filter your own styles (IS-18: a library that empties itself reads as data loss), so this needs deciding |
| Model chips | Every model is a chip. The live picker shows Manticore and Wyvern as chips, with the rest under "Niche models ▾"; follow the live picker |
| Community Styles page sizes | 20 / 40 / 60 / 80 / 100. The world browser offers 10 / 20 / 50 |
| Should style authors earn bonus credits when players use their published style, as world creators do? | **No.** Picture generation runs at or near cost, so there's no margin to share; a good style takes hours where a good world takes weeks; and worlds are what bring players in, while styles refine the experience. Authors are rewarded with visibility instead: likes, adds, ratings, worlds using the style, and their profile. (For reference, worlds pay 3% of a referred new player's spending, 5% via a world's link, and 5% on the creator's own worlds.) |
| Default Bulk Tester prompts | A placeholder. The official wiki's four standard style-test prompts (man in a coffee shop, woman in armour, living room, landscape) would be a natural default. They are only the starting prompts and stay fully editable |

---

## 14. Leave these out (demo only)

- Everything in `js/data.js` (invented data, 1,240 filler styles, generated worlds, preset showcases).
- `js/images.js` (picture guessing) and `css/site.css` (a copy of the site's look).
- The hash router, *Reset demo* and the fresh-start-on-load code in `js/app.js`; the `?v=` cache stamps in `index.html`.
- The home-page mock (`js/home.js`); the site's own World Browser is the real one.
- "Not part of this demo" toasts and the gold **NEW** badges.

---

## Appendix A: field map

| Demo field | Site |
|---|---|
| `id` | `uuid` |
| `name` | `display_name` |
| `model` | `image_model` (link; the demo uses the model's `name`). Real names: `manticore`, `wyvern`, `gryphon`, `flux.1` (demo: `flux1`), and four SD1.5 models `anime`, `default`, `extrarealistic`, `dreamshaper` (demo: one `sd15`) |
| `charStart` / `charEnd` | `definition.imageStyleCharacterPre` / `imageStyleCharacterPost` |
| `sceneStart` / `sceneEnd` | `definition.imageStyleNonCharacterPre` / `imageStyleNonCharacterPost` |
| `separate` | No column: off means the scenery prompts equal the character ones |
| `upscale` | `definition.imageStylePromptRewriting` (stored only when True) |
| `filters` | `definition.imageStyleFilters`. The demo's `rgb` and `face` are the site's `rgbBalance` and `faceUpscale`. Its 0–200 % sliders are the site's 0.0–2.0 values (`RANGES`). Tint's `intensity` is `strength` |
| `version`, `tags`, `basedOn`, `publishedId`, `publishedVersion` | NEW: `version`, `tags`, `based_on`, `published_listing` (its `.version`) |
| Listing: `likes`, `adds`, `worldUses`, `trending`, `publishedAt`, `updatedAt`, `ratings`, `author` | NEW `community_styles`: `like_count`, `add_count`, `world_use_count`, `trending_score`, `created_at`, `last_updated_at`, `rating_*`, `author_name` |
| Library entry: `sourceId`, `version`, `superseded` | NEW `style_library`: `listing`, `version_added`, `superseded` |
| `thumb`, `num`, `filler` | Demo only |

## Appendix B: every `#integrate` note

These are generated from the code, so they are complete as of this version. Regenerate with `grep -rn "#integrate" js`.

- [js/server.js:66](js/server.js:66): EXISTING anvil.server.call — same shape: a name, then arguments.
- [js/server.js:103](js/server.js:103): EXTEND ImageStyle._get_visible(uuid) (+ editor_detail) so it also finds community_styles listings and the caller's style_library entries. Today it only knows image_style rows.
- [js/server.js:109](js/server.js:109): NEW CommunityStyle.get(uuid): one community_styles row.
- [js/server.js:113](js/server.js:113): EXISTING image_style.type ('user' / 'standard') covers own and standard; 'imported' = a style_library row, 'community' = a community_styles row. The picker payload can label each card.
- [js/server.js:118](js/server.js:118): NEW: style_library.listing, or image_style.published_listing.
- [js/server.js:120](js/server.js:120): NEW: style_library rows of the caller for one listing.
- [js/server.js:122](js/server.js:122): NEW: "is it in my styles?" — a style_library row exists, or the caller is the listing's author.
- [js/server.js:126](js/server.js:126): NEW: compare community_styles.version with style_library.version_added. Best sent as a flag in picker_payload.
- [js/server.js:135](js/server.js:135): EXTEND ImageStyle.picker_payload(): it already returns `mine`, the standard styles of every model and the applied style. Add `library` (style_library rows) and `top` (the TOP_N community styles by trending_score, per model, cached — every model's, so the model chips can filter in the browser with no call, as they do now).
- [js/server.js:156](js/server.js:156): EXISTING the picker's apply path (ImageStyle.make_snapshot / write_into_adventure on the current game). Unchanged by this feature, except that an imported style applies its snapshot.
- [js/server.js:165](js/server.js:165): NEW CommunityStyle search, built like CommunityWorld's view: searchable_columns (display_name, author_name, the four prompts), sort_criteria (below), q.all_of on tags, model as a link filter, and paged on the server (CommunityPageSearch). "Liked" reads the caller's likes, as get_favourites() does for worlds.
- [js/server.js:173](js/server.js:173): NEW: store this per criterion (rating_<k>_score) whenever a vote changes, and sort on the stored column.
- [js/server.js:212](js/server.js:212): NEW toggle_style_like(listing_uuid): a style_likes row (user, listing) or a list on user_data like world `favorites`; keep community_styles.like_count in step. Returns the new state.
- [js/server.js:223](js/server.js:223): NEW add_style_to_library(listing_uuid): a style_library row holding the listing's definition as it is now; add_count += 1. EXISTING ImageStyle.add_shared_style(code) does the same for a style shared by link — reuse its copying code.
- [js/server.js:236](js/server.js:236): NEW remove_style_from_library(entry_uuid); add_count -= 1 when the caller has no copies left.
- [js/server.js:247](js/server.js:247): NEW update_library_entry(entry_uuid, mode): 'replace' rewrites the snapshot; 'separate' marks the old row superseded and adds a new row after it.
- [js/server.js:263](js/server.js:263): NEW rate_style(listing_uuid, criterion, stars): upsert the caller's style_ratings row (stars 0 = delete it), update the cached sum / count / score columns. Refuse unless the caller has the style in their library and isn't its author (same rule as can_rate below).
- [js/server.js:275](js/server.js:275): NEW (shared rule): in the caller's library and not their own.
- [js/server.js:290](js/server.js:290): EXTEND ImageStyle.duplicate_style(): accept community listings and library entries as the source, and write the NEW based_on columns (based_on_listing, based_on_name, based_on_author).
- [js/server.js:312](js/server.js:312): EXTEND ImageStyle.save_style(): also store the NEW version and tags. The version rule (+0.01 unless typed; new = 1.00) is shared logic: anvil/client_code/style_rules.py next_version().
- [js/server.js:323](js/server.js:323): EXISTING ImageStyle.save_style() creating a new row (v1.00).
- [js/server.js:331](js/server.js:331): EXISTING ImageStyle.delete_style(); NEW: also unpublish its listing (players who added it keep their snapshot).
- [js/server.js:340](js/server.js:340): EXISTING ImageStyle.start_draft_preview() / draft_progress(): it already draws the previews and charges for them. AI: the image models. DEMO ONLY: nothing is drawn; credits just go down.
- [js/server.js:349](js/server.js:349): EXISTING ImageStyle.start_share() + services.style_share_dialogs .share_style() — style sharing by link already exists on the site.
- [js/server.js:365](js/server.js:365): NEW publish_style(style_uuid): check the rules server-side (style_rules.publish_requirements: name, version, a tag, previews drawn), run the same checks worlds get before publishing (CommunityWorld.validate_for_publishing: moderation / account gates), then add a community_styles row copied from the style.
- [js/server.js:382](js/server.js:382): NEW update_published_style(style_uuid): copy the definition, version and tags across; last_updated_at = now. NOTIFY the players who have it in their library (the site's Notifications system).
- [js/server.js:394](js/server.js:394): NEW unpublish_style(listing_uuid): delete (or hide) the community_styles row; clear published_listing on the author's style.
- [js/server.js:401](js/server.js:401): NEW set_style_tags(listing_uuid, tags): owner only; at least one tag. Doesn't change the version (agreed).
- [js/server.js:409](js/server.js:409): NEW: the caller's community_styles rows, newest change first.
- [js/server.js:413](js/server.js:413): NEW: the image_style row a listing was published from.
- [js/server.js:420](js/server.js:420): NEW style_stats(listing_uuid). The numbers come from the image-generation log grouped by style: pictures drawn, credits spent, distinct players, pictures per story turn, per day. The log has to record which style (listing / library entry) drew each picture — check it does. WorldStats does the same job for worlds.
- [js/server.js:458](js/server.js:458): NEW get_author_profile(author_name): their community_worlds and community_styles (by author / user), total turns_played across their worlds (CommunityWorld._calculate_total_turns_played does this per world), images drawn with their styles (generation log), the two showcase lists from user_data, and the signed_up date. Public data only. Replaces today's author search (Worlds._on_author_search).
- [js/server.js:479](js/server.js:479): NEW set_profile_showcase(kind, uuids): caller's own profile only; at most SHOWCASE_MAX; every uuid must be the caller's own published world / style. Writes user_data.world_showcase or style_showcase.
- [js/server.js:492](js/server.js:492): EXISTING CommunityWorld view sorted by MOST_PLAYED (turns_played desc).
- [js/server.js:497](js/server.js:497): EXISTING CommunityWorld.is_favourite setter (_update_is_favourite → user_data.favorites).
- [js/server.js:507](js/server.js:507): NEW submit_style_report(listing_uuid, reason, description), built from EXISTING submit_world_report + services.report_flows (daily caps, one report per reason, can't report your own, the moderators' queue). The dialog should reuse report_world_dialog.py. Worlds' reports go to the same call. DEMO ONLY: nothing is sent.
- [js/server.js:519](js/server.js:519): EXISTING top bar credit balance (callableGetTopBarStatus).
- [js/server.js:524](js/server.js:524): EXTEND ImageStyle.start_test_image() / test_image_progress(): the site already draws a test picture for one style. The tester sends one request per slot × picture, in parallel, with each style's wrapper applied exactly as in a story (Character or Scenery start/end by the "Character?" switch). Charge credits_per_image per picture on the server; never trust the browser's total. DEMO ONLY: nothing is drawn; credits just go down.
- [js/data.js:17](js/data.js:17): NEW TABLE community_styles (published listings)
- [js/data.js:18](js/data.js:18): EXISTING TABLE image_style, type='user', user=me
- [js/data.js:19](js/data.js:19): NEW TABLE style_library (what you've added)
- [js/data.js:20](js/data.js:20): EXISTING TABLE image_style, type='standard'
- [js/data.js:21](js/data.js:21): EXISTING TABLE community_worlds
- [js/data.js:22](js/data.js:22): NEW COLUMNS on user_data (showcases)
- [js/data.js:23](js/data.js:23): EXISTING credits + the game's current style
- [js/data.js:57](js/data.js:57): EXISTING image_model table (services.model.image_model): ImageModel.offered_rows() for the list, credits_per_image(name) for the cost. `id` is the table's `name` ('gryphon', 'wyvern', …); the Flux.1 / SD1.5 ids here are guesses. Don't copy this list: read it.
- [js/data.js:77](js/data.js:77): EXISTING preview_subject_catalogue() (server module style_preview_generation): the site's own preview subjects. Use its keys and names; these five are the requester's.
- [js/data.js:93](js/data.js:93): NEW style tag list. Either rows in the existing `tags` table with a new kind='style' column (worlds' tags live there, with usage_count kept by CommunityWorld.set_tags), or a constant list in a shared client module like services.tag_vocabulary. Stored on a listing as `tags` (simple list of names).
- [js/data.js:114](js/data.js:114): EXISTING anvil.users.get_user() for the id, and the player's author name (user_data.author_name, the name worlds are published under) for `name`. Profiles and "by X" lines use the author name.
- [js/data.js:120](js/data.js:120): EXISTING the top bar's credit balance (callableGetTopBarStatus) and the game's image style link (ImageStyle.write_into_adventure).
- [js/data.js:148](js/data.js:148): NEW TABLE community_styles: one row per published style. See INTEGRATION.md for every column. Each row points at its author's own image_style row (style), so the author keeps editing their copy and "Update published style" copies it across.
- [js/data.js:221](js/data.js:221): DEMO ONLY: delete. The real table supplies the volume.
- [js/data.js:271](js/data.js:271): EXISTING image_style rows with type='user' and user=me — the same "Your styles" the picker already lists (picker_payload's `mine`). NEW fields: version, tags, basedOn, publishedId, publishedVersion (see INTEGRATION.md).
- [js/data.js:334](js/data.js:334): NEW TABLE style_ratings (user, listing, criterion, stars) + NEW cached columns on community_styles (rating_<criterion>_sum and _count) so sorting never has to add up every vote.
- [js/data.js:361](js/data.js:361): NEW TABLE style_library (user, listing, version_added, definition snapshot, superseded). A snapshot, not a live link: the author changing their style must not change a player's pictures until the player chooses Update.
- [js/data.js:378](js/data.js:378): EXISTING image_style rows with type='standard' (seeded by image_style_service; picker_payload already returns them in seed order). Nothing new here.
- [js/data.js:403](js/data.js:403): EXISTING the game's applied style (picker_payload's `applied`). The ids here are demo ids, not image_style uuids.
- [js/data.js:413](js/data.js:413): EXISTING TABLE community_worlds (services.model.worlds.community .CommunityWorld): author_name, title, version, tag_display, description, turns_played, created_at, last_updated_at, preview_image_url. DEMO ONLY: the generator below — delete it.
- [js/data.js:480](js/data.js:480): NEW COLUMNS on user_data: world_showcase and style_showcase (simple lists of up to SHOWCASE_MAX uuids, in display order). joinedAt = the user's signed_up date. DEMO ONLY: the preset picks.
- [js/app.js:9](js/app.js:9): EXISTING TopBar.navigation.open_page for every page below, and add each NEW page to TopBar/page_policy.py (PAGE_LEAVE_POLICY) or tests/unit/test_top_bar_pages.py fails.
- [js/app.js:118](js/app.js:118): EXISTING WorldBrowser/Worlds/report_world_dialog.py: reuse it for styles (its reasons, limits and wording from services.report_flows), sending NEW submit_style_report.
- [js/app.js:140](js/app.js:140): EXISTING TopBar credit display (TopBar.status_sync). The server charges; the page only shows the balance it sends back.
- [js/app.js:157](js/app.js:157): EXISTING anvil alert() / Components.house_dialog (ask, tell); the site already stacks dialogs this way.
- [js/app.js:274](js/app.js:274): EXTEND TopBar menu: one new item opening CommunityStylesPage.
- [js/app.js:294](js/app.js:294): EXTEND TopBar._fill_profile_menu: the site's avatar already opens a profile menu; add a "Your public profile" item to it (not for guests, who have no author name).
- [js/style-picker.js:28](js/style-picker.js:28): EXTEND MainForm.ChangeImageModelForm (the live picker; opened from MainForm.showSelectImageModelMenu and EditAdventureForm.button_change_image_model_click). Its data comes from ONE call, ImageStyle.picker_payload — extended with `library` and `top` (see server.js). Card markup maps onto its anvil-role-style-* roles (style-card, style-group, style-model-chips …) in the site's theme CSS.
- [js/style-picker.js:48](js/style-picker.js:48): EXISTING apply path (see server.js apply_style).
- [js/style-picker.js:58](js/style-picker.js:58): EXTEND ImageStyle.picker_payload — fetched again on each redraw.
- [js/style-picker.js:166](js/style-picker.js:166): EXISTING services.style_share_dialogs.share_style.
- [js/style-picker.js:177](js/style-picker.js:177): EXISTING ImageStyle.delete_style (+ unpublish, see server.js).
- [js/style-editor.js:23](js/style-editor.js:23): EXTEND MainForm.ChangeImageModelForm.
- [js/style-editor.js:334](js/style-editor.js:334): EXTEND ImageStyle.save_style (see server.js save_style).
- [js/style-editor.js:480](js/style-editor.js:480): EXISTING ImageStyle.start_draft_preview (see server.js).
- [js/style-editor.js:556](js/style-editor.js:556): NEW publish_style (see server.js).
- [js/style-editor.js:584](js/style-editor.js:584): NEW rate_style / can_rate, NEW TABLE style_ratings.
- [js/style-editor.js:758](js/style-editor.js:758): NEW update_library_entry (see server.js).
- [js/community.js:38](js/community.js:38): NEW full-page forms CommunityStylesPage and ManageCommunityStyles, built from the EXISTING WorldBrowser.Worlds (search box, sort dropdown + help line, TagFilterPanel, pager) and WorldBrowser.ManageCommunityWorlds (+ WorldStats for the Stats popup). NEW scheduled task: recompute community_styles.trending_score (likes + adds over the last 7 days, decayed by age), as trending_score is kept for worlds.
- [js/community.js:114](js/community.js:114): NEW CommunityStyle search (see server.js search_community_styles).
- [js/community.js:256](js/community.js:256): NEW my_published_styles / own_style_for_listing (server.js).
- [js/community.js:282](js/community.js:282): EXISTING style share link (ImageStyle.start_share).
- [js/community.js:288](js/community.js:288): NEW unpublish_style
- [js/community.js:334](js/community.js:334): NEW set_style_tags
- [js/community.js:343](js/community.js:343): NEW style_stats (server.js); chart like WorldStats.BasicPlot.
- [js/profile.js:33](js/profile.js:33): NEW full-page form ProfilePage, fed by ONE call: NEW get_author_profile (server.js). EXTEND WorldBrowser.Worlds.WorldTemplate .author_link_click: today it raises x-author-search (the list filters to that author); it opens ProfilePage instead. World rows reuse the EXISTING WorldTemplate look. Showcase edits: NEW set_profile_showcase.
- [js/profile.js:91](js/profile.js:91): EXISTING WorldTemplate buttons: favourite (heart), Play, Make copy (CommunityWorld.copy), Share (sharing_flows).
- [js/profile.js:111](js/profile.js:111): NEW get_author_profile
- [js/profile.js:126](js/profile.js:126): NEW set_profile_showcase (own profile only).
- [js/tester.js:34](js/tester.js:34): NEW full-page form StyleBulkTesterPage (GUARDED in TopBar/page_policy.py only if a run in progress should be confirmed; pictures keep drawing on the server either way). Drawing: EXTEND ImageStyle.start_test_image / test_image_progress (see server.js start_test_images). AI: the image models. The prompt fields are the site's own image-prompt parts (Appearance, Clothing, Expression / Position, Setting; or Appearance, Scenery).
- [js/tester.js:301](js/tester.js:301): EXTEND ImageStyle.start_test_image (see server.js). The server works out and charges the cost; the page only shows it.
- [js/home.js:15](js/home.js:15): EXISTING WorldBrowser page. Nothing to build here except the author links (see profile.js) and the menu item (app.js).
- [js/home.js:61](js/home.js:61): EXISTING CommunityWorld view
- [js/images.js:16](js/images.js:16): EXISTING ImageStyle.preview_images / card_pictures (a style's preview pictures, by preview subject) and the test-image results of start_test_image. DEMO ONLY: this whole file except the <img> fallback idea. A listing / library entry shows its source style's previews.
