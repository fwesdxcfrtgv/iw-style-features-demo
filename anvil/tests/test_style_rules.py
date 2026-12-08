"""Tests for client_code/style_rules.py. Plain Python, no Anvil needed:

    python -m unittest discover -s anvil/tests

#help Each test pins down a rule the demo already shows, so the site
behaves the way the demo that was reviewed does.
"""

import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "client_code"))

import style_rules as r  # noqa: E402


class Versions(unittest.TestCase):
    def test_new_style_is_1_00(self):
        self.assertEqual(r.next_version(None, is_new=True), 1.0)

    def test_save_adds_a_hundredth(self):
        self.assertEqual(r.next_version(1.04, is_new=False), 1.05)
        self.assertEqual(r.next_version(1.99, is_new=False), 2.0)

    def test_typed_version_wins(self):
        self.assertEqual(r.next_version(1.04, is_new=False, typed=2.5), 2.5)
        self.assertEqual(r.next_version(None, is_new=True, typed="3.333"), 3.33)

    def test_format(self):
        self.assertEqual(r.format_version(1.1), "v1.10")
        self.assertEqual(r.format_version(None), "")

    def test_update_arrow(self):
        self.assertTrue(r.is_newer(1.05, 1.02))
        self.assertFalse(r.is_newer(1.02, 1.02))


class Publishing(unittest.TestCase):
    def test_checklist_order_and_labels(self):
        labels = [l for _, l in r.publish_requirements("x", 1.0, ["Anime"], True)]
        self.assertEqual(labels, ["A style name", "A version number", "One to 8 tags",
                                  "All 5 preview pictures generated and up to date"])

    def test_every_item_needed(self):
        self.assertTrue(r.can_publish("Noir", 1.0, ["Noir"], True))
        self.assertFalse(r.can_publish("  ", 1.0, ["Noir"], True))
        self.assertFalse(r.can_publish("Noir", 1.0, [], True))
        self.assertFalse(r.can_publish("Noir", 1.0, ["Noir"], False))

    def test_tags_kept_in_author_order_max_8(self):
        self.assertEqual(r.clean_tags(["Noir", "Anime", "Made Up", "Anime"]), ["Noir", "Anime"])
        nine = list(r.STYLE_TAG_NAMES[:9])
        self.assertEqual(r.clean_tags(nine), nine[:8])
        self.assertFalse(r.can_publish("x", 1.0, nine, True))


class Attribution(unittest.TestCase):
    orig = {"uuid": "c1", "display_name": "Grimdark Cinema", "author_name": "Vesper", "based_on": None}

    def test_copy_of_someone_elses_credits_them(self):
        got = r.based_on_for_copy("community", self.orig, None, "Wanderer")
        self.assertEqual(got, {"uuid": "c1", "display_name": "Grimdark Cinema", "author_name": "Vesper"})

    def test_original_author_survives_recopying(self):
        mine = {"uuid": "m9", "display_name": "Film Still", "author_name": "Wanderer",
                "based_on": {"uuid": "c1", "display_name": "Grimdark Cinema", "author_name": "Vesper"}}
        self.assertEqual(r.based_on_for_copy("own", mine, None, "Wanderer")["author_name"], "Vesper")

    def test_copy_of_own_plain_style_has_no_credit(self):
        mine = dict(self.orig, author_name="Wanderer")
        self.assertIsNone(r.based_on_for_copy("own", mine, None, "Wanderer"))

    def test_standard_credits_infinite_worlds(self):
        std = {"uuid": "s1", "display_name": "Example anime", "author_name": None}
        self.assertEqual(r.based_on_for_copy("standard", std, None, "Wanderer")["author_name"], "Infinite Worlds")


class Ratings(unittest.TestCase):
    def test_who_can_rate(self):
        self.assertTrue(r.can_rate(in_library=True, is_author=False))
        self.assertFalse(r.can_rate(in_library=False, is_author=False))
        self.assertFalse(r.can_rate(in_library=True, is_author=True))

    def test_vote_change_and_clear(self):
        total, count, mine = r.apply_vote(40, 10, 0, 4)
        self.assertEqual((total, count, mine), (44, 11, 4))
        total, count, mine = r.apply_vote(total, count, mine, 2)
        self.assertEqual((total, count, mine), (42, 11, 2))
        total, count, mine = r.apply_vote(total, count, mine, 2)   # same star again clears
        self.assertEqual((total, count, mine), (40, 10, 0))

    def test_bad_stars_refused(self):
        with self.assertRaises(ValueError):
            r.apply_vote(0, 0, 0, 6)

    def test_weighted_score_matches_demo(self):
        # js/server.js: (sum + 10 * 3.5) / (count + 10)
        self.assertAlmostEqual(r.rating_score(5, 1), (5 + 35) / 11.0)
        # One 5-star vote doesn't beat 300 votes averaging 4.8.
        self.assertLess(r.rating_score(5, 1), r.rating_score(4.8 * 300, 300))
        self.assertEqual(r.rating_average(0, 0), 0.0)


class Showcase(unittest.TestCase):
    def test_own_items_only_no_repeats_max_four(self):
        got = r.clean_showcase(["a", "x", "b", "a", "c", "d", "e"], ["a", "b", "c", "d", "e"])
        self.assertEqual(got, ["a", "b", "c", "d"])


if __name__ == "__main__":
    unittest.main()
