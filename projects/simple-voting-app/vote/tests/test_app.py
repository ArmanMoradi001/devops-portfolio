"""Unit tests for the vote (Flask) service.

Run with:
    python -m unittest discover -s vote/tests -v

No Redis or Postgres instance is required: the Redis client is mocked.
"""

import json
import os
import sys
import unittest
from unittest.mock import MagicMock, patch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import app as vote_app  # noqa: E402


class VoteServiceTests(unittest.TestCase):
    def setUp(self):
        vote_app.app.config["TESTING"] = True
        self.client = vote_app.app.test_client()

    @patch("app.Redis")
    def test_get_renders_options_and_sets_voter_cookie(self, redis_mock):
        response = self.client.get("/")
        body = response.get_data(as_text=True)

        self.assertEqual(response.status_code, 200)
        self.assertIn("Cats vs Dogs!", body)
        self.assertIn(vote_app.hostname, body)
        self.assertIn("voter_id=", response.headers["Set-Cookie"])
        redis_mock.assert_not_called()

    @patch("app.Redis")
    def test_existing_voter_cookie_is_preserved(self, redis_mock):
        self.client.set_cookie("voter_id", "deadbeef")
        response = self.client.get("/")

        self.assertEqual(response.status_code, 200)
        self.assertIn("voter_id=deadbeef", response.headers["Set-Cookie"])
        redis_mock.assert_not_called()

    @patch("app.Redis")
    def test_post_enqueues_vote_with_cookie_id(self, redis_mock):
        redis_instance = MagicMock()
        redis_mock.return_value = redis_instance
        self.client.set_cookie("voter_id", "abc123")

        response = self.client.post("/", data={"vote": "a"})

        self.assertEqual(response.status_code, 200)
        redis_mock.assert_called_once_with(host="redis", db=0, socket_timeout=5)
        redis_instance.rpush.assert_called_once()
        queue, payload = redis_instance.rpush.call_args.args
        self.assertEqual(queue, "votes")
        self.assertEqual(json.loads(payload), {"voter_id": "abc123", "vote": "a"})
        self.assertIn('var vote = "a"', response.get_data(as_text=True))

    @patch("app.Redis")
    def test_post_generates_voter_id_when_missing(self, redis_mock):
        redis_instance = MagicMock()
        redis_mock.return_value = redis_instance

        response = self.client.post("/", data={"vote": "b"})

        self.assertEqual(response.status_code, 200)
        payload = json.loads(redis_instance.rpush.call_args.args[1])
        cookie_value = response.headers["Set-Cookie"].split("voter_id=")[1].split(";")[0]
        self.assertTrue(cookie_value)
        self.assertEqual(payload["voter_id"], cookie_value)
        self.assertEqual(payload["vote"], "b")

    @patch("app.Redis")
    def test_post_without_vote_field_returns_400_and_does_not_enqueue(self, redis_mock):
        response = self.client.post("/", data={})

        self.assertEqual(response.status_code, 400)
        redis_mock.assert_not_called()

    @patch("app.option_a", "Tea")
    @patch("app.option_b", "Coffee")
    @patch("app.Redis")
    def test_custom_option_names_are_rendered(self, redis_mock, *args):
        response = self.client.get("/")
        body = response.get_data(as_text=True)

        self.assertEqual(response.status_code, 200)
        self.assertIn("Tea vs Coffee!", body)
        self.assertIn('value="a">Tea', body)
        self.assertIn('value="b">Coffee', body)

    @patch("app.Redis")
    def test_get_redis_is_cached_per_request(self, redis_mock):
        with vote_app.app.test_request_context("/"):
            first = vote_app.get_redis()
            second = vote_app.get_redis()

            self.assertIs(first, second)
            redis_mock.assert_called_once_with(host="redis", db=0, socket_timeout=5)


if __name__ == "__main__":
    unittest.main()
