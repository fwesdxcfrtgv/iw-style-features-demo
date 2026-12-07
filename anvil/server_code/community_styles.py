"""Server side of Community Styles, profiles and style ratings (proposed).

#help WHAT THIS IS
A starting point for the site's developers, written against the site's own
conventions as far as the browser-visible code shows them (ImageStyle,
CommunityWorld, report_flows). It has NOT been run against the real app:
nobody outside the team can see its server code or table schema. Every
guess about an existing name is marked ``# ASSUMPTION``. Read it as a
precise spec in Python, not as finished code.

Each callable matches one function in the demo's js/server.js (same name),
so the demo can be used as the reference for how each one should behave.

House rules followed:
  * The browser never writes rows; every write is here and checks the caller.
  * Shared rules live in client code (style_rules.py) so the browser shows
    the same rules this module enforces.
  * Reads return plain dicts, one round trip per screen, like picker_payload.

The ImageStyle-related calls could equally be ``@anvil.server.server_method``
classmethods on a new ``services.model.CommunityStyle`` portable class (the
pattern CommunityWorld and ImageStyle use). They're plain callables here only
so the file reads on its own.

Suggested home: ``server_code/community_styles.py``.
"""

from datetime import datetime, timedelta, timezone

import anvil.server
import anvil.tables as tables
import anvil.tables.query as q
import anvil.users
from anvil.tables import app_tables

# ASSUMPTION: the shared module is importable from server code this way, as
# the site's server code imports other client modules.
from InfiniteWorlds.services import style_rules as rules
from InfiniteWorlds.services.exceptions import NotFoundError
from InfiniteWorlds.services.model.image_model import credits_per_image  # noqa: F401 (tester)

PAGE_SIZE_MAX = 100
TRENDING_WINDOW_DAYS = 7


# =========================================================================
# Helpers
# =========================================================================

def _now():
    return datetime.now(timezone.utc)


def _me():
    user = anvil.users.get_user()
    if user is None:
        raise anvil.server.PermissionDenied("Please sign in.")
    return user


def _author_name(user):
    """The name the player publishes under (the one worlds show).

    ASSUMPTION: kept on user_data as author_name; the site sets it through
    saveAuthorName and CommunityWorld._ensure_author_name. Reuse whichever
    helper the world publishing path uses.
    """
    row = app_tables.user_data.get(user=user)
    return (row and row["author_name"]) or None


def _listing(listing_uuid):
    row = app_tables.community_styles.get(uuid=listing_uuid)
    if row is None or row["is_hidden"]:
        raise NotFoundError("That style isn't published any more.")
    return row


def _own_style(style_uuid, user):
    row = app_tables.image_style.get(uuid=style_uuid)
    if row is None or row["type"] != "user" or row["user"] != user:
        raise anvil.server.PermissionDenied("That isn't one of your styles.")
    return row


def _in_library(listing, user):
    if listing["user"] == user:
        return True
    return len(app_tables.style_library.search(q.fetch_only("uuid"), user=user, listing=listing)) > 0


def listing_summary(row, user=None):
    """What a style card shows. ``user`` (the caller) fills liked / in_library."""
    out = {
        "uuid": row["uuid"],
        "display_name": row["display_name"],
        "image_model": row["image_model"]["name"],
        "author_name": row["author_name"],
        "version": row["version"],
        "tags": row["tags"] or [],
        "based_on": row["based_on"],
        "created_at": row["created_at"],
        "last_updated_at": row["last_updated_at"],
        "like_count": row["like_count"] or 0,
        "add_count": row["add_count"] or 0,
        "world_use_count": row["world_use_count"] or 0,
        "ratings": {
            k: {"sum": row["rating_%s_sum" % k] or 0, "count": row["rating_%s_count" % k] or 0}
            for k in rules.RATING_KEYS
        },
        # The card picture is the source style's preview (EXISTING
        # ImageStyle.card_pictures); ASSUMPTION: by preview_hash.
        "preview_hash": row["preview_hash"],
    }
    if user is not None:
        out["liked"] = app_tables.style_likes.get(user=user, listing=row) is not None
        out["in_library"] = _in_library(row, user)
        out["is_mine"] = row["user"] == user
    return out


# =========================================================================
# Browse (CommunityStylesPage)
# =========================================================================

SORTS = {
    "trending": ("trending_score", False),
    "newest": ("created_at", False),
    "liked-most": ("like_count", False),
    "added-most": ("add_count", False),
    "updated": ("last_updated_at", False),
    "liked-mine": ("like_count", False),
    "r-consistency": ("rating_consistency_score", False),
    "r-quality": ("rating_quality_score", False),
    "r-aesthetic": ("rating_aesthetic_score", False),
}


@anvil.server.callable
def search_community_styles(view, page=1, per_page=20):
    """One page of Community Styles. ``view`` is the page's controls:
    search, sort, model ('all' or a model name), tags (all must match),
    hideEdited. Returns {"total": n, "rows": [summary, ...]}.

    For big tables, move this onto a ServerSideSearch like CommunityWorld's
    CommunityPageSearch so the browser pages lazily.
    """
    user = anvil.users.get_user()
    criteria = {"is_hidden": False}
    if view.get("model", "all") != "all":
        criteria["image_model"] = app_tables.image_model.get(name=view["model"])
    if view.get("hideEdited"):
        criteria["based_on"] = None
    clauses = []
    for tag in rules.clean_tags(view.get("tags")):
        # ASSUMPTION: a tag_search_text column (" Anime Manga ") as worlds
        # have, so a tag test is one ilike per tag.
        clauses.append(q.ilike("tag_search_text", "% " + tag + " %"))
    text = (view.get("search") or "").strip()
    if text:
        # ASSUMPTION: a search_text column holding name, author and the four
        # prompts, lower-cased, refreshed on publish / update.
        clauses.append(q.ilike("search_text", "%" + text.lower() + "%"))
    column, ascending = SORTS.get(view.get("sort"), SORTS["trending"])
    if view.get("sort") == "liked-mine":
        if user is None:
            return {"total": 0, "rows": []}
        liked = [r["listing"]["uuid"] for r in app_tables.style_likes.search(user=user)]
        if not liked:
            return {"total": 0, "rows": []}
        criteria["uuid"] = q.any_of(*liked)
    rows = app_tables.community_styles.search(
        tables.order_by(column, ascending=ascending), *clauses, **criteria
    )
    per_page = max(1, min(PAGE_SIZE_MAX, int(per_page)))
    start = (max(1, int(page)) - 1) * per_page
    chunk = [listing_summary(r, user) for r in rows[start:start + per_page]]
    return {"total": len(rows), "rows": chunk}


@anvil.server.callable
def picker_extras(model_names):
    """What the picker adds to ImageStyle.picker_payload: the caller's
    library and the top community styles for each offered model.

    Best merged into picker_payload itself, so the picker still opens with
    one call. ``top`` comes from a cache refreshed by the trending task, not
    a query per open.
    """
    user = anvil.users.get_user()
    library = []
    if user is not None:
        for row in app_tables.style_library.search(tables.order_by("added_at"), user=user):
            library.append({
                "uuid": row["uuid"],
                "listing_uuid": row["listing"]["uuid"] if row["listing"] else None,
                "display_name": row["display_name"],
                "image_model": row["image_model"]["name"],
                "author_name": row["author_name"],
                "version": row["version_added"],
                "definition": row["definition"],
                "update_available": bool(
                    row["listing"] and not row["superseded"]
                    and rules.is_newer(row["listing"]["version"], row["version_added"])
                ),
            })
    top = {}
    for name in model_names:
        model = app_tables.image_model.get(name=name)
        rows = app_tables.community_styles.search(
            tables.order_by("trending_score", ascending=False), image_model=model, is_hidden=False
        )
        top[name] = [listing_summary(r, user) for r in rows[:rules.PICKER_TOP_N]]
    return {"library": library, "top": top}


# =========================================================================
# Likes, library, ratings
# =========================================================================

@anvil.server.callable(require_user=True)
@tables.in_transaction
def toggle_style_like(listing_uuid):
    user, listing = _me(), _listing(listing_uuid)
    row = app_tables.style_likes.get(user=user, listing=listing)
    if row:
        row.delete()
        listing["like_count"] = max(0, (listing["like_count"] or 0) - 1)
        return False
    app_tables.style_likes.add_row(user=user, listing=listing, created_at=_now())
    listing["like_count"] = (listing["like_count"] or 0) + 1
    return True


def _snapshot_row(user, listing, after=None):
    """A style_library row holding the listing as it is now."""
    return app_tables.style_library.add_row(
        uuid=_uuid(),
        user=user,
        listing=listing,
        display_name=listing["display_name"],
        author_name=listing["author_name"],
        image_model=listing["image_model"],
        definition=dict(listing["definition"] or {}),
        version_added=listing["version"],
        superseded=False,
        added_at=_now(),
        preview_hash=listing["preview_hash"],
    )


def _uuid():
    # The site's own: services.model._helpers.uuid4_hex().
    import uuid
    return uuid.uuid4().hex


@anvil.server.callable(require_user=True)
@tables.in_transaction
def add_style_to_library(listing_uuid):
    """Add a community style to the caller's Imported styles, as a frozen
    copy. ImageStyle.add_shared_style (style shared by link) does the same
    job; share its copying code."""
    user, listing = _me(), _listing(listing_uuid)
    if listing["user"] == user:
        raise anvil.server.PermissionDenied("That's your own style.")
    _snapshot_row(user, listing)
    listing["add_count"] = (listing["add_count"] or 0) + 1


@anvil.server.callable(require_user=True)
@tables.in_transaction
def remove_style_from_library(entry_uuid):
    user = _me()
    row = app_tables.style_library.get(uuid=entry_uuid, user=user)
    if row is None:
        return
    listing = row["listing"]
    row.delete()
    if listing and not len(app_tables.style_library.search(q.fetch_only("uuid"), user=user, listing=listing)):
        listing["add_count"] = max(0, (listing["add_count"] or 0) - 1)
    # A player who removes the style can no longer rate it; their old votes
    # stay counted (product decision: change here if they shouldn't).


@anvil.server.callable(require_user=True)
@tables.in_transaction
def update_library_entry(entry_uuid, mode):
    """Take the author's newer version: 'replace' this copy, or add it
    'separate'ly and leave this copy where it is (agreed)."""
    user = _me()
    row = app_tables.style_library.get(uuid=entry_uuid, user=user)
    listing = row and row["listing"]
    if listing is None:
        raise anvil.server.PermissionDenied("That style is no longer published.")
    if mode == "replace":
        row.update(display_name=listing["display_name"], image_model=listing["image_model"],
                   definition=dict(listing["definition"] or {}), version_added=listing["version"],
                   preview_hash=listing["preview_hash"])
        return row["uuid"]
    row["superseded"] = True
    return _snapshot_row(user, listing)["uuid"]


@anvil.server.callable(require_user=True)
@tables.in_transaction
def rate_style(listing_uuid, criterion, stars):
    """Set (or clear, by giving the same stars again) the caller's rating."""
    if criterion not in rules.RATING_KEYS:
        raise ValueError("Unknown criterion")
    user, listing = _me(), _listing(listing_uuid)
    if not rules.can_rate(_in_library(listing, user), listing["user"] == user):
        raise anvil.server.PermissionDenied("Add the style to your styles to rate it.")
    vote = app_tables.style_ratings.get(user=user, listing=listing, criterion=criterion)
    old = vote["stars"] if vote else 0
    total, count, kept = rules.apply_vote(
        listing["rating_%s_sum" % criterion] or 0, listing["rating_%s_count" % criterion] or 0,
        old, int(stars))
    if kept and vote:
        vote.update(stars=kept, updated_at=_now())
    elif kept:
        app_tables.style_ratings.add_row(user=user, listing=listing, criterion=criterion,
                                         stars=kept, updated_at=_now())
    elif vote:
        vote.delete()
    listing.update(**{
        "rating_%s_sum" % criterion: total,
        "rating_%s_count" % criterion: count,
        "rating_%s_score" % criterion: rules.rating_score(total, count),
    })
    return kept


# =========================================================================
# Publishing (the editor's Publish section, Manage Community Styles)
# =========================================================================

def _copy_style_to_listing(style, listing):
    listing.update(
        display_name=style["display_name"],
        image_model=style["image_model"],
        definition=dict(style["definition"] or {}),
        version=style["version"],
        tags=rules.clean_tags(style["tags"]),
        based_on=style["based_on"],
        preview_hash=style["preview_hash"],   # ASSUMPTION: previews keyed by hash
        last_updated_at=_now(),
    )
    # ASSUMPTION: search_text / tag_search_text as in search_community_styles.
    d = listing["definition"] or {}
    listing["search_text"] = " ".join([
        listing["display_name"] or "", listing["author_name"] or "",
        d.get("imageStyleCharacterPre", ""), d.get("imageStyleCharacterPost", ""),
        d.get("imageStyleNonCharacterPre", ""), d.get("imageStyleNonCharacterPost", ""),
    ]).lower()
    listing["tag_search_text"] = " " + " ".join(listing["tags"]) + " "


@anvil.server.callable(require_user=True)
@tables.in_transaction
def publish_style(style_uuid):
    user = _me()
    style = _own_style(style_uuid, user)
    if style["published_listing"] is not None:
        raise anvil.server.PermissionDenied("Already published: update it instead.")
    # ASSUMPTION: replace with the real test that all five previews exist
    # (e.g. from ImageStyle.preview_images(style_uuid)).
    previews_ready = style["preview_hash"] is not None
    if not rules.can_publish(style["display_name"], style["version"], style["tags"], previews_ready):
        raise anvil.server.PermissionDenied("This style isn't ready to publish yet.")
    # Reuse the account / moderation gates worlds get before publishing
    # (CommunityWorld.validate_for_publishing) and its author-name step.
    author = _author_name(user)
    listing = app_tables.community_styles.add_row(
        uuid=_uuid(), user=user, style=style, author_name=author, created_at=_now(),
        like_count=0, add_count=0, world_use_count=0, trending_score=0, is_hidden=False,
        **{("rating_%s_%s" % (k, f)): 0 for k in rules.RATING_KEYS for f in ("sum", "count", "score")}
    )
    _copy_style_to_listing(style, listing)
    style["published_listing"] = listing
    return listing["uuid"]


@anvil.server.callable(require_user=True)
@tables.in_transaction
def update_published_style(style_uuid):
    """Copy the author's current style to their listing. Everyone holding an
    older copy then sees the update arrow."""
    user = _me()
    style = _own_style(style_uuid, user)
    listing = style["published_listing"]
    if listing is None:
        raise anvil.server.PermissionDenied("This style isn't published.")
    _copy_style_to_listing(style, listing)
    # NOTIFY: tell players who have it (style_library rows for this listing)
    # through the site's Notifications system (a WorldActionContent-like
    # notification: "<author> updated <style> to v1.05").
    return listing["version"]


@anvil.server.callable(require_user=True)
@tables.in_transaction
def unpublish_style(listing_uuid):
    """Manage → Delete. Players who added it keep their copy (its listing
    link goes empty, so it can't update any more)."""
    user, listing = _me(), _listing(listing_uuid)
    if listing["user"] != user:
        raise anvil.server.PermissionDenied("Not your style.")
    style = listing["style"]
    if style is not None:
        style["published_listing"] = None
    for entry in app_tables.style_library.search(listing=listing):
        entry["listing"] = None
    for like in app_tables.style_likes.search(listing=listing):
        like.delete()
    for vote in app_tables.style_ratings.search(listing=listing):
        vote.delete()
    listing.delete()


@anvil.server.callable(require_user=True)
def set_style_tags(listing_uuid, tags):
    user, listing = _me(), _listing(listing_uuid)
    if listing["user"] != user:
        raise anvil.server.PermissionDenied("Not your style.")
    tags = rules.clean_tags(tags)
    if not tags:
        raise ValueError("A published style needs at least one tag.")
    listing["tags"] = tags
    listing["tag_search_text"] = " " + " ".join(tags) + " "
    if listing["style"] is not None:
        listing["style"]["tags"] = tags


@anvil.server.callable(require_user=True)
def my_published_styles():
    user = _me()
    rows = app_tables.community_styles.search(tables.order_by("last_updated_at", ascending=False), user=user)
    return [listing_summary(r, user) for r in rows]


@anvil.server.callable(require_user=True)
def style_stats(listing_uuid):
    """The Stats popup. Everything comes from the image-generation log.

    ASSUMPTION: the log records which style drew each picture (as a
    listing / library entry uuid or a definition hash), the credits charged,
    the user and the game turn. If it doesn't, that has to be added first.
    """
    user, listing = _me(), _listing(listing_uuid)
    if listing["user"] != user:
        raise anvil.server.PermissionDenied("Not your style.")
    raise NotImplementedError("Query the generation log; see the docstring.")


# =========================================================================
# Profiles
# =========================================================================

@anvil.server.callable
def get_author_profile(author_name):
    """Everything ProfilePage shows, public data only. None if the name has
    published nothing."""
    worlds = list(app_tables.community_worlds.search(author_name=author_name))
    styles = list(app_tables.community_styles.search(author_name=author_name, is_hidden=False))
    if not worlds and not styles:
        return None
    owner = (worlds[0]["user"] if worlds else styles[0]["user"])
    data = app_tables.user_data.get(user=owner)
    world_ids = [w["uuid"] for w in worlds]
    style_ids = [s["uuid"] for s in styles]
    caller = anvil.users.get_user()
    return {
        "author_name": author_name,
        "is_me": caller is not None and caller == owner,
        "joined_at": owner["signed_up"],   # ASSUMPTION: the Users service column
        "worlds": [_world_summary(w) for w in worlds],
        "styles": [listing_summary(s, caller) for s in styles],
        "world_showcase": rules.clean_showcase(data["world_showcase"] if data else [], world_ids),
        "style_showcase": rules.clean_showcase(data["style_showcase"] if data else [], style_ids),
        "turns_played": sum(w["turns_played"] or 0 for w in worlds),
        # ASSUMPTION: from the generation log, cached per listing by a task.
        "images_generated": sum(s["image_count"] or 0 for s in styles),
    }


def _world_summary(w):
    # The fields WorldTemplate already shows.
    return {k: w[k] for k in ("uuid", "title", "version", "author_name", "description",
                              "tag_display", "turns_played", "created_at",
                              "last_updated_at", "preview_image_url")}


@anvil.server.callable(require_user=True)
def set_profile_showcase(kind, uuids):
    user = _me()
    if kind == "worlds":
        owned = [w["uuid"] for w in app_tables.community_worlds.search(user=user)]
        column = "world_showcase"
    elif kind == "styles":
        owned = [s["uuid"] for s in app_tables.community_styles.search(user=user)]
        column = "style_showcase"
    else:
        raise ValueError("kind must be 'worlds' or 'styles'")
    row = app_tables.user_data.get(user=user)
    row[column] = rules.clean_showcase(uuids, owned)
    return row[column]


# =========================================================================
# Reports
# =========================================================================

@anvil.server.callable(require_user=True)
def submit_style_report(listing_uuid, report_type, description=None):
    """Report a community style. Build it from the EXISTING
    submit_world_report: the same daily caps, one report per reason, no
    reporting your own, the same moderators' queue and refusal wording
    (services.report_flows). Shown here only as the signature."""
    raise NotImplementedError("Mirror submit_world_report for styles.")


# =========================================================================
# Style Bulk Tester
# =========================================================================

@anvil.server.callable(require_user=True)
def start_test_images(slots, per_style, prompt):
    """Draw one prompt with every filled tester slot, per_style times each.

    slots: [{"style_uuid": ...}] (own styles, library entries or standard
    styles). prompt: the tester's fields and whether it's a character
    picture. Charge credits_per_image(model) for each picture here, in one
    go, before starting; never trust the browser's total. Then start one
    EXISTING ImageStyle.start_test_image per picture (it already wraps the
    prompt with the style exactly as a story turn does) and return their
    ids for test_image_progress.
    """
    if not 1 <= int(per_style) <= 5 or not 1 <= len(slots) <= 20:
        raise ValueError("1-20 styles and 1-5 pictures each.")
    raise NotImplementedError("Charge, then start ImageStyle.start_test_image per picture.")


# =========================================================================
# Scheduled task: trending score
# =========================================================================

@anvil.server.background_task
def refresh_style_trending_scores():
    """Run hourly from a Scheduled Task. likes + adds in the last week,
    decayed by age, like worlds' trending_score. Also a good moment to
    refresh the picker's cached top-N per model and image_count."""
    since = _now() - timedelta(days=TRENDING_WINDOW_DAYS)
    for listing in app_tables.community_styles.search(is_hidden=False):
        likes = len(app_tables.style_likes.search(q.fetch_only("created_at"), listing=listing,
                                                  created_at=q.greater_than(since)))
        adds = len(app_tables.style_library.search(q.fetch_only("added_at"), listing=listing,
                                                   added_at=q.greater_than(since)))
        age_days = max(1.0, (_now() - listing["created_at"]).total_seconds() / 86400.0)
        listing["trending_score"] = (likes + 2 * adds) / (age_days ** 0.3)
