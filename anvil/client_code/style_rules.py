"""Rules for community styles that both sides need (proposed module).

#help Lives in client code, like ``services.report_flows`` does, because the
browser shows these rules (the publish checklist, the version the editor
will save, who sees the star buttons) and the server enforces the same ones
whatever the browser sent. Plain Python with no annotations or f-strings
that Skulpt can't run, and no Anvil imports, so it also runs under ordinary
Python for the tests in ``anvil/tests``.

Suggested home: ``client_code/services/style_rules.py``.

Each rule matches the demo's JavaScript (named in the comment) so the demo
and the site behave alike.
"""

#: Pinned items per profile showcase, for worlds and for styles each.
SHOWCASE_MAX = 4

#: Top community styles listed in the picker, per image model.
PICKER_TOP_N = 10

#: Star-rating criteria, in display order (js/data.js RATING_CRITERIA).
RATING_CRITERIA = (
    ("consistency", "Consistency",
     "Does it give the same look turn after turn, across characters and scenes?"),
    ("quality", "Quality",
     "Clean, detailed pictures without glitches, extra fingers or muddy faces."),
    ("aesthetic", "Aesthetic",
     "How good it looks: would you want your story drawn this way?"),
)
RATING_KEYS = tuple(c[0] for c in RATING_CRITERIA)
MIN_STARS, MAX_STARS = 1, 5

#: The weighted average's prior: a style is treated as if it already had
#: PRIOR_VOTES votes at PRIOR_MEAN stars, so one 5-star vote can't outrank
#: 300 votes at 4.8 (js/server.js ratingScore).
PRIOR_VOTES = 10
PRIOR_MEAN = 3.5

#: The tags a published style can carry (js/data.js IW.TAGS), with icons.
STYLE_TAGS = (
    ("Lifelike", "🧍"), ("Photograph", "📷"), ("Candid", "🤳"), ("Cinematic", "🎬"),
    ("Anime", "🌸"), ("Manga", "📖"), ("Animation", "🎞️"), ("Western Animation", "🤠"),
    ("Comic Book", "💥"), ("3D Render", "🧊"), ("Claymation", "🏺"), ("Pixel Art", "👾"),
    ("Painted", "🎨"), ("Oil Painting", "🖼️"), ("Watercolor", "💧"), ("Hand Drawn", "✏️"),
    ("Ink/Sketch", "✒️"), ("Digital", "💻"), ("Fantasy Art", "🐉"), ("Sci-Fi Concept Art", "🚀"),
    ("Stylistic", "✨"), ("Noir", "🕵️"), ("Retro/Vintage", "📻"), ("Chibi", "🍡"),
    ("Existing IP", "©️"), ("Other", "🔹"),
)
STYLE_TAG_NAMES = tuple(t[0] for t in STYLE_TAGS)

#: Official styles have no profile to link to.
OFFICIAL_AUTHOR = "Infinite Worlds"


# --------------------------------------------------------------- versions

def round_version(value):
    """A version to two places, as stored and shown (v1.04)."""
    return round(float(value) * 100) / 100.0


def format_version(value):
    """'v1.04', or '' for a style with no version (standard styles)."""
    if value is None:
        return ""
    return "v%.2f" % float(value)


def next_version(current, is_new, typed=None):
    """The version a save writes (agreed rule; js/style-editor.js nextVersion).

    A version the player typed wins. A brand-new style saves as 1.00.
    Otherwise each save that changes something adds 0.01. Only call this
    when the save changes something: a save with no changes keeps the version.
    """
    if typed is not None:
        return round_version(typed)
    if is_new:
        return 1.0
    return round_version(float(current) + 0.01)


def is_newer(listing_version, held_version):
    """True when the author's listing is newer than a player's copy: the
    green update arrow (js/server.js update_available)."""
    return float(listing_version) > float(held_version) + 0.0001


# --------------------------------------------------------------- publishing

#: As world tags: up to 8; the first is the primary tag, the second the secondary.
MAX_TAGS = 8

def publish_requirements(name, version, tags, previews_ready):
    """The Publish checklist, as (met, label) pairs, in display order.

    The editor shows it; publish_style refuses unless every one is met.
    """
    return [
        (bool((name or "").strip()), "A style name"),
        (version is not None and float(version) >= 0, "A version number"),
        (0 < len(tags or []) <= MAX_TAGS, "One to %d tags" % MAX_TAGS),
        # previews_ready must also mean "not OUT OF DATE": drawn from the
        # style as it is now (the live editor compares preview_hash with hash).
        (bool(previews_ready), "All 5 preview pictures generated and up to date"),
    ]


def can_publish(name, version, tags, previews_ready):
    return all(met for met, _ in publish_requirements(name, version, tags, previews_ready))


def clean_tags(tags):
    """Known tags only, no repeats, at most MAX_TAGS, in the author's order
    (the order matters: the first two are primary and secondary)."""
    out = []
    for t in tags or []:
        if t in STYLE_TAG_NAMES and t not in out:
            out.append(t)
    return out[:MAX_TAGS]


# --------------------------------------------------------------- attribution

def based_on_for_copy(source_kind, source, source_listing, caller_name):
    """What a copy's "Edited style based on X by Y" line credits.

    Agreed rule (js/server.js duplicate_style): a copy keeps crediting the
    original author however many times it's copied. Copying your OWN style
    makes a plain new style of yours that keeps whatever credit the original
    already carried. A standard style credits Infinite Worlds.

    ``source`` and ``source_listing`` are dicts with uuid, display_name,
    author_name and based_on (None or a dict of the same three keys).
    Returns that dict for the copy, or None.
    """
    if source_kind == "own":
        return source.get("based_on")
    if source_kind == "standard":
        return {"uuid": source["uuid"], "display_name": source["display_name"],
                "author_name": OFFICIAL_AUTHOR}
    src = source_listing or source
    if src.get("author_name") == caller_name:
        return src.get("based_on")
    return {"uuid": src["uuid"], "display_name": src["display_name"],
            "author_name": src["author_name"]}


# --------------------------------------------------------------- ratings

def can_rate(in_library, is_author):
    """Only players who have the style in their library, and didn't make it."""
    return bool(in_library) and not is_author


def apply_vote(total, count, old_stars, new_stars):
    """A criterion's (sum, count, stored_stars) after a player votes.

    Clicking the star you already gave clears your rating (stored 0).
    """
    if new_stars and not MIN_STARS <= new_stars <= MAX_STARS:
        raise ValueError("stars must be 1-5")
    if old_stars:
        total -= old_stars
        count -= 1
    if new_stars == old_stars:
        new_stars = 0
    if new_stars:
        total += new_stars
        count += 1
    return total, count, new_stars


def rating_average(total, count):
    return float(total) / count if count else 0.0


def rating_score(total, count):
    """The weighted average the rating sorts use."""
    return (total + PRIOR_VOTES * PRIOR_MEAN) / float(count + PRIOR_VOTES)


# --------------------------------------------------------------- showcase

def clean_showcase(uuids, owned_uuids):
    """A showcase as stored: the caller's own items only, no repeats, at most
    SHOWCASE_MAX, order kept."""
    owned = set(owned_uuids)
    out = []
    for u in uuids or []:
        if u in owned and u not in out:
            out.append(u)
    return out[:SHOWCASE_MAX]
