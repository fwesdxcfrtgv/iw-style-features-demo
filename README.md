# Infinite Worlds: Community Styles & Style Bulk Tester (demo)

A clickable mock-up of two proposed features for infiniteworlds.app:

1. **Community Styles**: publish your image styles, browse everyone's, and like them or add them to your library, with versioning and update notices.
2. **Style Bulk Tester**: draw one prompt with up to 20 styles at once, to compare them.

This is **not** the real feature. It runs entirely in the browser using invented data, and nothing is saved. Reloading the page resets everything.

- **[FEATURES.md](FEATURES.md):** the full list of what the demo adds that the site doesn't have. Start here if you're trying the demo.
- **Anvil version:** https://active-likable-nobody.anvil.app is the same demo rebuilt in Anvil, the framework the site uses. The pages are Python running in the browser, and the server functions are real Python on Anvil's servers. This static version stays up as a backup, and it answers clicks instantly.

## Opening it

- **Locally:** double-click `index.html`. You need an internet connection for the fonts, the icons and the site's background texture.
- **Hosted:** upload the whole folder to any static host, such as GitHub Pages or Netlify. It needs no build step and no server code.

## Where everything is

| Where | What's new |
|---|---|
| **Menu** → *Community styles* | New menu item |
| `#/styles`: **Community Styles** | Browse, search, sort, filter by model or tags, switch the sample scene, like, add to library, open read-only details. Page navigation at the top and bottom (copied from the world browser) with 20 / 40 / 60 / 80 / 100 per page. Each style shows *Created / Updated / Report*, as worlds do. Extra sorts: *Consistency Rating*, *Quality Rating*, *Aesthetic Rating* |
| A style's **full view** | NEW **Ratings**: 1-5 stars for Consistency, Quality and Aesthetic. Everyone sees the averages; you can rate only styles in your library that someone else made |
| `#/user/<name>`: **Player profile** | Opened by clicking any username anywhere (replaces the live site's "filter the world list by this author"). Public stats (worlds, styles, total turns played, images generated with their styles), a Worlds / Styles switch, a World or Style Showcase of up to 4 pinned items (editable and drag-to-reorder on your own profile, which the account icon opens), and everything they've published |
| Any **username** or **"based on" style name** | A link: names open the profile, style names open that style |
| `#/my-styles`: **Your Community Styles** | Your published styles: Update, Edit Tags, Share, Delete, Stats |
| **Image Style** dialog (*View or edit your styles*) | New *Community styles* and *Style Bulk Tester* buttons, a new **Imported styles** group, version numbers, a ↑ arrow when an author has updated a style, a **Top community styles** group (the top 10), and one image-model filter at the top (with *All models*) that applies to every group |
| **Edit style** dialog | Version field, Tags, "Edited style based on…" attribution under the author, a Publishing section, the update-or-copy question when you save a published style. The site's five existing filters are reproduced, with drag-to-reorder |
| `#/tester`: **Style Bulk Tester** | The whole page is new, including 1–5 images per style with ‹ › arrows on each tile and Previous / Next image in the enlarged view |

New UI carries a gold **NEW** badge so reviewers can spot it. The badge is for the demo only.

## What's real and what's faked

| Real (taken from the site) | Faked for the demo |
|---|---|
| The five post-generation filters and their wording | About 1,240 generated "filler" styles, so the page navigation has something to page through (`FILLER_COUNT` in `js/data.js`), and generated worlds for every author so profiles have worlds to list |
| Layout and behaviour of the Image Style picker, preview and editor | All styles, authors, likes, adds, world counts and stats (`js/data.js`) |
| Colours, fonts and card styling (from the site's theme CSS) | Generating pictures. Previews and Tester results reuse existing images or show a placeholder card |
| 23 official style thumbnails, the logo and example-world pictures | Credits. The counter goes down, but nothing is charged |
| Model names, prompt field names, per-model credit costs | Share links (they only work inside the demo) |

Anything on the site that isn't part of this feature (Play, Load game, Settings…) shows a *"not part of this demo"* note when clicked.

## Adding real images

- Style sample pictures go in `assets/style-images/`. See the README there for the naming format.
- Style details go in `data-template/styles_template.csv`, one row per style. The row number matches the image file's number.
- The Bulk Tester pictures go in `assets/tester-images/` as `01.png`–`05.png`. Extra pictures per style are `01-2.png` … `01-5.png`.

## For the site's developers

**Start with [INTEGRATION.md](INTEGRATION.md)**: the step-by-step list of everything needed to build this into the real site.

The demo is built the way the site is. Infinite Worlds is an Anvil app where pages never touch data directly: every read and write is a server call. Here, the pages likewise never touch the data (`js/data.js`). They call `IW.server.call('<name>', …)`, the demo's copy of `anvil.server.call`. So each function in `js/server.js` is one server method the site needs, under the name of the site's existing method where there is one (`picker_payload`, `save_style`, `duplicate_style`, `delete_style`, `start_share`, `start_draft_preview`…).

This version stays plain HTML/JavaScript, because GitHub Pages can only host static files and Anvil apps need Anvil's servers. The site's language appears in `anvil/`: a shared rules module, a server module and tests, all in Python. The **Anvil version** (link above) goes further: its server functions, under the same names as `js/server.js`, run for real on Anvil.

Two comment tags:

- `#integrate` marks every place the demo stands in for something the site must supply: a data table, a server method, image generation, credits, an existing form. It says **EXISTING** (reuse it), **EXTEND** (add to it), **NEW** (write it) or **DEMO ONLY** (leave it out).
- `#help` explains design decisions and what is faked.

To list them:

```
grep -rn "#integrate" js index.html
grep -rn "#help" js css
```

| File | Purpose | Needed on the real site? |
|---|---|---|
| `js/server.js` | **The demo's server.** Every data read and write, with the field map to the site's `image_style` columns | Each function becomes a server method (see INTEGRATION.md) |
| `js/data.js` | Fake data tables, and the record fields the feature adds (marked **NEW**) | The **NEW** fields describe the data-model change |
| `anvil/client_code/style_rules.py` | Shared rules in Python: versions, the publish checklist, attribution, ratings, showcases | Yes: drop-in, tested |
| `anvil/server_code/community_styles.py` | The new server calls in Python, against proposed tables | Starting point (it has not been run against the real app) |
| `anvil/tests/test_style_rules.py` | Tests for the rules (`python -m unittest discover -s anvil/tests`) | Yes |
| `js/style-editor.js` | Library actions (add, customize, publish, update), the Edit and View dialogs, the update flow | Logic to re-implement |
| `js/style-picker.js` | The Image Style dialog with the additions | The additions slot into the existing picker |
| `js/community.js` | Community Styles, Manage, Edit Tags, Stats | New pages |
| `js/tester.js` | Style Bulk Tester | New page |
| `js/profile.js` | Player profile page, world rows, showcases | New page |
| `js/share.js` | The Share dialog (private copy link or latest-version link) and the page a link opens, including "This style is no longer published" | Extends the existing share dialog and `/shared/<code>` route |
| `js/app.js`, `js/home.js`, `js/images.js`, `css/site.css` | Demo plumbing and a copy of the site's look | No: the site already has these |
| `css/features.css` | Styling for the new UI only | Yes, as theme roles |
