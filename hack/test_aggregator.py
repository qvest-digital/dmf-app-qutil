#!/usr/bin/env python3
"""Unit tests for charts/qutil/files/aggregator.py.

The aggregator ships as a ConfigMap literal and runs as a single
dependency-free script, so it has no package to import and no test runner of
its own. It is importable all the same: the serve loop sits behind an
`if __name__ == "__main__"` guard, and the one module-level call that touches
the filesystem reads the service account namespace, which `DEMO_NS`
short-circuits. Setting it before the module is loaded is what keeps importing
it free of side effects.

Run: DEMO_NS=test python3 -m unittest discover -s hack -p 'test_*.py'
"""
import importlib.util
import io
import json
import os
import pathlib
import threading
import time
import unittest
import urllib.parse
from unittest import mock

os.environ.setdefault("DEMO_NS", "test")

_SOURCE = pathlib.Path(__file__).resolve().parent.parent / "charts/qutil/files/aggregator.py"


def _load():
    spec = importlib.util.spec_from_file_location("aggregator", _SOURCE)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


agg = _load()


def video_flow(uuid, rate_num=30, rate_den=1):
    """The subset of an MxlFlow the preview path reads."""
    return {
        "metadata": {"name": uuid},
        "spec": {
            "definition": {
                "format": "urn:x-nmos:format:video",
                "media_type": "video/v210",
                "frame_width": 1920,
                "frame_height": 1080,
                "grain_rate": {"numerator": rate_num, "denominator": rate_den},
            }
        },
    }


def audio_flow(uuid, channels=2):
    return {
        "metadata": {"name": uuid},
        "spec": {
            "definition": {
                "format": "urn:x-nmos:format:audio",
                "media_type": "audio/float32",
                "channel_count": channels,
                "sample_rate": {"numerator": 48000},
            }
        },
    }


class MtxRecorder:
    """Stands in for _mtx, recording calls and answering from a script.

    A path that does not exist yet answers the existence probe with 404, which
    is what drives preview_add down the create branch.
    """

    def __init__(self, existing=(), running=None):
        self.calls = []
        self.existing = set(existing)
        # Paths the server is still running. Defaults to the configured set;
        # a test that wants the window where the two disagree names it.
        self.running = None if running is None else set(running)
        # What a configured path reads back as, for the callers that compare
        # against it before deciding to write.
        self.configs = {}

    def __call__(self, path, method="GET", body=None):
        self.calls.append((path, method, body))
        if path.startswith("/v3/config/paths/get/"):
            name = path.rsplit("/", 1)[-1]
            if name not in self.existing:
                return 404, {}
            return 200, dict(self.configs.get(name, {}))
        if path == "/v3/config/paths/list":
            # One source of truth: a path the recorder says is configured is a
            # path the configuration listing has to report, or a test can pass
            # against a server that contradicts itself.
            return 200, {"items": [{"name": n} for n in sorted(self.existing)]}
        if path == "/v3/paths/list":
            # Running paths, which are not the same set: one outlives its
            # configuration while its last reader drains.
            return 200, {"items": [{"name": n, "readers": []}
                                   for n in sorted(self.running or self.existing)]}
        return 200, {}

    def added(self):
        """The body of the single paths/add POST, or None."""
        for path, method, body in self.calls:
            if method == "POST" and path.startswith("/v3/config/paths/add/"):
                return body
        return None


class PreviewPathConfig(unittest.TestCase):
    """What preview_add asks mediamtx to create for a video flow."""

    def setUp(self):
        self.uuid = "b2000000-0000-4000-8000-000000000001"
        self.mtx = MtxRecorder()
        patches = [
            mock.patch.object(agg, "_mtx", self.mtx),
            mock.patch.object(agg, "_known_flow", lambda u: video_flow(u)),
            mock.patch.object(agg, "_idle_since", {}),
        ]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)

    def test_leaves_the_idr_period_to_the_media_server(self):
        """The rate is the flow's, so the GOP that follows from it is too.

        A fixed frame count is right for one rate and wrong for every other,
        and a GOP the length of hlsSegmentDuration lands on the HLS muxer's cut
        comparison, which makes segment durations alternate.
        """
        code, _ = agg.preview_add(self.uuid)
        self.assertEqual(code, 200)
        conf = self.mtx.added()
        self.assertIsNotNone(conf, "no path was created")
        self.assertNotIn("mxlH264IDRPeriod", conf)

    def test_still_pins_the_encoder_settings_that_are_not_rate_derived(self):
        """Dropping the IDR period must not take the rest of the config with it."""
        agg.preview_add(self.uuid)
        conf = self.mtx.added()
        self.assertEqual(conf["source"], f"mxl://{agg.MXL_DOMAIN}/{self.uuid}")
        self.assertEqual(conf["mxlH264Preset"], "superfast")
        self.assertEqual(conf["mxlH264Profile"], "high")
        self.assertEqual(conf["mxlH264Bitrate"], 5000000)

    def test_caps_the_preview_at_twenty_five_frames_a_second(self):
        """Previews share one media server; at 50 fps they filled its node.

        The cap is a preview's, not the flow's: the flow keeps its own rate.
        """
        agg.preview_add(self.uuid)
        conf = self.mtx.added()
        self.assertEqual(conf["mxlH264MaxRate"], 25)

    def test_creates_the_path_on_demand(self):
        """An encode with no reader on it is an encode nobody asked for.

        mediamtx also holds a reader that arrives before the first frame when
        the path is on demand, and refuses it outright when it is not, so this
        is what lets the card stop guessing at a warmup delay.
        """
        agg.preview_add(self.uuid)
        conf = self.mtx.added()
        self.assertIs(conf["sourceOnDemand"], True)
        self.assertEqual(conf["sourceOnDemandCloseAfter"], "10s")

    def test_reuses_an_existing_path(self):
        """Two cards on one flow share the path rather than racing to create it."""
        self.mtx.existing.add("preview-" + self.uuid)
        code, res = agg.preview_add(self.uuid)
        self.assertEqual(code, 200)
        self.assertIsNone(self.mtx.added())
        self.assertEqual(res["path"], "preview-" + self.uuid)


class EncodingServer(MtxRecorder):
    """A media server carrying its own preview names, as the mediamtx chart
    renders them: read from MXL where it encodes itself, proxied to its
    encoders where it does not."""

    UNSPLIT = ("~^video/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}"
               "-[0-9a-f]{12})$")
    SPLIT = "~^((?:domains/[^/]+/)?video/.+)$"

    def __init__(self, regexp=UNSPLIT, rtsp=":8554"):
        super().__init__()
        self.regexp = regexp
        self.rtsp = rtsp

    def __call__(self, path, method="GET", body=None):
        if path.startswith("/v3/config/paths/list?"):
            self.calls.append((path, method, body))
            return 200, {"items": [{"name": self.regexp}]}
        if path == "/v3/config/global/get":
            self.calls.append((path, method, body))
            return 200, {"rtspAddress": self.rtsp}
        return super().__call__(path, method, body)


class EncodedPreview(unittest.TestCase):
    """A video preview on a server that decides where its encodes run.

    Pointing the path at the server's own video/ name is what lets those
    encodes move off the server onto encoders that scale with them. Encoding
    it here as well would put the encode back on the server, so nothing about
    the encode may be configured on such a path.
    """

    VIDEO = "b2000000-0000-4000-8000-000000000001"
    AUDIO = "aea7b9e9-1e5b-4333-9ac4-8689053a77de"

    def setUp(self):
        self.flows = {self.VIDEO: video_flow(self.VIDEO),
                      self.AUDIO: audio_flow(self.AUDIO),
                      "studio-x." + self.VIDEO: video_flow("studio-x." + self.VIDEO)}
        for p in (mock.patch.object(agg, "_known_flow", self.flows.get),
                  mock.patch.object(agg, "PREVIEW_DOMAINS", frozenset({"studio-x"})),
                  mock.patch.object(agg, "redundancy_sets", lambda: ([], None)),
                  mock.patch.object(agg, "_idle_since", {})):
            p.start()
            self.addCleanup(p.stop)

    def add(self, server, *args, **kwargs):
        with mock.patch.object(agg, "_mtx", server):
            code, _ = agg.preview_add(*args, **kwargs)
        self.assertEqual(code, 200)
        return server.added()

    def test_a_video_preview_reads_the_servers_own_name(self):
        for regexp in (EncodingServer.UNSPLIT, EncodingServer.SPLIT):
            with self.subTest(regexp=regexp):
                conf = self.add(EncodingServer(regexp), self.VIDEO)
                self.assertEqual(conf["source"],
                                 f"rtsp://127.0.0.1:8554/video/{self.VIDEO}")
                self.assertEqual(conf["rtspTransport"], "tcp")
                self.assertFalse([k for k in conf if k.startswith("mxl")])

    def test_it_stays_on_demand_and_waits_for_a_mirror(self):
        conf = self.add(EncodingServer(), self.VIDEO)
        self.assertIs(conf["sourceOnDemand"], True)
        self.assertEqual(conf["sourceOnDemandStartTimeout"], agg.SOURCE_START_TIMEOUT)

    def test_a_joined_preview_names_both_flows(self):
        conf = self.add(EncodingServer(), self.VIDEO, audio=self.AUDIO)
        self.assertEqual(conf["source"],
                         f"rtsp://127.0.0.1:8554/video/{self.VIDEO}/{self.AUDIO}")

    def test_a_flow_in_another_domain_names_its_domain(self):
        conf = self.add(EncodingServer(EncodingServer.SPLIT), "studio-x." + self.VIDEO)
        self.assertEqual(
            conf["source"],
            f"rtsp://127.0.0.1:8554/domains/studio-x/video/{self.VIDEO}")

    def test_the_port_is_the_servers_own(self):
        conf = self.add(EncodingServer(rtsp="0.0.0.0:9554"), self.VIDEO)
        self.assertTrue(conf["source"].startswith("rtsp://127.0.0.1:9554/"))

    def test_audio_alone_is_still_read_from_mxl(self):
        """The server's names carry video. An audio preview costs a percent of
        a core and picks its channel pair per path, so it stays a direct read."""
        conf = self.add(EncodingServer(), self.AUDIO)
        self.assertEqual(conf["source"], f"mxl://{agg.MXL_DOMAIN}/{self.AUDIO}")

    def test_a_server_without_the_names_encodes_as_before(self):
        conf = self.add(EncodingServer(regexp="~^(.+)$"), self.VIDEO)
        self.assertEqual(conf["source"], f"mxl://{agg.MXL_DOMAIN}/{self.VIDEO}")
        self.assertEqual(conf["mxlH264MaxRate"], agg.PREVIEW_MAX_RATE)

    def test_an_unreadable_port_falls_back_rather_than_guessing(self):
        conf = self.add(EncodingServer(rtsp=""), self.VIDEO)
        self.assertTrue(conf["source"].startswith("mxl://"))


class PreviewAddGuards(unittest.TestCase):
    """Refusals that happen before anything is provisioned."""

    def setUp(self):
        self.mtx = MtxRecorder()
        for p in (mock.patch.object(agg, "_mtx", self.mtx),
                  mock.patch.object(agg, "redundancy_sets", lambda: ([], None))):
            p.start()
            self.addCleanup(p.stop)

    def test_rejects_a_malformed_flow_id(self):
        code, res = agg.preview_add("not-a-uuid")
        self.assertEqual(code, 400)
        self.assertEqual(self.mtx.calls, [])

    def test_refuses_a_flow_in_another_domain_by_naming_the_domain(self):
        """An MxlFlow outside the primary domain is named <domain>.<id>, and
        the inventory lists it by that name. The media server reads only the
        primary domain, so the refusal says that rather than "bad flow id",
        which read as a parsing fault in the page."""
        name = "studio-x.5fd00000-0000-4000-8000-0000000000d1"
        for call in (agg.preview_add, agg.preview_status, agg.anc_grain,
                     agg.preview_del):
            code, res = call(name)
            self.assertEqual(code, 422, call.__name__)
            self.assertIn("MXL domain studio-x", res["error"], call.__name__)
        self.assertEqual(self.mtx.calls, [])

    def test_refuses_another_domain_nothing_mounts_even_if_one_other_is(self):
        """Only the domains the media server mounts preview; the rest still
        refuse by name."""
        name = "studio-y.5fd00000-0000-4000-8000-0000000000d1"
        with mock.patch.object(agg, "PREVIEW_DOMAINS", frozenset({"studio-x"})):
            code, res = agg.preview_add(name)
        self.assertEqual(code, 422)
        self.assertIn("MXL domain studio-y", res["error"])
        self.assertEqual(self.mtx.calls, [])

    def test_rejects_a_flow_the_operator_does_not_know(self):
        with mock.patch.object(agg, "_known_flow", lambda u: None):
            code, _ = agg.preview_add("b2000000-0000-4000-8000-000000000001")
        self.assertEqual(code, 404)
        self.assertEqual(self.mtx.calls, [])

    def test_refuses_a_format_with_no_route_to_a_browser(self):
        """mxlSource would retry the open every few seconds and log forever."""
        flow = video_flow("b2000000-0000-4000-8000-000000000001")
        flow["spec"]["definition"]["format"] = "urn:x-nmos:format:mux"
        with mock.patch.object(agg, "_known_flow", lambda u: flow):
            code, _ = agg.preview_add("b2000000-0000-4000-8000-000000000001")
        self.assertEqual(code, 415)
        self.assertIsNone(self.mtx.added())


class PreviewInAnotherDomain(unittest.TestCase):
    """A flow in an MxlDomain the media server and the ANC reader mount is read
    from the directory that domain is mounted at, under its own name."""

    VIDEO = "studio-x.5fd00000-0000-4000-8000-0000000000d1"
    AUDIO = "studio-x.5fd00000-0000-4000-8000-0000000000d2"
    DATA = "studio-x.5fd00000-0000-4000-8000-0000000000d3"

    def setUp(self):
        self.mtx = MtxRecorder()
        flows = {self.VIDEO: video_flow(self.VIDEO), self.AUDIO: audio_flow(self.AUDIO),
                 self.DATA: {"metadata": {"name": self.DATA}, "spec": {"definition": {
                     "format": "urn:x-nmos:format:data", "media_type": "video/smpte291"}}}}
        for p in (mock.patch.object(agg, "_mtx", self.mtx),
                  mock.patch.object(agg, "PREVIEW_DOMAINS", frozenset({"studio-x"})),
                  mock.patch.object(agg, "MXL_DOMAINS_DIR", "/run/mxl/domains"),
                  mock.patch.object(agg, "_known_flow", flows.get)):
            p.start()
            self.addCleanup(p.stop)

    def test_video_reads_the_mounted_domain(self):
        code, res = agg.preview_add(self.VIDEO)
        self.assertEqual(code, 200, res)
        self.assertEqual(res["path"], "preview-" + self.VIDEO)
        self.assertEqual(self.mtx.added()["source"],
                         "mxl:///run/mxl/domains/studio-x/5fd00000-0000-4000-8000-0000000000d1")

    def test_audio_reads_the_mounted_domain(self):
        code, res = agg.preview_add(self.AUDIO, channels="1,2")
        self.assertEqual(code, 200, res)
        self.assertEqual(self.mtx.added()["source"],
                         "mxl:///run/mxl/domains/studio-x/5fd00000-0000-4000-8000-0000000000d2")

    def test_joined_names_the_audio_by_its_id_in_the_same_domain(self):
        code, res = agg.preview_add(self.VIDEO, audio=self.AUDIO)
        self.assertEqual(code, 200, res)
        self.assertEqual(res["path"], "preview-" + self.VIDEO + "-5fd00000-0000-4000-8000-0000000000d2")
        self.assertEqual(self.mtx.added()["source"],
                         "mxl:///run/mxl/domains/studio-x/5fd00000-0000-4000-8000-0000000000d1"
                         "?audio=5fd00000-0000-4000-8000-0000000000d2")
        # A later picture-only request finds the joined path and is told which
        # audio flow it carries, by the name the inventory lists it under.
        self.mtx.existing.add(res["path"])
        code, again = agg.preview_add(self.VIDEO)
        self.assertEqual((code, again["path"], again["audio"]), (200, res["path"], self.AUDIO))

    def test_joined_refuses_flows_in_two_domains(self):
        code, res = agg.preview_add(self.VIDEO, audio="5fd00000-0000-4000-8000-0000000000d2")
        self.assertEqual(code, 400)
        self.assertIn("one MXL domain", res["error"])
        self.assertIsNone(self.mtx.added())

    def test_anc_names_the_domain_to_the_reader(self):
        seen = []
        with mock.patch.object(agg, "_anc_preview", lambda q: seen.append(q) or (200, {})):
            agg.anc_grain(self.DATA)
        self.assertEqual(seen, ["/grain?flow=5fd00000-0000-4000-8000-0000000000d3&domain=studio-x"])

    def test_the_primary_domain_is_read_as_before(self):
        primary = "5fd00000-0000-4000-8000-0000000000e1"
        with mock.patch.object(agg, "_known_flow", lambda u: video_flow(u)):
            code, _ = agg.preview_add(primary)
        self.assertEqual(code, 200)
        self.assertEqual(self.mtx.added()["source"], "mxl:///run/mxl/domain/" + primary)
        seen = []
        with mock.patch.object(agg, "_anc_preview", lambda q: seen.append(q) or (200, {})):
            agg.anc_grain(primary)
        self.assertEqual(seen, ["/grain?flow=" + primary])

    def test_since_is_handed_to_the_reader(self):
        seen = []
        with mock.patch.object(agg, "_anc_preview", lambda q: seen.append(q) or (200, {})):
            agg.anc_grain(self.DATA, "184073")
        self.assertEqual(
            seen, ["/grain?flow=5fd00000-0000-4000-8000-0000000000d3&domain=studio-x&since=184073"])

    def test_a_since_that_is_not_an_index_never_reaches_the_reader(self):
        seen = []
        with mock.patch.object(agg, "_anc_preview", lambda q: seen.append(q) or (200, {})):
            for bad in ("-1", "x", "1.5", "1&domain=other", "\u0663"):
                code, res = agg.anc_grain(self.DATA, bad)
                self.assertEqual(code, 400, bad)
                self.assertIn("since", res["error"])
        self.assertEqual(seen, [])


class PathList:
    """Stands in for _mtx, answering /v3/paths/list from a fixture."""

    def __init__(self, paths):
        self.paths = paths
        self.deleted = []
        self.stopped = []

    def __call__(self, path, method="GET", body=None):
        if path == "/v3/paths/list":
            return 200, {"items": [{"name": n, "readers": [{}] * r}
                                   for n, r in self.paths.items()]}
        if path.startswith("/v3/config/paths/delete/"):
            self.deleted.append(path.rsplit("/", 1)[-1])
            return 200, {}
        return 200, {}


class JoinedPreview(unittest.TestCase):
    """One path carrying a video flow and an audio flow together.

    Picture and sound are separate flows and nothing downstream rejoins them,
    so a card that wants both names both.
    """

    VIDEO = "b2000000-0000-4000-8000-000000000001"
    AUDIO = "aea7b9e9-1e5b-4333-9ac4-8689053a77de"

    def setUp(self):
        self.mtx = MtxRecorder()
        self.flows = {self.VIDEO: video_flow(self.VIDEO), self.AUDIO: audio_flow(self.AUDIO)}
        patches = [
            mock.patch.object(agg, "_mtx", self.mtx),
            mock.patch.object(agg, "_known_flow", lambda u: self.flows.get(u)),
            mock.patch.object(agg, "redundancy_sets", lambda: ([], None)),
            mock.patch.object(agg, "_idle_since", {}),
        ]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)

    def test_names_both_flows_on_one_source(self):
        code, res = agg.preview_add(self.VIDEO, audio=self.AUDIO)
        self.assertEqual(code, 200)
        conf = self.mtx.added()
        self.assertEqual(
            conf["source"], f"mxl://{agg.MXL_DOMAIN}/{self.VIDEO}?audio={self.AUDIO}"
        )
        self.assertEqual(res["audio"], self.AUDIO)

    def test_path_name_carries_no_character_the_media_server_refuses(self):
        """Its path names accept only [0-9a-zA-Z_-/.], so a "+" would be rejected."""
        code, res = agg.preview_add(self.VIDEO, audio=self.AUDIO)
        self.assertEqual(code, 200)
        self.assertRegex(res["path"], r"^[0-9a-zA-Z_\-/.]+$")
        self.assertEqual(res["path"], f"preview-{self.VIDEO}-{self.AUDIO}")

    def test_is_created_on_demand_like_any_other_preview(self):
        agg.preview_add(self.VIDEO, audio=self.AUDIO)
        self.assertIs(self.mtx.added()["sourceOnDemand"], True)

    def test_rejects_a_malformed_audio_flow_id(self):
        code, _ = agg.preview_add(self.VIDEO, audio="not-a-uuid")
        self.assertEqual(code, 400)
        self.assertIsNone(self.mtx.added())

    def test_rejects_an_audio_flow_the_operator_does_not_know(self):
        code, _ = agg.preview_add(self.VIDEO, audio="aea7b9e9-0000-0000-0000-000000000000")
        self.assertEqual(code, 404)
        self.assertIsNone(self.mtx.added())

    def test_refuses_a_second_flow_that_is_not_audio(self):
        """Two video flows would give the media server two pictures and no sound."""
        other = "b2000000-0000-4000-8000-000000000002"
        self.flows[other] = video_flow(other)
        code, _ = agg.preview_add(self.VIDEO, audio=other)
        self.assertEqual(code, 415)
        self.assertIsNone(self.mtx.added())

    def test_refuses_to_join_a_flow_to_itself(self):
        code, _ = agg.preview_add(self.AUDIO, audio=self.AUDIO)
        self.assertEqual(code, 400)
        self.assertIsNone(self.mtx.added())

    def test_refuses_when_the_first_flow_is_not_video(self):
        code, _ = agg.preview_add(self.AUDIO, audio=self.VIDEO)
        self.assertEqual(code, 415)
        self.assertIsNone(self.mtx.added())

    def test_reuses_a_joined_path_that_already_exists(self):
        self.mtx.existing.add(f"preview-{self.VIDEO}-{self.AUDIO}")
        code, _ = agg.preview_add(self.VIDEO, audio=self.AUDIO)
        self.assertEqual(code, 200)
        self.assertIsNone(self.mtx.added())


    def test_a_bare_request_reuses_the_joined_path(self):
        """One encoder per video flow, whatever the caller asked for.

        A card opening picture-only on a flow already previewed with its sound
        must not start a second reader and a second encoder over the same
        video. The joined path is the one that exists, so it is the one served.
        """
        joined = f"preview-{self.VIDEO}-{self.AUDIO}"
        self.mtx.existing.add(joined)
        code, res = agg.preview_add(self.VIDEO)
        self.assertEqual(code, 200)
        self.assertEqual(res["path"], joined)
        self.assertEqual(res["audio"], self.AUDIO)
        self.assertIsNone(self.mtx.added())

    def test_a_joined_request_does_not_settle_for_a_silent_path(self):
        """The reverse does not hold: sound asked for is sound delivered."""
        self.mtx.existing.add(f"preview-{self.VIDEO}")
        code, res = agg.preview_add(self.VIDEO, audio=self.AUDIO)
        self.assertEqual(code, 200)
        self.assertEqual(res["path"], f"preview-{self.VIDEO}-{self.AUDIO}")
        self.assertEqual(self.mtx.added()["source"],
                         f"mxl://{agg.MXL_DOMAIN}/{self.VIDEO}?audio={self.AUDIO}")

    def test_a_joined_path_being_torn_down_is_not_handed_out(self):
        """A running path outlives its configuration.

        The reaper deletes the configuration and the path keeps running until
        its last reader drains. Reusing a name out of that window gives the
        card a URL the media server answers with "path is not configured", and
        the preview never starts -- which is worse than the second encoder the
        reuse exists to avoid, because it never recovers.
        """
        joined = f"preview-{self.VIDEO}-{self.AUDIO}"
        # Running but no longer configured: exactly the teardown window.
        self.mtx.running = {joined}

        code, res = agg.preview_add(self.VIDEO)

        self.assertEqual(code, 200)
        self.assertEqual(res["path"], f"preview-{self.VIDEO}")
        self.assertNotIn("audio", res)
        self.assertEqual(self.mtx.added()["source"],
                         f"mxl://{agg.MXL_DOMAIN}/{self.VIDEO}")

    def test_another_flows_joined_path_is_not_mistaken_for_this_ones(self):
        """A hyphen also separates a UUID's own fields, so the id matches whole."""
        other = "b2000000-0000-4000-8000-000000000002"
        self.mtx.existing.add(f"preview-{other}-{self.AUDIO}")
        code, res = agg.preview_add(self.VIDEO)
        self.assertEqual(code, 200)
        self.assertEqual(res["path"], f"preview-{self.VIDEO}")
        self.assertNotIn("audio", res)


class NativeAudioPreview(unittest.TestCase):
    """Audio read by the media server itself, rather than pushed into it.

    What this replaces took a reader process, two mediamtx paths and an AAC
    copy of the same audio, because the MPEG-TS muxer carries no Opus. The
    server reads the flow now and one Opus track serves both transports.
    """

    UUID = "aea7b9e9-1e5b-4333-9ac4-8689053a77de"

    def setUp(self):
        self.mtx = MtxRecorder()
        patches = [
            mock.patch.object(agg, "_mtx", self.mtx),
            mock.patch.object(agg, "_known_flow", lambda u: audio_flow(u, channels=12)),
            mock.patch.object(agg, "_idle_since", {}),
        ]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)

    def test_one_path_reads_the_flow(self):
        """Not two, and not a publisher target waiting to be pushed to."""
        code, res = agg.preview_add(self.UUID)
        self.assertEqual(code, 200)
        self.assertEqual(res["path"], f"preview-{self.UUID}")
        conf = self.mtx.added()
        self.assertEqual(conf["source"], f"mxl://{agg.MXL_DOMAIN}/{self.UUID}")
        adds = [c for c in self.mtx.calls
                if c[1] == "POST" and c[0].startswith("/v3/config/paths/add/")]
        self.assertEqual(len(adds), 1, "audio should create exactly one path")

    def test_no_separate_hls_path_is_created(self):
        """The AAC twin existed only because MPEG-TS refuses Opus."""
        agg.preview_add(self.UUID)
        names = [c[0] for c in self.mtx.calls if "/paths/add/" in c[0]]
        self.assertFalse([n for n in names if n.endswith("-hls")])
        self.assertFalse([n for n in names if "preview-audio-" in n])

    def test_the_pair_reaches_the_server(self):
        conf = agg.preview_add(self.UUID, channels="5,6")[1] and self.mtx.added()
        self.assertEqual(conf["mxlAudioChannels"], "5,6")

    def test_a_pair_the_flow_does_not_carry_is_refused(self):
        """Configured instead, the media server fails the open and its source
        retries every 5s for as long as the path exists. Nothing reports that
        back, so the card waits on sound that cannot arrive."""
        with mock.patch.object(agg, "_known_flow", lambda u: audio_flow(u, channels=2)):
            code, res = agg.preview_add(self.UUID, channels="3,4")
        self.assertEqual(code, 400)
        self.assertIn("2", res["error"])
        self.assertFalse([c for c in self.mtx.calls if "/paths/add/" in c[0]],
                         "no path may be created for a pair that cannot open")

    def test_a_pair_the_flow_does_carry_is_allowed(self):
        """The check must read the flow's own width, not a fixed stereo."""
        code, _ = agg.preview_add(self.UUID, channels="11,12")
        self.assertEqual(code, 200)
        self.assertEqual(self.mtx.added()["mxlAudioChannels"], "11,12")

    def test_it_is_created_on_demand(self):
        """An audio preview nobody is listening to should not be encoding."""
        agg.preview_add(self.UUID)
        self.assertTrue(self.mtx.added()["sourceOnDemand"])

    def test_reopening_does_not_rewrite_the_path(self):
        """Replacing it restarts the reader, which a listener hears, so an
        unchanged pair must not touch it."""
        self.mtx.existing.add(f"preview-{self.UUID}")
        agg.preview_add(self.UUID)
        writes = [c for c in self.mtx.calls
                  if c[1] == "POST" and "/paths/" in c[0]]
        self.assertEqual(writes, [])

    def test_a_different_pair_gets_a_second_path(self):
        """So it can run alongside the first rather than replacing it, which
        is what lets a listener hear every pair at once and move between them
        without a reconnect gap."""
        self.mtx.existing.add(f"preview-{self.UUID}-p1-2")
        code, res = agg.preview_add(self.UUID, channels="7,8")
        self.assertEqual(code, 200)
        self.assertEqual(res["path"], f"preview-{self.UUID}-p7-8")
        replaces = [c for c in self.mtx.calls if "/paths/replace/" in c[0]]
        self.assertEqual(replaces, [])
        self.assertEqual(self.mtx.added()["mxlAudioChannels"], "7,8")

    def test_reopening_the_same_pair_does_not_duplicate_the_path(self):
        self.mtx.existing.add(f"preview-{self.UUID}-p1-2")
        agg.preview_add(self.UUID, channels="1,2")
        adds = [c for c in self.mtx.calls
                if c[1] == "POST" and "/paths/add/" in c[0]]
        self.assertEqual(adds, [])

    def test_two_pairs_coexist_as_separate_paths(self):
        agg.preview_add(self.UUID, channels="1,2")
        agg.preview_add(self.UUID, channels="3,4")
        adds = [c[0].rsplit("/", 1)[-1] for c in self.mtx.calls
                if c[1] == "POST" and "/paths/add/" in c[0]]
        self.assertEqual(adds, [f"preview-{self.UUID}-p1-2",
                                f"preview-{self.UUID}-p3-4"])

    def test_a_bad_pair_is_refused_before_anything_is_created(self):
        code, _ = agg.preview_add(self.UUID, channels="left,right")
        self.assertEqual(code, 400)
        self.assertIsNone(self.mtx.added())


class PreviewSourceStartTimeout(unittest.TestCase):
    """How long the server waits for a preview's source to come up.

    Its own default is ten seconds. That is enough for a flow already in the
    node's domain, and not enough for one that is not: opening that flow is
    what makes the intent shim ask the node agent to mirror it, and no read
    succeeds until the mirror exists. Ten seconds killed the source first, so a
    preview of a flow originating on another node never started at all - and
    the failure reads as "flow not found", which looks like the flow is missing
    rather than like the wait being too short.
    """

    VIDEO = "b2000000-0000-4000-8000-000000000001"
    AUDIO = "aea7b9e9-1e5b-4333-9ac4-8689053a77de"

    def setUp(self):
        self.mtx = MtxRecorder()
        self.flows = {self.VIDEO: video_flow(self.VIDEO),
                      self.AUDIO: audio_flow(self.AUDIO)}
        for p in [mock.patch.object(agg, "_mtx", self.mtx),
                  mock.patch.object(agg, "_known_flow", lambda u: self.flows.get(u)),
                  mock.patch.object(agg, "_idle_since", {})]:
            p.start()
            self.addCleanup(p.stop)

    def test_a_video_preview_waits_longer_than_the_default(self):
        agg.preview_add(self.VIDEO)
        self.assertEqual(self.mtx.added()["sourceOnDemandStartTimeout"],
                         agg.SOURCE_START_TIMEOUT)

    def test_an_audio_preview_waits_too(self):
        agg.preview_add(self.AUDIO)
        self.assertEqual(self.mtx.added()["sourceOnDemandStartTimeout"],
                         agg.SOURCE_START_TIMEOUT)

    def test_a_joined_preview_waits_too(self):
        """Two flows, so two chances of one needing a mirror."""
        agg.preview_add(self.VIDEO, audio=self.AUDIO)
        self.assertEqual(self.mtx.added()["sourceOnDemandStartTimeout"],
                         agg.SOURCE_START_TIMEOUT)

    def test_the_wait_exceeds_the_servers_own_default(self):
        """A value at or below ten seconds would reintroduce the bug."""
        self.assertTrue(agg.SOURCE_START_TIMEOUT.endswith("s"))
        self.assertGreater(int(agg.SOURCE_START_TIMEOUT[:-1]), 10)

class PreviewReaper(unittest.TestCase):
    """When an idle preview path is dropped, and when it is not.

    The rule has to hold across two windows that look identical from here: a
    path created for a browser that has not finished connecting, and a path
    whose last viewer has just left.
    """

    def setUp(self):
        self.idle = {}
        p = mock.patch.object(agg, "_idle_since", self.idle)
        p.start()
        self.addCleanup(p.stop)

    def reap(self, mtx, now):
        with mock.patch.object(agg, "_mtx", mtx):
            return agg._preview_reap_pass(now=now)

    def test_keeps_a_path_within_the_grace_period(self):
        """A card that has not finished its WHEP handshake still owns its path."""
        mtx = PathList({"preview-a": 0})
        self.idle["preview-a"] = 100.0
        self.assertEqual(self.reap(mtx, 100.0 + agg.REAP_GRACE - 1), [])
        self.assertEqual(mtx.deleted, [])

    def test_drops_a_path_idle_past_the_grace_period(self):
        mtx = PathList({"preview-a": 0})
        self.idle["preview-a"] = 100.0
        self.assertEqual(self.reap(mtx, 100.0 + agg.REAP_GRACE + 1), ["preview-a"])
        self.assertEqual(mtx.deleted, ["preview-a"])
        self.assertNotIn("preview-a", self.idle)

    def test_never_drops_a_path_with_a_reader(self):
        mtx = PathList({"preview-a": 2})
        self.idle["preview-a"] = 100.0
        self.assertEqual(self.reap(mtx, 100.0 + agg.REAP_GRACE * 100), [])
        self.assertIsNone(self.idle["preview-a"])

    def test_starts_the_clock_when_the_last_reader_leaves(self):
        """Not at creation: a long-watched path gets the full grace afterwards."""
        mtx = PathList({"preview-a": 1})
        self.reap(mtx, 100.0)
        mtx.paths["preview-a"] = 0
        self.assertEqual(self.reap(mtx, 500.0), [])
        self.assertEqual(self.idle["preview-a"], 500.0)
        self.assertEqual(self.reap(mtx, 500.0 + agg.REAP_GRACE + 1), ["preview-a"])

    def test_gives_an_unrecorded_path_a_full_grace_period(self):
        """What a restarted aggregator sees. Costs a delay, never a live preview."""
        mtx = PathList({"preview-a": 0})
        self.assertEqual(self.reap(mtx, 100.0), [])
        self.assertEqual(self.idle["preview-a"], 100.0)
        self.assertEqual(self.reap(mtx, 100.0 + agg.REAP_GRACE + 1), ["preview-a"])

    def test_leaves_paths_it_did_not_create_alone(self):
        """The compositor's mosaic is published into a path of its own."""
        mtx = PathList({"composite": 0, "some-other-path": 0})
        self.assertEqual(self.reap(mtx, 1e9), [])
        self.assertEqual(mtx.deleted, [])

    def test_reaps_nothing_when_the_media_server_cannot_be_reached(self):
        """A failed list is not evidence that anything is idle."""
        with mock.patch.object(agg, "_mtx", lambda *a, **k: (503, {})):
            self.assertEqual(agg._preview_reap_pass(now=1e9), [])


class PreviewDelete(unittest.TestCase):
    """Closing a card is advisory. It used to tear the path down."""

    def test_deletes_nothing(self):
        mtx = PathList({})
        with mock.patch.object(agg, "_mtx", mtx):
            code, res = agg.preview_del("b2000000-0000-4000-8000-000000000001")
        self.assertEqual(code, 200)
        self.assertEqual(mtx.deleted, [])

    def test_still_rejects_a_malformed_flow_id(self):
        code, _ = agg.preview_del("not-a-uuid")
        self.assertEqual(code, 400)


class GeneratorDeletePreviewPaths(unittest.TestCase):
    """Deleting a generator's claim also drops the preview paths behind its
    flows: left up, a path pointing at a flow that just went away retries the
    open every 5s for as long as the server lives. A wide audio flow can have
    one such path per pair, and none of them are the bare preview-<uuid>.
    """

    NAME = "generator-demo-ab12"
    VIDEO = "b2000000-0000-4000-8000-000000000001"
    AUDIO = "aea7b9e9-1e5b-4333-9ac4-8689053a77de"

    def _claim(self):
        return {
            "metadata": {
                "name": self.NAME,
                "labels": {
                    agg._GEN_LABEL_MANAGED: agg.GEN_MANAGER,
                    agg._GEN_LABEL_COMPONENT: agg._GEN_COMPONENT,
                },
            },
            "spec": {
                "parameters": {
                    "flow": {
                        "video_output": {"id": self.VIDEO},
                        "audio_output": {"id": self.AUDIO},
                    }
                }
            },
        }

    def setUp(self):
        self.mtx = MtxRecorder(existing={
            f"preview-{self.VIDEO}",
            f"preview-{self.VIDEO}-p1-2",
            f"preview-{self.VIDEO}-p3-4",
            f"preview-{self.AUDIO}",
        })
        patches = [
            mock.patch.object(agg, "GEN_ENABLED", True),
            mock.patch.object(agg, "_mtx", self.mtx),
            mock.patch.object(agg, "safe_k8s", lambda *a, **k: self._claim()),
            mock.patch.object(agg, "k8s_json", lambda *a, **k: (200, {})),
            mock.patch.object(agg, "snapshot_drop", lambda *a, **k: None),
            mock.patch.object(agg, "_idle_since", {}),
        ]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)

    def _deleted(self):
        return [path.rsplit("/", 1)[-1] for path, method, _ in self.mtx.calls
                if method == "DELETE" and path.startswith("/v3/config/paths/delete/")]

    def test_deletes_every_pair_suffixed_path_of_a_wide_flow(self):
        code, _ = agg.generator_delete(self.NAME)
        self.assertEqual(code, 200)
        self.assertIn(f"preview-{self.VIDEO}-p1-2", self._deleted())
        self.assertIn(f"preview-{self.VIDEO}-p3-4", self._deleted())

    def test_still_deletes_the_bare_path(self):
        code, _ = agg.generator_delete(self.NAME)
        self.assertEqual(code, 200)
        self.assertIn(f"preview-{self.VIDEO}", self._deleted())

    def test_covers_every_flow_the_claim_names(self):
        code, _ = agg.generator_delete(self.NAME)
        self.assertEqual(code, 200)
        self.assertIn(f"preview-{self.AUDIO}", self._deleted())

    def test_does_not_touch_another_flows_path(self):
        other = "b2000000-0000-4000-8000-000000000002"
        self.mtx.existing.add(f"preview-{other}")
        agg.generator_delete(self.NAME)
        self.assertNotIn(f"preview-{other}", self._deleted())

    def test_returns_the_deleted_claim_name_not_a_preview_path(self):
        code, res = agg.generator_delete(self.NAME)
        self.assertEqual(code, 200)
        self.assertEqual(res["deleted"], self.NAME)


class GeneratorBooking(unittest.TestCase):
    """Copies and node pinning on the booking path.

    Every copy is a writer on the shared MXL domain, and the writer chart clears
    its flow id's grains with a root `rm -rf` glob on start, so two copies on one
    id delete each other's grains. Only the first copy may carry the submitted
    ids.
    """

    VIDEO = "3f2c8a1e-1111-4222-8333-444455556666"
    AUDIO = "9b1d0000-2222-4333-8444-555566667777"

    def _req(self, **over):
        req = {
            "label": "Bars", "ttl": "1h", "count": 1, "node": "",
            "video": {"enabled": True, "id": self.VIDEO, "pattern": "smpte",
                      "overlayText": "", "frameWidth": 1296, "frameHeight": 720,
                      "grainRate": {"numerator": 30000, "denominator": 1001}},
            "audio": {"enabled": True, "id": self.AUDIO, "sampleRate": 48000,
                      "channelCount": 2},
        }
        req.update(over)
        return req

    def setUp(self):
        self.posted = []
        self.fail_at = None

        def k8s_json(path, method="GET", body=None):
            self.posted.append(body)
            if self.fail_at is not None and len(self.posted) == self.fail_at:
                return 500, {"error": "apiserver said no"}
            return 201, body

        def no_list(*a, **k):
            raise AssertionError("booking must not list generators: there is no cap")

        patches = [
            mock.patch.object(agg, "GEN_ENABLED", True),
            mock.patch.object(agg, "_flow_ids_in_use", lambda *a: ({}, None)),
            mock.patch.object(agg, "k8s_json", k8s_json),
            mock.patch.object(agg, "_gen_list", no_list),
            mock.patch.object(agg, "snapshot_drop", lambda *a, **k: None),
        ]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)

    def _ids(self, body):
        flow = body["spec"]["parameters"]["flow"]
        return flow["video_output"]["id"], flow["audio_output"]["id"]

    def test_books_one_claim_per_copy(self):
        code, res = agg.generator_create(self._req(count=3))
        self.assertEqual(code, 201)
        self.assertEqual(len(self.posted), 3)
        self.assertEqual(len(res["generators"]), 3)
        self.assertIsNone(res["error"])

    def test_only_the_first_copy_carries_the_submitted_ids(self):
        agg.generator_create(self._req(count=3))
        ids = [self._ids(b) for b in self.posted]
        self.assertEqual(ids[0], (self.VIDEO, self.AUDIO))
        every = [i for pair in ids for i in pair]
        self.assertEqual(len(set(every)), 6)

    def test_each_copy_mints_around_every_id_booked_before_it(self):
        minted = [["11111111-1111-4111-8111-111111111111",
                   "22222222-2222-4222-8222-222222222222"],
                  ["33333333-3333-4333-8333-333333333333",
                   "44444444-4444-4444-8444-444444444444"]]
        seen = []

        def new_ids(used):
            seen.append(set(used))
            return minted[len(seen) - 1]

        with mock.patch.object(agg, "_gen_new_ids", new_ids):
            agg.generator_create(self._req(count=3))
        self.assertLessEqual({self.VIDEO, self.AUDIO}, seen[0])
        # The second mint has to see the first mint's ids, or copies 2 and 3
        # could land on one flow.
        self.assertLessEqual({self.VIDEO, self.AUDIO, *minted[0]}, seen[1])
        self.assertEqual([self._ids(b) for b in self.posted[1:]],
                         [tuple(m) for m in minted])

    def test_audio_only_copies_get_distinct_audio_ids_and_no_video(self):
        req = self._req(count=3)
        req["video"] = dict(req["video"], enabled=False)
        agg.generator_create(req)
        flows = [b["spec"]["parameters"]["flow"] for b in self.posted]
        audio_ids = [f["audio_output"]["id"] for f in flows]
        self.assertEqual(audio_ids[0], self.AUDIO)
        self.assertEqual(len(set(audio_ids)), 3)
        for f in flows:
            self.assertEqual(f["video_output"], {"enabled": False})

    def test_video_only_copies_carry_no_audio_output(self):
        req = self._req(count=2)
        req["audio"] = dict(req["audio"], enabled=False)
        agg.generator_create(req)
        for b in self.posted:
            self.assertNotIn("audio_output", b["spec"]["parameters"]["flow"])

    def test_a_later_failure_still_returns_what_was_booked(self):
        self.fail_at = 3
        code, res = agg.generator_create(self._req(count=4))
        self.assertEqual(code, 201)
        self.assertEqual(len(res["generators"]), 2)
        self.assertIn("booked 2 of 4", res["error"])
        self.assertEqual(len(self.posted), 3)

    def test_a_first_failure_is_the_error(self):
        self.fail_at = 1
        code, res = agg.generator_create(self._req(count=2))
        self.assertEqual(code, 500)
        self.assertEqual(res["error"], "apiserver said no")

    def test_refuses_a_count_outside_the_bound(self):
        for count in (0, agg._GEN_MAX_COPIES + 1, True, "2"):
            code, res = agg.generator_create(self._req(count=count))
            self.assertEqual(code, 400, count)
            self.assertIn("count must be between 1 and", res["error"])
        self.assertEqual(self.posted, [])

    def test_pins_the_writer_to_the_named_node(self):
        agg.generator_create(self._req(node=" worker-3 "))
        affinity = self.posted[0]["spec"]["parameters"]["affinity"]
        term = affinity["nodeAffinity"]["requiredDuringSchedulingIgnoredDuringExecution"][
            "nodeSelectorTerms"][0]
        self.assertEqual(term["matchFields"],
                         [{"key": "metadata.name", "operator": "In", "values": ["worker-3"]}])
        # By name, not by a hostname label that need not match it.
        self.assertNotIn("nodeSelector", self.posted[0]["spec"]["parameters"])

    def test_leaves_placement_alone_without_a_node(self):
        agg.generator_create(self._req())
        self.assertNotIn("affinity", self.posted[0]["spec"]["parameters"])

    def test_the_row_reports_the_pinned_node(self):
        _, res = agg.generator_create(self._req(node="worker-3"))
        self.assertEqual(res["generators"][0]["node"], "worker-3")
        _, res = agg.generator_create(self._req())
        self.assertIsNone(res["generators"][0]["node"])

    def test_refuses_a_name_no_node_can_carry(self):
        for node in ("Worker_1", "-lead", "a" * 254, "x;rm -rf /", 5, 0, False, []):
            code, res = agg.generator_create(self._req(node=node))
            self.assertEqual(code, 400, node)
            self.assertIn("node must be a Kubernetes node name", res["error"])
        self.assertEqual(self.posted, [])

    def test_the_listing_no_longer_reports_a_cap(self):
        with mock.patch.object(agg, "_gen_list", lambda: ([], [], [], None)):
            res = agg.generators()
        self.assertNotIn("max", res)
        self.assertEqual(res["maxCopies"], agg._GEN_MAX_COPIES)


class GeneratorReaders(unittest.TestCase):
    """Readers of a generator's flows: claims of READER_CLASS that hold every
    flow the generator produces open on a node, which is what mirrors them
    there. They are found, listed and released through the generator."""

    GEN = "generator-bars-ab12"
    VIDEO = "3f2c8a1e-1111-4222-8333-444455556666"
    AUDIO = "9b1d0000-2222-4333-8444-555566667777"
    END = "2026-10-20T12:00:00Z"

    def _generator(self, **labels):
        return {
            "metadata": {"name": self.GEN, "labels": labels or {
                agg._GEN_LABEL_MANAGED: agg.GEN_MANAGER,
                agg._GEN_LABEL_COMPONENT: agg._GEN_COMPONENT}},
            "spec": {"booking": {"jobRef": "qutil/generators", "window": {"end": self.END}},
                     "parameters": {"flow": {
                         "video_output": {"enabled": True, "id": self.VIDEO},
                         "audio_output": {"enabled": True, "id": self.AUDIO}}}},
        }

    def setUp(self):
        self.posted = []
        self.deleted = []
        self.claims = {self.GEN: self._generator()}
        self.fail_at = None

        def k8s_json(path, method="GET", body=None):
            if method == "DELETE":
                self.deleted.append(path.rsplit("/", 1)[-1])
                return 200, {}
            self.posted.append(body)
            if self.fail_at is not None and len(self.posted) == self.fail_at:
                return 500, {"error": "apiserver said no"}
            return 201, body

        def safe_k8s(path):
            if "labelSelector=" in path:
                selector = urllib.parse.unquote(path.split("labelSelector=", 1)[1])
                want = dict(kv.split("=", 1) for kv in selector.split(","))
                return {"items": [c for c in self.claims.values()
                                  if all((c["metadata"].get("labels") or {}).get(k) == v
                                         for k, v in want.items())]}
            name = path.rsplit("/", 1)[-1]
            return self.claims.get(name) or {"_error": "404"}

        patches = [
            mock.patch.object(agg, "GEN_ENABLED", True),
            mock.patch.object(agg, "_flow_ids_in_use", lambda *a: ({}, None)),
            mock.patch.object(agg, "k8s_json", k8s_json),
            mock.patch.object(agg, "safe_k8s", safe_k8s),
            mock.patch.object(agg, "snapshot_drop", lambda *a, **k: None),
            mock.patch.object(agg, "_mtx", MtxRecorder()),
        ]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)

    def test_a_reader_reads_every_flow_of_its_generator(self):
        code, res = agg.reader_create(self.GEN, {"count": 1})
        self.assertEqual(code, 201)
        params = self.posted[0]["spec"]["parameters"]
        self.assertEqual(params["flows"], [self.VIDEO, self.AUDIO])
        self.assertEqual(self.posted[0]["spec"]["className"], agg.READER_CLASS)

    def test_a_reader_expires_with_its_generator(self):
        agg.reader_create(self.GEN, {"count": 1})
        self.assertEqual(self.posted[0]["spec"]["booking"]["window"], {"end": self.END})

    def test_readers_carry_the_generator_and_are_named_under_it(self):
        _, res = agg.reader_create(self.GEN, {"count": 2})
        names = [r["name"] for r in res["readers"]]
        self.assertEqual(len(set(names)), 2)
        for body in self.posted:
            self.assertTrue(body["metadata"]["name"].startswith(self.GEN + "-r"))
            self.assertEqual(body["metadata"]["labels"][agg._READER_LABEL_GENERATOR], self.GEN)
            self.assertEqual(body["metadata"]["labels"][agg._GEN_LABEL_COMPONENT], "reader")

    def test_pins_the_reader_and_picks_the_provider(self):
        _, res = agg.reader_create(self.GEN, {"count": 1, "node": "worker-7", "provider": "tcp"})
        params = self.posted[0]["spec"]["parameters"]
        self.assertEqual(params["receiver"], {"provider": "tcp"})
        term = params["affinity"]["nodeAffinity"]["requiredDuringSchedulingIgnoredDuringExecution"][
            "nodeSelectorTerms"][0]["matchFields"][0]
        self.assertEqual(term["values"], ["worker-7"])
        self.assertEqual(res["readers"][0]["node"], "worker-7")
        self.assertEqual(res["readers"][0]["provider"], "tcp")

    def test_refuses_a_provider_the_receiver_does_not_know(self):
        code, res = agg.reader_create(self.GEN, {"count": 1, "provider": "carrier-pigeon"})
        self.assertEqual(code, 400)
        self.assertIn("provider must be one of", res["error"])
        self.assertEqual(self.posted, [])

    def test_will_not_read_a_claim_the_page_did_not_book(self):
        self.claims[self.GEN] = self._generator(**{agg._GEN_LABEL_MANAGED: "Helm"})
        code, _ = agg.reader_create(self.GEN, {"count": 1})
        self.assertEqual(code, 404)
        self.assertEqual(self.posted, [])

    def test_the_booking_form_books_readers_of_every_copy(self):
        req = {"label": "Bars", "ttl": "1h", "count": 2, "node": "",
               "readers": {"count": 2, "node": "worker-7", "provider": "auto"},
               "video": {"enabled": True, "id": self.VIDEO, "pattern": "smpte",
                         "overlayText": "", "frameWidth": 1296, "frameHeight": 720,
                         "grainRate": {"numerator": 30000, "denominator": 1001}},
               "audio": {"enabled": False, "id": self.AUDIO, "sampleRate": 48000,
                         "channelCount": 2}}
        code, res = agg.generator_create(req)
        self.assertEqual(code, 201)
        self.assertEqual([len(g["readers"]) for g in res["generators"]], [2, 2])
        writers = [b for b in self.posted if b["spec"]["className"] == agg.GEN_CLASS]
        readers = [b for b in self.posted if b["spec"]["className"] == agg.READER_CLASS]
        self.assertEqual(len(writers), 2)
        # Each reader reads the flow of the copy it belongs to, not the first one.
        for reader in readers:
            gen = reader["metadata"]["labels"][agg._READER_LABEL_GENERATOR]
            writer = next(w for w in writers if w["metadata"]["name"] == gen)
            self.assertEqual(reader["spec"]["parameters"]["flows"],
                             [writer["spec"]["parameters"]["flow"]["video_output"]["id"]])

    def test_zero_readers_on_the_form_books_none(self):
        req = {"label": "Bars", "ttl": "1h", "count": 1, "node": "",
               "readers": {"count": 0},
               "video": {"enabled": True, "id": self.VIDEO, "pattern": "smpte",
                         "overlayText": "", "frameWidth": 1296, "frameHeight": 720,
                         "grainRate": {"numerator": 30000, "denominator": 1001}},
               "audio": {"enabled": False}}
        code, res = agg.generator_create(req)
        self.assertEqual(code, 201)
        self.assertEqual(len(self.posted), 1)

    def test_deleting_a_generator_releases_its_readers_only(self):
        _, res = agg.reader_create(self.GEN, {"count": 2})
        for body in self.posted:
            self.claims[body["metadata"]["name"]] = body
        other = dict(self.posted[0], metadata=dict(self.posted[0]["metadata"],
                     name="generator-other-cd34-r0001",
                     labels=dict(self.posted[0]["metadata"]["labels"],
                                 **{agg._READER_LABEL_GENERATOR: "generator-other-cd34"})))
        self.claims[other["metadata"]["name"]] = other
        code, _ = agg.generator_delete(self.GEN)
        self.assertEqual(code, 200)
        self.assertEqual(sorted(self.deleted),
                         sorted([self.GEN] + [r["name"] for r in res["readers"]]))

    def test_a_reader_is_deleted_only_if_the_page_booked_it(self):
        _, res = agg.reader_create(self.GEN, {"count": 1})
        name = res["readers"][0]["name"]
        self.claims[name] = self.posted[0]
        code, _ = agg.reader_delete(name)
        self.assertEqual((code, self.deleted), (200, [name]))
        # The generator itself is not a reader, so this path cannot release it.
        code, _ = agg.reader_delete(self.GEN)
        self.assertEqual(code, 403)

    def test_the_listing_nests_readers_under_their_generator(self):
        _, res = agg.reader_create(self.GEN, {"count": 1})
        self.claims[res["readers"][0]["name"]] = self.posted[0]
        rows, _, orphans, err = agg._gen_list()
        self.assertIsNone(err)
        self.assertEqual([r["name"] for r in rows[0]["readers"]], [res["readers"][0]["name"]])
        self.assertEqual(orphans, [])

    def test_readers_of_a_vanished_generator_are_listed_as_orphans(self):
        _, res = agg.reader_create(self.GEN, {"count": 1})
        self.claims[res["readers"][0]["name"]] = self.posted[0]
        del self.claims[self.GEN]
        rows, standalone, orphans, _ = agg._gen_list()
        self.assertEqual(standalone, [])
        self.assertEqual(rows, [])
        self.assertEqual([r["name"] for r in orphans], [res["readers"][0]["name"]])

    def test_a_failed_reader_after_others_returns_what_was_booked(self):
        self.fail_at = 3
        code, res = agg.reader_create(self.GEN, {"count": 4})
        self.assertEqual(code, 201)
        self.assertEqual(len(res["readers"]), 2)
        self.assertIn("booked 2 of 4", res["error"])

    def test_a_reader_failure_on_the_form_says_how_far_the_booking_got(self):
        self.fail_at = 2
        req = {"label": "Bars", "ttl": "1h", "count": 3, "node": "",
               "readers": {"count": 1},
               "video": {"enabled": True, "id": self.VIDEO, "pattern": "smpte",
                         "overlayText": "", "frameWidth": 1296, "frameHeight": 720,
                         "grainRate": {"numerator": 30000, "denominator": 1001}},
               "audio": {"enabled": False}}
        code, res = agg.generator_create(req)
        self.assertEqual(code, 201)
        self.assertIn("booked 1 of 3", res["error"])

    def test_reader_names_stay_inside_a_label_value_and_the_prefix(self):
        long_gen = agg.GEN_PREFIX + "a" * 20 + "-ffff"
        self.claims[long_gen] = dict(self._generator(), metadata=dict(
            self._generator()["metadata"], name=long_gen))
        _, res = agg.reader_create(long_gen, {"count": 1})
        name = res["readers"][0]["name"]
        self.assertLessEqual(len(name), 63)
        self.assertTrue(name.startswith(agg.GEN_PREFIX))

    def test_reader_delete_refuses_a_chart_claim_and_a_foreign_name(self):
        self.claims["generator-bars-ab12-r0001"] = {
            "metadata": {"name": "generator-bars-ab12-r0001",
                         "labels": {agg._GEN_LABEL_MANAGED: "Helm",
                                    agg._GEN_LABEL_COMPONENT: "reader"}}}
        self.assertEqual(agg.reader_delete("generator-bars-ab12-r0001")[0], 403)
        self.assertEqual(agg.reader_delete("writer-mxl-1")[0], 400)
        self.assertEqual(self.deleted, [])

    def test_no_readers_for_a_generator_on_its_way_out(self):
        self.claims[self.GEN]["metadata"]["deletionTimestamp"] = "2026-10-19T12:00:00Z"
        code, _ = agg.reader_create(self.GEN, {"count": 1})
        self.assertEqual(code, 409)
        self.assertEqual(self.posted, [])

    def test_a_reader_left_behind_by_a_delete_is_reported(self):
        _, res = agg.reader_create(self.GEN, {"count": 1})
        reader = res["readers"][0]["name"]
        self.claims[reader] = self.posted[0]
        real = agg.k8s_json

        def refuse_reader(path, method="GET", body=None):
            if method == "DELETE" and path.endswith(reader):
                return 500, {"error": "apiserver said no"}
            return real(path, method, body)

        with mock.patch.object(agg, "k8s_json", refuse_reader):
            code, out = agg.generator_delete(self.GEN)
        self.assertEqual(code, 200)
        self.assertIn(reader, out["error"])


class FlowReaders(unittest.TestCase):
    """Readers of flows chosen by id, whoever writes them: a chart writer, an
    SRT ingest or a generator. They belong to no generator, so they carry no
    generator label, expire on their own and are listed on their own."""

    A = "d4d00000-0000-4000-8000-000000000001"
    B = "aea7b9e9-1e5b-4333-9ac4-8689053a77de"

    def setUp(self):
        self.posted = []
        self.claims = {}
        self.known = {self.A: "claim writer-mxl-1", self.B: "a flow the operator already knows"}

        def k8s_json(path, method="GET", body=None):
            self.posted.append(body)
            return 201, body

        def safe_k8s(path):
            if "labelSelector=" in path:
                selector = urllib.parse.unquote(path.split("labelSelector=", 1)[1])
                want = dict(kv.split("=", 1) for kv in selector.split(","))
                return {"items": [c for c in self.claims.values()
                                  if all((c["metadata"].get("labels") or {}).get(k) == v
                                         for k, v in want.items())]}
            return self.claims.get(path.rsplit("/", 1)[-1]) or {"_error": "404"}

        patches = [
            mock.patch.object(agg, "GEN_ENABLED", True),
            mock.patch.object(agg, "_flow_ids_in_use", lambda *a: (self.known, None)),
            mock.patch.object(agg, "redundancy_sets", lambda: ([], None)),
            mock.patch.object(agg, "k8s_json", k8s_json),
            mock.patch.object(agg, "safe_k8s", safe_k8s),
            mock.patch.object(agg, "snapshot_drop", lambda *a, **k: None),
        ]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)

    def test_reads_exactly_the_chosen_flows(self):
        code, res = agg.flow_readers_create({"flows": [self.A, self.B], "count": 1})
        self.assertEqual(code, 201)
        self.assertEqual(self.posted[0]["spec"]["parameters"]["flows"], [self.A, self.B])
        self.assertNotIn(agg._READER_LABEL_GENERATOR, self.posted[0]["metadata"]["labels"])

    def test_names_fit_a_release_and_the_delete_guard(self):
        _, res = agg.flow_readers_create({"flows": [self.A], "count": 2,
                                          "label": "a very long label for the readers"})
        names = [b["metadata"]["name"] for b in self.posted]
        self.assertEqual(len(set(names)), 2)
        for name in names:
            self.assertTrue(name.startswith(agg.GEN_PREFIX + "r-"))
            self.assertLessEqual(len(name), 53)

    def test_refuses_a_name_helm_would_not_take_as_a_release(self):
        with mock.patch.object(agg, "GEN_PREFIX", "p" * 30 + "-"):
            code, res = agg.flow_readers_create({"flows": [self.A], "count": 1,
                                                 "label": "x" * 20})
        self.assertEqual(code, 502)
        self.assertIn("does not make a usable reader name", res["error"])
        self.assertEqual(self.posted, [])

    def test_refuses_a_label_or_expiry_that_is_not_text(self):
        for body, message in (({"label": 5}, "label must be text"),
                              ({"ttl": ["1h"]}, "expiry must be one of 1h, 8h, 24h, none")):
            code, res = agg.flow_readers_create(dict({"flows": [self.A], "count": 1}, **body))
            self.assertEqual((code, res["error"]), (400, message))

    def test_expires_on_its_own(self):
        agg.flow_readers_create({"flows": [self.A], "count": 1, "ttl": "8h"})
        self.assertIn("end", self.posted[0]["spec"]["booking"]["window"])
        self.posted.clear()
        agg.flow_readers_create({"flows": [self.A], "count": 1, "ttl": "none"})
        self.assertNotIn("window", self.posted[0]["spec"]["booking"])

    def test_refuses_a_flow_the_cluster_does_not_know(self):
        unknown = "11111111-1111-4111-8111-111111111111"
        code, res = agg.flow_readers_create({"flows": [self.A, unknown], "count": 1})
        self.assertEqual(code, 404)
        self.assertIn(unknown, res["error"])
        self.assertEqual(self.posted, [])

    def test_fails_closed_when_the_flows_cannot_be_listed(self):
        with mock.patch.object(agg, "_flow_ids_in_use", lambda *a: (None, "forbidden")):
            code, _ = agg.flow_readers_create({"flows": [self.A], "count": 1})
        self.assertEqual(code, 503)
        self.assertEqual(self.posted, [])

    def test_refuses_what_is_not_a_set_of_flow_ids(self):
        for flows, message in (([], "choose between 1 and 16 flows"),
                               ([self.A.upper()], "every flow id must be a full lowercase UUID"),
                               ([self.A, self.A], "a flow is chosen twice")):
            code, res = agg.flow_readers_create({"flows": flows, "count": 1})
            self.assertEqual((code, res["error"]), (400, message))
        self.assertEqual(self.posted, [])

    def test_listed_apart_from_generators_and_orphans(self):
        _, res = agg.flow_readers_create({"flows": [self.A], "count": 1})
        self.claims[res["readers"][0]["name"]] = self.posted[0]
        rows, standalone, orphans, err = agg._gen_list()
        self.assertEqual((rows, orphans, err), ([], [], None))
        self.assertEqual([r["name"] for r in standalone], [res["readers"][0]["name"]])

    def test_released_through_the_reader_delete(self):
        _, res = agg.flow_readers_create({"flows": [self.A], "count": 1})
        name = res["readers"][0]["name"]
        self.claims[name] = self.posted[0]
        with mock.patch.object(agg, "k8s_json", lambda *a, **k: (200, {})):
            self.assertEqual(agg.reader_delete(name)[0], 200)


class RedundancySets(unittest.TestCase):
    """MxlFlowRedundancySets: one output flow served from several members.

    The output has no MxlFlow. The gateway merges it on each node a reader
    wants it on, so the set and the members' MxlFlows are all there is to know
    it by.
    """

    A1 = "5fd00000-0000-4000-8000-0000000000a1"
    B1 = "5fd00000-0000-4000-8000-0000000000b1"
    C1 = "5fd00000-0000-4000-8000-0000000000c1"
    # The real listing, held before setUp patches it out.
    LIST = staticmethod(agg.redundancy_sets)

    @classmethod
    def rs(cls, name="p-show.video", members=(A1, B1), output=C1, domain=None,
           conditions=None):
        def ref(flow_id):
            return {"flowID": flow_id, **({"domain": domain} if domain else {})}

        return {
            "metadata": {"name": name, "generation": 2},
            "spec": {"members": [ref(m) for m in members], "output": ref(output),
                     "granularity": "Grain", "preference": "Ordered",
                     "skewBudget": "40ms"},
            "status": {"nodes": ["worker-1"], "observedGeneration": 2,
                       "conditions": conditions or [
                {"type": "Valid", "status": "True", "reason": "MembersAligned",
                 "message": "members agree in format, rate and geometry",
                 "observedGeneration": 2},
                {"type": "MembersReady", "status": "False", "reason": "MemberMissing",
                 "message": f"member {cls.A1} has no MxlFlow", "observedGeneration": 1},
            ]},
        }

    def setUp(self):
        self.sets = [self.rs()]
        self.flows = [video_flow(self.B1, 50)]
        patches = [
            mock.patch.object(agg, "redundancy_sets", lambda: (self.sets, None)),
            mock.patch.object(agg, "safe_k8s", self.safe_k8s),
            mock.patch.object(agg, "origin_leases", lambda *a: {}),
        ]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)

    def safe_k8s(self, path):
        if path.endswith("/mxlflows"):
            return {"items": self.flows}
        return {"items": []}

    def test_lists_each_set_with_its_state_members_and_output(self):
        res = agg.operator_flows()
        self.assertEqual([f["id"] for f in res["flows"]], [self.B1])
        self.assertIsNone(res["setsError"])
        (row,) = res["sets"]
        self.assertEqual(row["name"], "p-show.video")
        self.assertEqual(row["members"], [self.A1, self.B1])
        self.assertEqual(row["nodes"], ["worker-1"])
        self.assertEqual((row["valid"]["status"], row["membersReady"]["status"]),
                         ("True", "False"))
        self.assertEqual(row["membersReady"]["message"], f"member {self.A1} has no MxlFlow")
        self.assertEqual(row["output"]["id"], self.C1)

    def test_marks_a_flow_outside_the_primary_domain(self):
        """The page cannot preview such a flow and has to know which it is."""
        other = video_flow("studio-x." + self.A1, 50)
        other["spec"]["domain"] = "studio-x"
        self.flows.append(other)
        rows = {f["id"]: f for f in agg.operator_flows()["flows"]}
        self.assertIsNone(rows[self.B1]["domain"])
        self.assertEqual(rows["studio-x." + self.A1]["domain"], "studio-x")
        self.assertTrue(rows[self.B1]["domainPreview"])
        self.assertFalse(rows["studio-x." + self.A1]["domainPreview"])
        with mock.patch.object(agg, "PREVIEW_DOMAINS", frozenset({"studio-x"})):
            rows = {f["id"]: f for f in agg.operator_flows()["flows"]}
        self.assertTrue(rows["studio-x." + self.A1]["domainPreview"],
                        "a flow in a domain the media server mounts previews")

    def test_carries_the_generation_each_condition_was_written_for(self):
        """A condition older than the spec says nothing about it; the page shows
        it as unknown, and needs both numbers to tell."""
        row = agg.operator_flows()["sets"][0]
        self.assertEqual((row["generation"], row["observedGeneration"]), (2, 2))
        self.assertEqual(row["valid"]["observedGeneration"], 2)
        self.assertEqual(row["membersReady"]["observedGeneration"], 1)

    def test_the_output_is_described_by_the_first_member_with_a_flow(self):
        """A1 has no MxlFlow, so B1 describes the output."""
        out = agg.operator_flows()["sets"][0]["output"]
        self.assertEqual((out["format"], out["resolution"], out["rate"]),
                         ("video", "1920x1080", "50/1"))
        self.assertIsNone(out["grouphint"])
        self.assertEqual(out["locations"], [{"node": "worker-1", "phase": "Wanted"}])

    def test_an_output_no_member_describes_says_nothing_about_its_media(self):
        self.flows = []
        out = agg.operator_flows()["sets"][0]["output"]
        self.assertIsNone(out["format"])

    def test_names_flows_in_another_domain_as_mxl_k8s_does(self):
        """<domain>.<id>, the MxlFlow name of a flow outside the primary
        domain. The operator refuses members outside the output's domain, so
        members and output share one."""
        self.sets = [self.rs(domain="studio")]
        self.flows = [video_flow("studio." + self.B1, 50), video_flow(self.A1, 25)]
        row = agg.operator_flows()["sets"][0]
        self.assertEqual(row["domain"], "studio")
        self.assertEqual(row["members"], ["studio." + self.A1, "studio." + self.B1])
        self.assertEqual(row["output"]["id"], "studio." + self.C1)
        # The primary-domain A1 is another flow; studio.B1 describes the output.
        self.assertEqual(row["output"]["rate"], "50/1")
        used, _ = agg._flow_ids_in_use()
        self.assertIn("studio." + self.C1, used)
        self.assertNotIn(self.C1, used)

    def test_a_cluster_without_the_resource_has_no_sets(self):
        """An mxl-k8s older than the CRD, or one installed with its CRDs
        skipped, has the API answer 404 for the resource: no sets, not a
        failure. Anything else is one."""
        def missing(path):
            raise urllib.error.HTTPError(path, 404, "Not Found", {}, io.BytesIO())

        def forbidden(path):
            raise urllib.error.HTTPError(path, 403, "Forbidden", {}, io.BytesIO())

        with mock.patch.object(agg, "k8s", missing):
            self.assertEqual(self.LIST(), ([], None))
        with mock.patch.object(agg, "k8s", forbidden):
            items, err = self.LIST()
        self.assertIsNone(items)
        self.assertIn("403", err)

    def test_a_listing_failure_is_reported_beside_the_flows(self):
        with mock.patch.object(agg, "redundancy_sets", lambda: (None, "forbidden")):
            res = agg.operator_flows()
        self.assertEqual((res["sets"], res["setsError"]), ([], "forbidden"))

    def test_the_output_previews_though_it_has_no_mxlflow(self):
        mtx = MtxRecorder()
        with mock.patch.object(agg, "_mtx", mtx), mock.patch.object(agg, "_idle_since", {}):
            code, res = agg.preview_add(self.C1)
        self.assertEqual(code, 200, res)
        self.assertEqual(mtx.added()["source"], f"mxl://{agg.MXL_DOMAIN}/{self.C1}")

    def test_an_output_nothing_describes_is_not_previewed(self):
        """Without a member's MxlFlow nothing says what the output carries."""
        self.flows = []
        mtx = MtxRecorder()
        with mock.patch.object(agg, "_mtx", mtx):
            code, _ = agg.preview_add(self.C1)
        self.assertEqual(code, 404)
        self.assertIsNone(mtx.added())

    def test_an_output_in_another_domain_is_not_previewed(self):
        """The media server reads the primary domain only."""
        self.sets = [self.rs(domain="studio")]
        self.flows = [video_flow("studio." + self.B1, 50)]
        mtx = MtxRecorder()
        with mock.patch.object(agg, "_mtx", mtx):
            code, _ = agg.preview_add(self.C1)
        self.assertEqual(code, 404)
        self.assertIsNone(mtx.added())

    def test_a_preview_404_says_when_the_sets_could_not_be_read(self):
        """Then the flow may be an output nobody could look up."""
        mtx = MtxRecorder()
        with mock.patch.object(agg, "redundancy_sets", lambda: (None, "forbidden")), \
                mock.patch.object(agg, "_mtx", mtx):
            code, res = agg.preview_add(self.C1)
        self.assertEqual((code, res["error"]), (404, "flow not known to the operator (forbidden)"))

    def test_the_output_id_is_taken(self):
        """A writer on the output's id would leave the set invalid, and a
        reader of it is a reader of a flow that exists."""
        used, err = agg._flow_ids_in_use()
        self.assertIsNone(err)
        self.assertEqual(used[self.C1], "redundancy set p-show.video")

    def test_the_flow_ids_fail_closed_when_the_sets_cannot_be_listed(self):
        with mock.patch.object(agg, "redundancy_sets", lambda: (None, "forbidden")):
            self.assertEqual(agg._flow_ids_in_use(), (None, "forbidden"))


class RedundancySetReaders(unittest.TestCase):
    """Readers booked against a set: its output, its members, or both."""

    A1 = RedundancySets.A1
    C1 = RedundancySets.C1

    def setUp(self):
        self.posted = []
        self.listings = 0

        def k8s_json(path, method="GET", body=None):
            self.posted.append(body)
            return 201, body

        def safe_k8s(path):
            if path.endswith("/mxlflows"):
                return {"items": [video_flow(self.A1)]}
            return {"items": []}

        def sets():
            self.listings += 1
            return (self.sets, None) if self.sets is not None else (None, "forbidden")

        self.sets = [RedundancySets.rs(members=(self.A1, RedundancySets.B1))]
        patches = [
            mock.patch.object(agg, "GEN_ENABLED", True),
            mock.patch.object(agg, "safe_k8s", safe_k8s),
            mock.patch.object(agg, "redundancy_sets", sets),
            mock.patch.object(agg, "k8s_json", k8s_json),
            mock.patch.object(agg, "snapshot_drop", lambda *a, **k: None),
        ]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)

    def receiver(self):
        return self.posted[0]["spec"]["parameters"]["receiver"]

    def test_a_reader_of_the_output_books_no_receiver(self):
        """A receiver binds only to a flow with an MxlFlow and an Origin, which
        an output never has, so it would sit Pending for the whole booking."""
        code, _ = agg.flow_readers_create({"flows": [self.C1, self.A1], "count": 1})
        self.assertEqual(code, 201)
        self.assertEqual(self.posted[0]["spec"]["parameters"]["flows"], [self.C1, self.A1])
        self.assertIs(self.receiver()["enabled"], False)

    def test_a_reader_of_members_alone_keeps_its_receivers(self):
        agg.flow_readers_create({"flows": [self.A1], "count": 1, "provider": "tcp"})
        self.assertEqual(self.receiver(), {"provider": "tcp"})

    def test_lists_the_sets_once_per_booking(self):
        agg.flow_readers_create({"flows": [self.C1], "count": 1})
        self.assertEqual(self.listings, 1)

    def test_refuses_an_output_in_another_domain(self):
        """A reader reads the primary domain, and a bare id names a flow there,
        so the id of an output in another domain names nothing it can read."""
        self.sets = [RedundancySets.rs(domain="studio")]
        code, res = agg.flow_readers_create({"flows": [self.C1], "count": 1})
        self.assertEqual(code, 404)
        self.assertIn(self.C1, res["error"])
        self.assertEqual(self.posted, [])

    def test_fails_closed_when_the_sets_cannot_be_listed(self):
        self.sets = None
        code, _ = agg.flow_readers_create({"flows": [self.A1], "count": 1})
        self.assertEqual(code, 503)
        self.assertEqual(self.posted, [])


class MirrorGrainAge(unittest.TestCase):
    """grainAge follows the target heartbeat Lease: a Ready mirror's
    status.lastGrainAt only moves on phase transitions, so on its own it
    reports a healthy transfer as hours stale."""

    FLOW = "d4d00000-0000-4000-8000-000000000002"

    @staticmethod
    def stamp(age_s):
        t = agg.datetime.now(agg.timezone.utc) - agg.timedelta(seconds=age_s)
        return t.strftime("%Y-%m-%dT%H:%M:%S.%fZ")

    def mirror(self, last_grain_age=None):
        status = {"phase": "Ready"}
        if last_grain_age is not None:
            status["lastGrainAt"] = self.stamp(last_grain_age)
        return {"metadata": {"name": "m1", "namespace": "p-a"},
                "spec": {"flowID": self.FLOW, "sourceNode": "n1", "targetNode": "n2"},
                "status": status}

    def lease(self, side, age_s, mirror="p-a/m1"):
        return {"metadata": {"labels": {agg.MIRROR_SIDE_LABEL: side},
                             "annotations": {agg.MIRROR_ANNOTATION: mirror}},
                "spec": {"renewTime": self.stamp(age_s)}}

    def grain_age(self, mirror, leases):
        paths = []

        def safe_k8s(path):
            paths.append(path)
            return {"items": leases}

        with mock.patch.object(agg, "safe_k8s", safe_k8s):
            heartbeats = agg.mirror_heartbeats()
            self.assertEqual(len(paths), 1)
            self.assertNotIn("labelSelector", paths[0])
        fl = video_flow(self.FLOW)
        out = agg.flow_detail(fl, fl["spec"]["definition"], self.FLOW, [], [mirror], heartbeats)
        return out["mirrors"][0]["grainAge"], paths

    def test_target_lease_newer_than_status_wins(self):
        age, paths = self.grain_age(self.mirror(last_grain_age=7200), [self.lease("target", 3)])
        self.assertLessEqual(age, 4)

    def test_status_newer_than_lease_wins(self):
        age, _ = self.grain_age(self.mirror(last_grain_age=2), [self.lease("target", 60)])
        self.assertLessEqual(age, 3)

    def test_status_alone_without_leases(self):
        age, _ = self.grain_age(self.mirror(last_grain_age=90), [])
        self.assertGreaterEqual(age, 90)
        age, _ = self.grain_age(self.mirror(), [])
        self.assertIsNone(age)

    def test_source_lease_and_other_mirrors_do_not_count(self):
        # The source side renews on transfers, not on committed grains, and a
        # Lease of another mirror says nothing about this one.
        leases = [self.lease("source", 1), self.lease("target", 1, "p-b/other")]
        age, _ = self.grain_age(self.mirror(last_grain_age=600), leases)
        self.assertGreaterEqual(age, 600)

    def test_one_lease_list_serves_origin_and_heartbeats(self):
        calls = []

        def safe_k8s(path):
            calls.append(path)
            return {"items": [self.lease("target", 3)]}

        with mock.patch.object(agg, "safe_k8s", safe_k8s):
            res = agg.list_leases()
            agg.origin_leases(res)
            heartbeats = agg.mirror_heartbeats(res)
        self.assertEqual(len(calls), 1)
        self.assertEqual(list(heartbeats), [("p-a/m1", "target")])

    def test_unreadable_leases_are_flagged_on_each_mirror(self):
        # Without the flag a failed list is indistinguishable from a mirror
        # whose grain age really is hours.
        with mock.patch.object(agg, "safe_k8s", lambda path: {"_error": "forbidden"}):
            self.assertIsNone(agg.mirror_heartbeats())
        fl = video_flow(self.FLOW)
        for heartbeats, flagged in ((None, True), ({}, False)):
            out = agg.flow_detail(fl, fl["spec"]["definition"], self.FLOW, [],
                                  [self.mirror(5)], heartbeats)
            self.assertEqual(out["mirrors"][0]["heartbeatsUnreadable"], flagged)


class ReaderDelivering(unittest.TestCase):
    """A reader's workload is ready once it serves, flows or not, so delivery
    is read from the endpoint its claim publishes."""

    def _claim(self, ready=True, url="http://r.ns:9102/delivering"):
        endpoints = [{"name": "metrics", "url": "http://r.ns:9102/metrics"}]
        if url:
            endpoints.append({"name": "delivering", "url": url})
        return {"status": {"handle": {"ready": ready, "endpoints": endpoints}}}

    def _answer(self, code):
        def open_(url, timeout=None):
            self.asked = url
            if code == 200:
                return mock.MagicMock(__enter__=lambda s: mock.Mock(status=200),
                                      __exit__=lambda *a: False)
            raise urllib.error.HTTPError(url, code, "", {}, None)
        return mock.patch.object(agg._probe_opener, "open", open_)

    def test_200_is_delivering(self):
        with self._answer(200):
            self.assertIs(agg._reader_delivering(self._claim()), True)
        self.assertEqual(self.asked, "http://r.ns:9102/delivering")

    def test_503_is_not_delivering(self):
        with self._answer(503):
            self.assertIs(agg._reader_delivering(self._claim()), False)

    def test_unknown_until_the_handle_is_ready_or_published(self):
        with self._answer(200):
            self.assertIsNone(agg._reader_delivering(self._claim(ready=False)))
            self.assertIsNone(agg._reader_delivering(self._claim(url=None)))


class RingLinks(unittest.TestCase):
    """A writer's or reader's ring page is linked only while it is up: the
    claim live and ready, the page routed, and its /healthz answering."""

    GEN = "generator-bars-ab12"
    READER = "generator-r-flow-00aa"
    EXTERNAL = "https://ring-generator-bars-ab12.example.test/"
    READER_EXTERNAL = "https://ring-generator-r-flow-00aa.example.test/"

    def _claim(self, name, component, external=EXTERNAL, ready=True, phase="Bound",
               end=None, deleting=False, url=None):
        ring = {"name": "ring", "url": url or f"http://{name}.ns:9102/", "api": "html"}
        if external:
            ring["externalUrl"] = external
        claim = {
            "metadata": {"name": name, "labels": {
                agg._GEN_LABEL_MANAGED: agg.GEN_MANAGER,
                agg._GEN_LABEL_COMPONENT: component}},
            "spec": {"booking": {"jobRef": "qutil/generators"}, "parameters": {}},
            "status": {"phase": phase, "handle": {"ready": ready, "endpoints": [ring]}},
        }
        if end:
            claim["spec"]["booking"]["window"] = {"end": end}
        if deleting:
            claim["metadata"]["deletionTimestamp"] = "2026-10-19T12:00:00Z"
        return claim

    def setUp(self):
        self.claims = {}
        self.probed = []
        self.answer = 200
        self.release = threading.Event()
        self.release.set()

        def safe_k8s(path):
            selector = urllib.parse.unquote(path.split("labelSelector=", 1)[1])
            want = dict(kv.split("=", 1) for kv in selector.split(","))
            return {"items": [c for c in self.claims.values()
                              if all(c["metadata"]["labels"].get(k) == v
                                     for k, v in want.items())]}

        def open_(url, timeout=None):
            if url.endswith("/delivering"):
                raise urllib.error.URLError("not under test")
            self.probed.append(url)
            self.release.wait(5)
            if self.answer is None:
                raise urllib.error.URLError("timed out")
            if self.answer >= 400:
                raise urllib.error.HTTPError(url, self.answer, "", {}, None)
            return mock.MagicMock(__enter__=lambda s: mock.Mock(status=self.answer),
                                  __exit__=lambda *a: False)

        patches = [
            mock.patch.object(agg, "safe_k8s", safe_k8s),
            mock.patch.object(agg._probe_opener, "open", open_),
            mock.patch.object(agg, "_ring_cache", {}),
            mock.patch.object(agg, "_ring_inflight", set()),
            mock.patch.object(agg, "_ring_listed", set()),
        ]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)
        self.addCleanup(self.release.set)

    def _book(self, **kw):
        """A generator and a reader of chosen flows, both shaped by kw; the
        reader's route and url are its own unless kw names them."""
        self.claims[self.GEN] = self._claim(self.GEN, agg._GEN_COMPONENT, **kw)
        kw.setdefault("external", self.READER_EXTERNAL)
        kw.pop("url", None)
        self.claims[self.READER] = self._claim(self.READER, agg._READER_COMPONENT, **kw)

    def _settle(self):
        """Wait out the background refreshes a listing started."""
        deadline = time.monotonic() + 5
        while agg._ring_inflight and time.monotonic() < deadline:
            time.sleep(0.005)
        self.assertFalse(agg._ring_inflight)

    def _links(self):
        rows, standalone, _, err = agg._gen_list()
        self.assertIsNone(err)
        return rows[0]["ringUrl"], standalone[0]["ringUrl"]

    def _probe_then_list(self):
        """The first listing starts the probes; the next one reads them."""
        self._links()
        self._settle()
        return self._links()

    def _healthz(self):
        return [u for u in self.probed if u.endswith("/healthz")]

    def test_linked_while_routed_ready_and_answering(self):
        self._book()
        self.assertEqual(self._probe_then_list(), (self.EXTERNAL, self.READER_EXTERNAL))
        self.assertIn(f"http://{self.GEN}.ns:9102/healthz", self.probed)
        self.assertIn(f"http://{self.READER}.ns:9102/healthz", self.probed)

    def test_a_new_claim_links_one_rebuild_after_its_probe(self):
        self._book()
        self.assertEqual(self._links(), (None, None))
        self._settle()
        self.assertEqual(self._links(), (self.EXTERNAL, self.READER_EXTERNAL))

    def test_a_slow_probe_does_not_hold_the_listing(self):
        self.release.clear()
        self._book()
        started = time.monotonic()
        self.assertEqual(self._links(), (None, None))
        self.assertEqual(self._links(), (None, None))
        self.assertLess(time.monotonic() - started, 0.5)
        # Two listings, one probe per claim in flight.
        self.assertEqual(len(agg._ring_inflight), 2)
        self.release.set()
        self._settle()
        self.assertEqual(len(self._healthz()), 2)
        self.assertEqual(self._links()[0], self.EXTERNAL)

    def test_only_a_200_links(self):
        for answer in (200, 204, 302, 503, None):
            agg._ring_cache.clear()
            self.answer = answer
            self._book()
            want = (self.EXTERNAL, self.READER_EXTERNAL) if answer == 200 else (None, None)
            self.assertEqual(self._probe_then_list(), want, answer)

    def test_no_link_without_an_external_url(self):
        # The class published before routes shipped: the page shows plain names.
        self._book(external=None)
        self.assertEqual(self._probe_then_list(), (None, None))
        self.assertFalse(self._healthz())

    def test_no_link_once_expired_or_on_its_way_out(self):
        for kw in ({"phase": "Expired"}, {"phase": "Released"}, {"phase": "Failed"},
                   {"deleting": True}, {"ready": False},
                   {"end": "2026-01-01T00:00:00Z"}, {"end": "not a time"}):
            self._book(**kw)
            self.assertEqual(self._probe_then_list(), (None, None), kw)
        self.assertFalse(self._healthz())

    def test_a_future_window_still_links(self):
        self._book(end="2999-01-01T00:00:00Z")
        self.assertEqual(self._probe_then_list()[0], self.EXTERNAL)

    def test_refuses_an_external_url_that_is_not_http(self):
        self._book(external="javascript:alert(1)")
        self.assertEqual(self._probe_then_list(), (None, None))
        self.assertFalse(self._healthz())

    def test_refuses_an_internal_url_that_is_not_http(self):
        self._book(url="file:///etc/")
        self.assertEqual(self._probe_then_list()[0], None)
        self.assertNotIn("file:///healthz", self.probed)

    def test_probe_is_cached_across_listings(self):
        self._book()
        self._probe_then_list()
        for _ in range(5):
            self._links()
        self._settle()
        self.assertEqual(len(self._healthz()), 2)

    def test_a_url_change_within_the_ttl_probes_again(self):
        self._book()
        self.assertEqual(self._probe_then_list()[0], self.EXTERNAL)
        self.claims[self.GEN] = self._claim(self.GEN, agg._GEN_COMPONENT,
                                            url="http://elsewhere.ns:9102/")
        # The answer for the old url does not carry over to the new one.
        self.assertEqual(self._links()[0], None)
        self._settle()
        self.assertIn("http://elsewhere.ns:9102/healthz", self.probed)
        self.assertEqual(self._links()[0], self.EXTERNAL)

    def test_a_stale_answer_is_served_while_it_refreshes(self):
        self._book()
        self._probe_then_list()
        self.answer = None
        later = time.monotonic() + agg._RING_TTL + 1
        with mock.patch.object(agg.time, "monotonic", lambda: later):
            # Up a moment ago, so still linked while the refresh runs.
            self.assertEqual(self._links()[0], self.EXTERNAL)
            self._settle()
            self.assertEqual(self._links(), (None, None))
        self.assertEqual(len(self._healthz()), 4)

    def test_a_released_claim_leaves_the_cache(self):
        self._book()
        self._probe_then_list()
        del self.claims[self.READER]
        agg._gen_list()
        self.assertEqual(set(agg._ring_cache), {self.GEN})

    def test_a_probe_ending_after_release_is_not_cached(self):
        self.release.clear()
        self._book()
        self._links()
        del self.claims[self.READER]
        agg._gen_list()
        self.release.set()
        self._settle()
        self.assertEqual(set(agg._ring_cache), {self.GEN})


class ProbeStatus(unittest.TestCase):
    """A probe answers for the url a claim names, not for one it redirects to."""

    def setUp(self):
        from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
        self.hits = []
        hits = self.hits

        class H(BaseHTTPRequestHandler):
            def do_GET(self):
                hits.append(self.path)
                if self.path == "/moved":
                    self.send_response(302)
                    self.send_header("Location", "/healthz")
                else:
                    self.send_response(200)
                self.end_headers()

            def log_message(self, *a):
                pass

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), H)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.base = f"http://127.0.0.1:{self.server.server_port}"

    def test_a_redirect_is_not_followed(self):
        self.assertEqual(agg._probe_status(self.base + "/moved", 1), 302)
        self.assertEqual(self.hits, ["/moved"])

    def test_a_direct_answer(self):
        self.assertEqual(agg._probe_status(self.base + "/healthz", 1), 200)

    def test_only_http_is_asked(self):
        self.assertIsNone(agg._probe_status("file:///etc/hostname", 1))


class GeneratorRatesAndMemory(unittest.TestCase):
    """UHD and rates up to 240/1, with memory sized from the grain ring.

    A writer's ring is grain rate x domain history grains and is held in the
    writer's own memory, so the fixed 1 GiB envelope OOM-kills a UHD or a
    high-rate writer as soon as its ring fills.
    """

    BASE = {"requests": {"cpu": "700m", "memory": "256Mi"},
            "limits": {"cpu": "2500m", "memory": "1Gi"}}

    def _req(self, w, h, num, den, audio=False):
        return {"label": "", "ttl": "1h", "count": 1, "node": "",
                "video": {"enabled": True, "id": "3f2c8a1e-1111-4222-8333-444455556666",
                          "pattern": "smpte", "overlayText": "", "frameWidth": w,
                          "frameHeight": h, "grainRate": {"numerator": num, "denominator": den}},
                "audio": {"enabled": audio, "id": "9b1d0000-2222-4333-8444-555566667777",
                          "sampleRate": 48000, "channelCount": 16}}

    def setUp(self):
        for p in (mock.patch.object(agg, "GEN_RESOURCES", self.BASE),
                  mock.patch.object(agg, "GEN_HISTORY_SECONDS", 2.0)):
            p.start()
            self.addCleanup(p.stop)

    def test_accepts_uhd_and_the_new_rates(self):
        for num in (30, 60, 120, 240):
            self.assertIsNone(agg._validate_generator(self._req(3840, 2160, num, 1)), num)

    def test_still_refuses_a_rate_off_the_list(self):
        self.assertIn("grain rate must be one of",
                      agg._validate_generator(self._req(1920, 1080, 100, 1)))

    def test_a_small_booking_keeps_the_configured_envelope(self):
        res = agg._gen_resources(self._req(1296, 720, 30000, 1001))
        self.assertEqual(res, self.BASE)

    def test_uhd_at_60_reserves_its_ring(self):
        # 3840 / 48 * 128 bytes a row, 2160 rows, 120 grains in 2s, plus 64 MiB.
        need = 10240 * 2160 * 120 + (64 << 20)
        res = agg._gen_resources(self._req(3840, 2160, 60, 1))
        self.assertGreaterEqual(agg._bytes(res["requests"]["memory"]), need)
        self.assertGreaterEqual(agg._bytes(res["limits"]["memory"]), int(need * 1.25))
        # CPU is left as configured: the ring decides memory, not cores.
        self.assertEqual(res["requests"]["cpu"], "700m")

    def test_the_configured_envelope_is_not_mutated(self):
        agg._gen_resources(self._req(3840, 2160, 240, 1))
        self.assertEqual(agg.GEN_RESOURCES["limits"]["memory"], "1Gi")

    def test_a_domain_without_history_keeps_ten_grains_at_any_rate(self):
        with mock.patch.object(agg, "GEN_HISTORY_SECONDS", 0.0):
            fast = agg._gen_memory_bytes(self._req(3840, 2160, 240, 1))
            slow = agg._gen_memory_bytes(self._req(3840, 2160, 30, 1))
        self.assertEqual(fast, slow)
        self.assertEqual(fast, 10240 * 2160 * 10 + (64 << 20))

    def test_audio_adds_its_own_ring(self):
        self.assertGreater(agg._gen_memory_bytes(self._req(1296, 720, 25, 1, audio=True)),
                           agg._gen_memory_bytes(self._req(1296, 720, 25, 1)))

    def test_the_claim_carries_the_sized_resources(self):
        claim = agg._gen_claim("generator-x-0001", self._req(3840, 2160, 60, 1))
        self.assertGreater(agg._bytes(claim["spec"]["parameters"]["resources"]["limits"]["memory"]),
                           1 << 30)

    def test_reads_the_quantities_a_values_file_writes(self):
        self.assertEqual(agg._bytes("1Gi"), 1 << 30)
        self.assertEqual(agg._bytes("256Mi"), 256 << 20)
        self.assertEqual(agg._bytes("1.5Gi"), 3 << 29)
        self.assertEqual(agg._bytes("500M"), 500 * 10 ** 6)
        self.assertEqual(agg._bytes(None), 0)


class AncReader(unittest.TestCase):
    """The ANC reader is a booked function, reached through its claim.

    Data flows have no transport to a browser, so the card is handed decoded
    packets instead. Where they come from is the claim's business: an address
    compiled into the aggregator would assume a namespace this app does not own.
    """

    def setUp(self):
        # _resolve_base memoises a hit, so a test that did not clear it would
        # answer from whatever ran before it.
        with agg._endpoint_lock:
            agg._endpoint_cache.clear()
        self.addCleanup(self._clear)

    def _clear(self):
        with agg._endpoint_lock:
            agg._endpoint_cache.clear()

    def test_reads_the_grain_from_the_endpoint_the_claim_publishes(self):
        seen = {}

        def http_json(base, path, method="GET", body=None):
            seen["base"], seen["path"] = base, path
            return 200, {"flow": "x", "ancCount": 1}

        with mock.patch.object(agg, "_claim_endpoint",
                               lambda *a: "http://anc-reader.prod:8080"), \
                mock.patch.object(agg, "_http_json", http_json):
            code, _ = agg.anc_grain("a0d30000-0000-4000-8000-000000000001")

        self.assertEqual(code, 200)
        self.assertEqual(seen["base"], "http://anc-reader.prod:8080")
        self.assertEqual(
            seen["path"], "/grain?flow=a0d30000-0000-4000-8000-000000000001")

    def test_looks_the_claim_up_by_the_configured_name_and_class(self):
        asked = []

        with mock.patch.object(agg, "_claim_endpoint",
                               lambda *a: asked.append(a) or None):
            agg.anc_grain("a0d30000-0000-4000-8000-000000000001")

        # The endpoint name the class publishes is "anc".
        self.assertEqual(asked, [(agg.ANC_READER_CLAIM, agg.ANC_READER_CLASS,
                                  "anc")])

    def test_says_no_reader_is_booked_rather_than_failing_the_lookup(self):
        """An install with no reader claim is a normal state, not a fault."""
        with mock.patch.object(agg, "_claim_endpoint", lambda *a: None):
            code, body = agg.anc_grain("a0d30000-0000-4000-8000-000000000001")

        self.assertEqual(code, 503)
        self.assertIn("ANC reader", body["error"])

    def test_an_explicit_address_wins_over_the_claim(self):
        """The port-forwarded dev loop, where no claim is reachable at all."""
        seen = {}

        def http_json(base, path, method="GET", body=None):
            seen["base"] = base
            return 200, {}

        def fail(*_a):
            raise AssertionError("resolved a claim despite the override")

        with mock.patch.object(agg, "ANC_PREVIEW_API", "http://127.0.0.1:8080"), \
                mock.patch.object(agg, "_claim_endpoint", fail), \
                mock.patch.object(agg, "_http_json", http_json):
            agg.anc_grain("a0d30000-0000-4000-8000-000000000001")

        self.assertEqual(seen["base"], "http://127.0.0.1:8080")

    def test_rejects_a_malformed_flow_id_before_asking_anything(self):
        def fail(*_a):
            raise AssertionError("resolved a claim for a bad flow id")

        with mock.patch.object(agg, "_claim_endpoint", fail):
            code, _ = agg.anc_grain("not-a-uuid")
        self.assertEqual(code, 400)


class Snapshot(unittest.TestCase):
    """One answer per polled endpoint, shared by everyone asking for it.

    Every panel poll used to redo the whole job -- the same lists, the same
    700 KiB of MxlFlowMirror status, the same JSON -- so the work followed the
    number of open tabs. Enough tabs and requests arrived faster than they
    retired, and the pod died of the threads that piled up.
    """

    def setUp(self):
        self.addCleanup(self._clear)
        self._clear()

    def _clear(self):
        with agg._snapshot_guard:
            agg._snapshots.clear()

    def test_builds_once_for_repeated_callers(self):
        calls = []
        produce = lambda: calls.append(1) or {"n": len(calls)}

        first = agg.snapshot("k", produce)
        second = agg.snapshot("k", produce)

        self.assertEqual(len(calls), 1)
        self.assertEqual(first, second)
        self.assertEqual(json.loads(first), {"n": 1})

    def test_rebuilds_once_the_snapshot_is_stale(self):
        """Bounded staleness is the whole trade: a panel must still move."""
        calls = []
        produce = lambda: calls.append(1) or {"n": len(calls)}

        with mock.patch.object(agg, "_SNAPSHOT_TTL", 0.0):
            agg.snapshot("k", produce)
            agg.snapshot("k", produce)

        self.assertEqual(len(calls), 2)

    def test_keys_do_not_share_an_answer(self):
        agg.snapshot("a", lambda: {"which": "a"})
        self.assertEqual(json.loads(agg.snapshot("b", lambda: {"which": "b"})),
                         {"which": "b"})
        self.assertEqual(json.loads(agg.snapshot("a", lambda: {"which": "!"})),
                         {"which": "a"})

    def test_callers_arriving_mid_build_wait_rather_than_start_another(self):
        """The case that matters: four tabs whose polls land together."""
        started, release = threading.Event(), threading.Event()
        calls = []

        def produce():
            calls.append(1)
            started.set()
            release.wait(5)
            return {"n": len(calls)}

        bodies = []
        threads = [threading.Thread(target=lambda: bodies.append(
            agg.snapshot("k", produce))) for _ in range(4)]
        threads[0].start()
        self.assertTrue(started.wait(5))
        for t in threads[1:]:
            t.start()
        release.set()
        for t in threads:
            t.join(5)

        self.assertEqual(len(calls), 1)
        self.assertEqual(len(bodies), 4)
        self.assertEqual(len(set(bodies)), 1)

    def test_dropping_one_forces_the_next_caller_to_rebuild(self):
        """A booking just made has to be in the list the operator is looking at."""
        calls = []
        produce = lambda: calls.append(1) or {"n": len(calls)}

        agg.snapshot("generators", produce)
        agg.snapshot_drop("generators")
        agg.snapshot("generators", produce)

        self.assertEqual(len(calls), 2)


def get(path, wfile=None):
    """Drive one GET through the real handler, without a socket.

    The handler writes to whatever `wfile` it is given, so a BytesIO stands in
    for the client and a raising one stands in for a client that hung up.
    Returns (status, parsed body), or (None, None) where the fake client never
    received the response.
    """
    handler = agg.H.__new__(agg.H)
    handler.path = path
    handler.requestline = f"GET {path} HTTP/1.1"
    handler.request_version = "HTTP/1.1"
    handler.client_address = ("test", 0)
    handler.wfile = io.BytesIO() if wfile is None else wfile
    handler.do_GET()

    if not isinstance(handler.wfile, io.BytesIO):
        return None, None
    head, _, body = handler.wfile.getvalue().partition(b"\r\n\r\n")
    status = int(head.split(b"\r\n", 1)[0].split()[1])
    return status, (json.loads(body) if body else None)


class ServedFromTheSnapshot(unittest.TestCase):
    """The polled routes answer from the snapshot, not from a fresh build."""

    def setUp(self):
        self.addCleanup(self._clear)
        self._clear()

    def _clear(self):
        with agg._snapshot_guard:
            agg._snapshots.clear()

    def test_two_polls_of_a_route_cost_one_build(self):
        calls = []
        with mock.patch.object(agg, "build", lambda: calls.append(1) or {"flows": []}):
            first = get("/api/flows")
            second = get("/api/flows")

        self.assertEqual(len(calls), 1)
        self.assertEqual(first, (200, {"flows": []}))
        self.assertEqual(second, first)

    def test_each_route_has_its_own_snapshot(self):
        with mock.patch.object(agg, "build", lambda: {"which": "flows"}), \
                mock.patch.object(agg, "operator_flows", lambda: {"which": "operator"}):
            self.assertEqual(get("/api/flows")[1], {"which": "flows"})
            self.assertEqual(get("/api/operator-flows")[1], {"which": "operator"})

    def test_a_failed_build_is_reported_and_not_remembered(self):
        """Holding a 500 for a second would outlast the blip that caused it."""
        calls = []

        def flaky():
            calls.append(1)
            if len(calls) == 1:
                raise RuntimeError("apiserver said no")
            return {"flows": []}

        with mock.patch.object(agg, "build", flaky):
            self.assertEqual(get("/api/flows")[0], 500)
            self.assertEqual(get("/api/flows"), (200, {"flows": []}))


class InFlightCeiling(unittest.TestCase):
    """Past the ceiling a poll is refused, because queueing it killed the pod.

    The UI drops a request the moment the next tick fires, but the thread
    serving it runs to completion regardless, so an aggregator slower than the
    poll interval gained a thread per tick until it reached its memory limit.
    """

    def setUp(self):
        self.addCleanup(self._clear)
        self._clear()

    def _clear(self):
        with agg._snapshot_guard:
            agg._snapshots.clear()

    def test_refuses_a_poll_once_the_ceiling_is_reached(self):
        full = threading.BoundedSemaphore(1)
        full.acquire()
        with mock.patch.object(agg, "_inflight", full), \
                mock.patch.object(agg, "build", lambda: {"flows": []}):
            code, body = get("/api/flows")

        self.assertEqual(code, 503)
        self.assertIn("in flight", body["error"])

    def test_still_answers_the_health_probe_while_refusing_polls(self):
        """A liveness probe failing here restarts the pod the ceiling saved."""
        full = threading.BoundedSemaphore(1)
        full.acquire()
        with mock.patch.object(agg, "_inflight", full):
            self.assertEqual(get("/healthz"), (200, {"ok": True}))

    def test_releases_its_slot_when_a_route_raises(self):
        """A slot leaked per failure would shrink the ceiling to nothing."""
        one = threading.BoundedSemaphore(1)
        with mock.patch.object(agg, "_inflight", one), \
                mock.patch.object(agg, "build",
                                  mock.Mock(side_effect=RuntimeError("boom"))):
            self.assertEqual(get("/api/flows")[0], 500)
            self.assertEqual(get("/api/flows")[0], 500)


class ClientHangUp(unittest.TestCase):
    """A poll the browser abandoned is a normal end, not an error.

    switchMap drops the request as the next tick fires and the socket closes
    under the write. Left to propagate it printed a traceback per occurrence,
    which under the load that caused it cost more than the request had.
    """

    def setUp(self):
        with agg._snapshot_guard:
            agg._snapshots.clear()

    def test_a_closed_socket_does_not_raise(self):
        class Hangup(io.RawIOBase):
            def write(self, _b):
                raise BrokenPipeError(32, "Broken pipe")

        with mock.patch.object(agg, "build", lambda: {"flows": []}):
            get("/api/flows", wfile=Hangup())

    def test_a_reset_connection_does_not_raise_either(self):
        class Reset(io.RawIOBase):
            def write(self, _b):
                raise ConnectionResetError(104, "Connection reset by peer")

        with mock.patch.object(agg, "build", lambda: {"flows": []}):
            get("/api/flows", wfile=Reset())


class BookingRow(unittest.TestCase):
    # The lifecycle plane publishes readiness as handle.ready and no handle
    # name, so a row that read the name reported every booking as not ready.
    def test_ready_follows_the_handle(self):
        claim = {"metadata": {"name": "booked-x"}, "spec": {"className": "c"},
                 "status": {"phase": "Bound", "handle": {"ready": True, "endpoints": []}}}
        self.assertTrue(agg._booking_row(claim)["ready"])
        claim["status"]["handle"]["ready"] = False
        self.assertFalse(agg._booking_row(claim)["ready"])
        self.assertFalse(agg._booking_row({"metadata": {"name": "booked-y"}})["ready"])




class ServiceEndpoints(unittest.TestCase):
    """What a booked function publishes, as the page shows it.

    externalUrl is the address a person opens. Most classes publish none: a
    class carries one only where it names the resource its chart applies, so
    the key is absent rather than empty, and the page must not turn the
    in-cluster url into a link to fill the gap.
    """

    @staticmethod
    def _claim(endpoints, ready=True):
        return {"status": {"handle": {"ready": ready, "endpoints": endpoints}}}

    def test_carries_the_external_address_through(self):
        claim = self._claim([
            {"name": "ui", "url": "https://mcm.p-demo:443", "api": "https",
             "externalUrl": "https://mcm-p-demo.dmf.example.com"},
        ])
        with mock.patch.object(agg, "safe_k8s", lambda *a, **k: claim):
            got = agg.service_endpoints("mcm", "mcm")

        self.assertEqual(got, [{
            "name": "ui",
            "url": "https://mcm.p-demo:443",
            "api": "https",
            "externalUrl": "https://mcm-p-demo.dmf.example.com",
        }])

    def test_omits_the_key_where_the_class_publishes_none(self):
        claim = self._claim([{"name": "rtsp", "url": "rtsp://mtx.p-demo:8554"}])
        with mock.patch.object(agg, "safe_k8s", lambda *a, **k: claim):
            got = agg.service_endpoints("mediamtx", "mediamtx")

        self.assertNotIn("externalUrl", got[0])

    def test_publishes_nothing_until_the_handle_is_ready(self):
        claim = self._claim([{"name": "ui", "url": "https://mcm.p-demo:443",
                              "externalUrl": "https://mcm.example.com"}],
                            ready=False)
        with mock.patch.object(agg, "safe_k8s", lambda *a, **k: claim):
            self.assertEqual(agg.service_endpoints("mcm", "mcm"), [])


class BookedServices(unittest.TestCase):
    """The panel lists what is reachable, not what was configured.

    A booking the release did not make, or whose handle is not ready, has
    nothing to offer a reader. Listing it with no endpoints would read as a
    fault rather than as an absence, so it is left out entirely.
    """

    def test_omits_a_function_that_published_nothing(self):
        def endpoints(claim_name, class_name):
            if class_name == "mcm":
                return [{"name": "ui", "url": "https://mcm.p-demo:443",
                         "externalUrl": "https://mcm-p-demo.dmf.example.com"}]
            return []

        with mock.patch.object(agg, "service_endpoints", endpoints):
            got = agg.booked_services()

        self.assertEqual([s["claim"] for s in got], ["mcm"])

    def test_lists_every_booking_that_published_something(self):
        with mock.patch.object(
                agg, "service_endpoints",
                lambda c, k: [{"name": "x", "url": f"http://{k}:1"}]):
            got = agg.booked_services()

        self.assertEqual(len(got), 4)
        # An internal-only booking still appears; it just carries no link.
        self.assertNotIn("externalUrl", got[1]["endpoints"][0])

    def test_names_the_class_when_no_claim_name_is_configured(self):
        with mock.patch.object(agg, "MCM_CLAIM", ""), \
                mock.patch.object(
                    agg, "service_endpoints",
                    lambda c, k: [{"name": "ui", "url": "u"}] if k == "mcm" else []):
            got = agg.booked_services()

        self.assertEqual(got[0]["claim"], "mcm")


class FakeClaims:
    """A claim namespace, its pods and the node list, behind safe_k8s and
    k8s_json. A POSTed claim is stored as sent; publish names the claims whose
    handle carries endpoints once they exist."""

    def __init__(self, claims=(), pods=(), nodes=("worker-1", "worker-2"), node_labels=None):
        self.claims = {c["metadata"]["name"]: c for c in claims}
        self.pods = list(pods)
        self.nodes = list(nodes)
        self.node_labels = node_labels or {}
        self.calls = []
        self.publish = True

    def _selected(self, query):
        selector = urllib.parse.unquote(urllib.parse.parse_qs(query).get("labelSelector",
                                                                          [""])[0])
        want = dict(term.split("=", 1) for term in selector.split(",") if "=" in term)
        return [c for c in self.claims.values()
                if all((c["metadata"].get("labels") or {}).get(k) == v
                       for k, v in want.items())]

    def safe_k8s(self, path):
        self.calls.append(("GET", path))
        base, _, query = path.partition("?")
        if base == "/api/v1/nodes":
            return {"items": [{"metadata": {"name": n}} for n in self.nodes]}
        if base.startswith("/api/v1/nodes/"):
            n = base.rsplit("/", 1)[1]
            if n not in self.nodes:
                return {"_error": "404"}
            return {"metadata": {"name": n, "labels": self.node_labels.get(n, {})}}
        if base.endswith("/pods"):
            selector = urllib.parse.parse_qs(query).get("labelSelector", [""])[0]
            key, _, values = selector.partition(" in (")
            if values:
                wanted = values.rstrip(")").split(",")
            else:
                key, _, value = selector.partition("=")
                wanted = [value]
            return {"items": [p for p in self.pods
                              if p["metadata"]["labels"].get(key) in wanted]}
        if base.endswith("/mediafunctionclaims"):
            return {"items": self._selected(query) if query else list(self.claims.values())}
        name = base.rsplit("/", 1)[1]
        claim = self.claims.get(name)
        if not claim:
            return {"_error": "404"}
        if self.publish and agg._is_noisy(claim):
            claim.setdefault("status", {})["handle"] = {"endpoints": [
                {"name": "ui", "url": f"http://{name}.ns:8080/"},
                {"name": "api", "url": f"http://{name}.ns:8080/api/v1/"}]}
        return claim

    def k8s_json(self, path, method="GET", body=None):
        self.calls.append((method, path))
        if method == "POST":
            self.claims[body["metadata"]["name"]] = body
            return 201, body
        if method == "DELETE":
            self.claims.pop(path.rsplit("/", 1)[1], None)
            return 200, {}
        return 405, {}

    def posted(self):
        return [p for m, p in self.calls if m == "POST"]

    def deleted(self):
        return [p.rsplit("/", 1)[1] for m, p in self.calls if m == "DELETE"]


def noisy_claim(name, role="aggressor", component=None, **labels):
    return {"metadata": {"name": name, "labels": {
        agg._GEN_LABEL_MANAGED: agg.GEN_MANAGER,
        agg._GEN_LABEL_COMPONENT: component or agg._NOISY_COMPONENT, **labels}},
        "spec": {"className": "noisy-neighbour", "parameters": {"role": role}}}


class NoisyBase(unittest.TestCase):
    def cluster(self, *args, **kwargs):
        self.k8s = FakeClaims(*args, **kwargs)
        patches = [
            mock.patch.object(agg, "NOISY_ENABLED", True),
            mock.patch.object(agg, "safe_k8s", self.k8s.safe_k8s),
            mock.patch.object(agg, "k8s_json", self.k8s.k8s_json),
            mock.patch.object(agg, "snapshot_drop", lambda *a, **k: None),
        ]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)
        return self.k8s


class NoisyValidation(unittest.TestCase):
    """The aggregator is the authority on what reaches the claim: the class's
    API is unauthenticated, so a booking that reserves more than a node holds
    or names a field the chart does not know is refused here."""

    def check(self, req, fragment):
        bad = agg._validate_noisy(req)
        self.assertIsNotNone(bad, req)
        self.assertIn(fragment, bad)

    def test_accepts_a_full_aggressor(self):
        self.assertIsNone(agg._validate_noisy({
            "role": "aggressor", "label": "cpu", "ttl": "1h",
            "placement": {"victim": "writer-mxl-1"},
            "resources": {"requests": {"cpu": "1500m", "memory": "2Gi"}},
            "storage": {"enabled": True, "size": "20Gi"}, "gpu": {"enabled": False},
            "limits": {"maxDuration": "1h30m", "optIns": ["line-rate"]},
            "ingress": {"httproute": {"enabled": True}}}))

    def test_refuses_an_unknown_role(self):
        for role in (None, "victim", "", 1):
            self.check({"role": role}, "role must be one of")

    def test_refuses_unknown_fields_at_every_level(self):
        self.check({"role": "sink", "replicas": 3}, "unknown field replicas")
        self.check({"role": "sink", "fabric": {"enabled": True, "privileged": True}},
                   "unknown field privileged in fabric")
        self.check({"role": "sink", "resources": {"limits": {}}},
                   "unknown field limits in resources")
        self.check({"role": "sink", "ingress": {"httproute": {"enabled": True, "x": 1}}},
                   "unknown field x in ingress.httproute")

    def test_placement_is_a_node_or_a_victim(self):
        self.check({"role": "aggressor",
                    "placement": {"nodeName": "worker-1", "victim": "writer-mxl-1"}},
                   "not both")
        self.check({"role": "aggressor", "placement": {"nodeName": "Worker_1"}},
                   "node must be a Kubernetes node name")
        self.check({"role": "aggressor", "placement": {"victim": "a/b"}},
                   "victim must be the name of a claim")

    def test_bounds_the_resources(self):
        for cpu in ("0", "33", "40000m", "2 cores", 2, "1.2345"):
            self.check({"role": "aggressor", "resources": {"requests": {"cpu": cpu}}},
                       "cpu must be a quantity")
        for memory in ("65Gi", "1G", "0Mi", 512):
            self.check({"role": "aggressor", "resources": {"requests": {"memory": memory}}},
                       "memory must be a quantity")
        self.check({"role": "aggressor", "storage": {"enabled": True, "size": "1Ti"}},
                   "storage size must be")

    def test_bounds_the_duration_at_two_hours(self):
        for duration in ("2h1m", "3h", "0m", "", "15 minutes", 900):
            self.check({"role": "aggressor", "limits": {"maxDuration": duration}},
                       "maxDuration must be")
        self.assertIsNone(agg._validate_noisy(
            {"role": "aggressor", "limits": {"maxDuration": "2h"}}))

    def test_opt_ins_are_a_subset(self):
        self.check({"role": "aggressor", "limits": {"optIns": ["unbounded"]}},
                   "optIns must be a subset")
        self.check({"role": "aggressor", "limits": {"optIns": ["multicast", "multicast"]}},
                   "optIns must be a subset")

    def test_fabric_takes_networks_or_host_network(self):
        self.check({"role": "sink", "fabric": {"enabled": True, "networks": "fabric/roce",
                                               "hostNetwork": True}}, "not both")
        self.check({"role": "sink", "fabric": {"networks": "a b"}}, "fabric.networks")
        self.check({"role": "sink", "network": {"rdmaGidIndex": 256}}, "rdmaGidIndex")
        self.check({"role": "sink", "network": {"rdmaDevice": "mlx5;0"}}, "rdmaDevice")

    def test_a_sender_names_a_sink_booked_here(self):
        self.check({"role": "sender"}, "needs the sink")
        self.check({"role": "sender", "peer": "writer-mxl-1"}, "booked from this page")
        self.check({"role": "sink", "peer": "noisy-x-0000"}, "only a sender")

    def test_a_pair_checks_each_side(self):
        bad = agg._validate_noisy_pair({"sink": {"placement": {"nodeName": "-x"}}})
        self.assertTrue(bad.startswith("sink: node must be"))
        bad = agg._validate_noisy_pair({"sender": {"storage": {"enabled": True}}})
        self.assertEqual(bad, "unknown field storage in sender")
        self.assertIn("unknown field role",
                      agg._validate_noisy_pair({"role": "sink"}))


class NoisyClaim(NoisyBase):
    """What a booking becomes: the chart's values interface, nothing more."""

    def test_an_aggressor_beside_a_victim(self):
        k8s = self.cluster(
            claims=[{"metadata": {"name": "writer-mxl-1"}, "spec": {}}],
            pods=[{"metadata": {"labels": {agg._INSTANCE_LABEL: "writer-mxl-1"}},
                   "spec": {"nodeName": "worker-2"}}])
        code, row = agg.noisy_create({
            "role": "aggressor", "label": "Cache", "placement": {"victim": "writer-mxl-1"},
            "resources": {"requests": {"cpu": "2"}}, "gpu": {"enabled": True}})
        self.assertEqual(code, 201, row)
        claim = k8s.claims[row["name"]]
        self.assertTrue(row["name"].startswith("noisy-cache-"))
        params = claim["spec"]["parameters"]
        self.assertEqual(claim["spec"]["className"], agg.NOISY_CLASS)
        self.assertEqual(params["role"], "aggressor")
        # The chart turns this into a required pod affinity on the node.
        self.assertEqual(params["placement"], {
            "victimSelector": {"matchLabels": {agg._INSTANCE_LABEL: "writer-mxl-1"}},
            "victimNamespaces": [agg.CLAIM_NS]})
        self.assertEqual(params["resources"], {"requests": {"cpu": "2"}})
        self.assertEqual(params["gpu"], {"enabled": True})
        self.assertEqual(params["limits"], {"maxDuration": "15m", "optIns": []})
        # The page links the function's UI, which only the route makes reachable.
        self.assertEqual(params["ingress"], {"httproute": {"enabled": True}})
        self.assertNotIn("storage", params)
        self.assertIn("window", claim["spec"]["booking"])
        self.assertEqual(claim["metadata"]["labels"][agg._GEN_LABEL_COMPONENT],
                         agg._NOISY_COMPONENT)
        self.assertEqual(row["placement"], "beside writer-mxl-1")

    def test_refuses_a_victim_with_no_pod(self):
        """Required pod affinity to nothing leaves the booking Pending for good."""
        k8s = self.cluster(claims=[{"metadata": {"name": "mediamtx"}, "spec": {}}])
        code, res = agg.noisy_create({"role": "aggressor", "placement": {"victim": "mediamtx"}})
        self.assertEqual(code, 409)
        self.assertIn("no pod", res["error"])
        self.assertEqual(k8s.posted(), [])

    def test_refuses_a_node_the_cluster_does_not_have(self):
        k8s = self.cluster()
        code, res = agg.noisy_create({"role": "aggressor", "placement": {"nodeName": "worker-9"}})
        self.assertEqual(code, 404)
        self.assertEqual(k8s.posted(), [])
        code, _ = agg.noisy_create({"role": "aggressor", "placement": {"nodeName": "worker-2"}})
        self.assertEqual(code, 201)
        claim = next(iter(k8s.claims.values()))
        self.assertEqual(claim["spec"]["parameters"]["placement"], {"nodeName": "worker-2"})

    def test_fabric_options_reach_the_chart(self):
        k8s = self.cluster()
        agg.noisy_create({"role": "sink", "fabric": {"enabled": True, "networks": "fabric/roce"},
                          "network": {"rdmaDevice": "mlx5_bond_0", "rdmaGidIndex": 0},
                          "ingress": {"httproute": {"enabled": False}}})
        params = next(iter(k8s.claims.values()))["spec"]["parameters"]
        self.assertEqual(params["fabric"], {"enabled": True, "networks": "fabric/roce"})
        # GID index 0 is a choice, not an absence.
        self.assertEqual(params["network"], {"rdmaDevice": "mlx5_bond_0", "rdmaGidIndex": 0})
        self.assertEqual(params["ingress"], {"httproute": {"enabled": False}})

    def test_stops_at_the_install_ceiling(self):
        k8s = self.cluster(claims=[noisy_claim(f"noisy-a-{i}") for i in range(agg.NOISY_MAX)])
        code, res = agg.noisy_create({"role": "aggressor"})
        self.assertEqual(code, 409)
        self.assertIn("release one first", res["error"])
        self.assertEqual(k8s.posted(), [])

    def test_a_sender_targets_the_sinks_service_root(self):
        """The sender appends /api/v1/sink itself, so the api endpoint, which
        already ends in /api/v1/, would make it ask for /api/v1/api/v1/sink."""
        k8s = self.cluster(claims=[noisy_claim("noisy-s-0001", role="sink")])
        code, row = agg.noisy_create({"role": "sender", "peer": "noisy-s-0001"})
        self.assertEqual(code, 201, row)
        claim = k8s.claims[row["name"]]
        self.assertEqual(claim["spec"]["parameters"]["network"]["peer"],
                         "http://noisy-s-0001.ns:8080/")
        self.assertEqual(claim["metadata"]["labels"][agg._NOISY_LABEL_SINK], "noisy-s-0001")
        self.assertEqual(row["sink"], "noisy-s-0001")

    def test_a_sender_refuses_a_sink_from_elsewhere(self):
        self.cluster(claims=[noisy_claim("noisy-s-0001", role="aggressor"),
                             noisy_claim("noisy-g-0001", role="sink",
                                         component=agg._GEN_COMPONENT)])
        for peer in ("noisy-s-0001", "noisy-g-0001", "noisy-none-0001"):
            code, _ = agg.noisy_create({"role": "sender", "peer": peer})
            self.assertEqual(code, 404, peer)


class NoisyPair(NoisyBase):
    """A pair books the sink first and gives the sender the address the sink's
    claim publishes, rather than one derived from its name."""

    def setUp(self):
        self.k8s = self.cluster()
        self.clock = [0.0]
        for target, fake in (("monotonic", lambda: self.clock[0]),
                             ("sleep", lambda s: self.clock.__setitem__(0, self.clock[0] + s))):
            p = mock.patch.object(agg.time, target, fake)
            p.start()
            self.addCleanup(p.stop)

    def test_books_the_sink_before_the_sender(self):
        code, res = agg.noisy_pair_create({
            "label": "rdma", "sink": {"placement": {"nodeName": "worker-1"}},
            "sender": {"placement": {"nodeName": "worker-2"}},
            "fabric": {"enabled": True, "hostNetwork": True}})
        self.assertEqual(code, 201, res)
        sink, sender = res["noisy"]
        self.assertEqual((sink["role"], sender["role"]), ("sink", "sender"))
        bodies = list(self.k8s.claims.values())
        self.assertEqual([b["spec"]["parameters"]["role"] for b in bodies],
                         ["sink", "sender"])
        sender_claim = self.k8s.claims[sender["name"]]
        self.assertEqual(sender_claim["spec"]["parameters"]["network"]["peer"],
                         f"http://{sink['name']}.ns:8080/")
        self.assertEqual(sender_claim["metadata"]["labels"][agg._NOISY_LABEL_SINK],
                         sink["name"])
        for b in bodies:
            self.assertEqual(b["spec"]["parameters"]["fabric"],
                             {"enabled": True, "hostNetwork": True})

    def test_releases_the_sink_when_it_publishes_no_address(self):
        self.k8s.publish = False
        code, res = agg.noisy_pair_create({})
        self.assertEqual(code, 504)
        self.assertIn("was released", res["error"])
        self.assertEqual(len(self.k8s.posted()), 1)
        self.assertEqual(self.k8s.claims, {})
        self.assertGreaterEqual(self.clock[0], agg._NOISY_PEER_WAIT)

    def test_books_nothing_when_a_placement_does_not_resolve(self):
        code, res = agg.noisy_pair_create({"sender": {"placement": {"nodeName": "worker-9"}}})
        self.assertEqual(code, 404)
        self.assertTrue(res["error"].startswith("sender: "))
        self.assertEqual(self.k8s.posted(), [])

    def test_needs_room_for_both(self):
        for i in range(agg.NOISY_MAX - 1):
            self.k8s.claims[f"noisy-a-{i}"] = noisy_claim(f"noisy-a-{i}")
        code, _ = agg.noisy_pair_create({})
        self.assertEqual(code, 409)
        self.assertEqual(self.k8s.posted(), [])


class NoisyRelease(NoisyBase):
    """Ownership: the prefix and the component label both have to match, so no
    other page's claims and none of the chart's are in reach."""

    def test_refuses_a_name_without_the_prefix(self):
        k8s = self.cluster(claims=[noisy_claim("writer-mxl-1")])
        code, _ = agg.noisy_delete("writer-mxl-1")
        self.assertEqual(code, 400)
        self.assertEqual(k8s.deleted(), [])

    def test_refuses_another_components_claim(self):
        for component in (agg._GEN_COMPONENT, agg._BOOKING_COMPONENT, agg._READER_COMPONENT):
            k8s = self.cluster(claims=[noisy_claim("noisy-x-0001", component=component)])
            code, _ = agg.noisy_delete("noisy-x-0001")
            self.assertEqual(code, 403, component)
            self.assertEqual(k8s.deleted(), [])

    def test_no_other_page_reaches_a_noisy_neighbour(self):
        self.cluster(claims=[noisy_claim("generator-x-0001"), noisy_claim("booked-x-0001")])
        with mock.patch.object(agg, "GEN_ENABLED", True), \
                mock.patch.object(agg, "BOOKING_ENABLED", True):
            self.assertEqual(agg.generator_delete("generator-x-0001")[0], 403)
            self.assertEqual(agg.reader_delete("generator-x-0001")[0], 403)
            self.assertEqual(agg.booking_delete("booked-x-0001")[0], 403)
        self.assertEqual(self.k8s.deleted(), [])

    def test_releasing_a_sink_releases_its_senders(self):
        k8s = self.cluster(claims=[
            noisy_claim("noisy-s-0001", role="sink"),
            noisy_claim("noisy-t-0001", role="sender",
                        **{agg._NOISY_LABEL_SINK: "noisy-s-0001"}),
            noisy_claim("noisy-t-0002", role="sender",
                        **{agg._NOISY_LABEL_SINK: "noisy-s-0009"}),
        ])
        code, res = agg.noisy_delete("noisy-s-0001")
        self.assertEqual(code, 200)
        self.assertIsNone(res["error"])
        self.assertEqual(k8s.deleted(), ["noisy-s-0001", "noisy-t-0001"])

    def test_releasing_a_sender_leaves_its_sink(self):
        k8s = self.cluster(claims=[
            noisy_claim("noisy-s-0001", role="sink"),
            noisy_claim("noisy-t-0001", role="sender",
                        **{agg._NOISY_LABEL_SINK: "noisy-s-0001"})])
        agg.noisy_delete("noisy-t-0001")
        self.assertEqual(k8s.deleted(), ["noisy-t-0001"])


class NoisyListing(NoisyBase):
    def test_a_row_carries_node_readiness_and_the_ui_link(self):
        claim = noisy_claim("noisy-a-0001")
        claim["metadata"]["creationTimestamp"] = "2026-01-01T00:00:00Z"
        claim["status"] = {"phase": "Bound", "handle": {"ready": True, "endpoints": [
            {"name": "ui", "url": "http://noisy-a-0001.ns:8080/",
             "externalUrl": "https://noisy-a-0001-ns.example/"},
            {"name": "status", "url": "http://noisy-a-0001.ns:8080/api/v1/status"}]}}
        self.cluster(claims=[claim, {"metadata": {"name": "writer-mxl-1"}, "spec": {}}],
                     pods=[{"metadata": {"labels": {agg._INSTANCE_LABEL: "noisy-a-0001"}},
                            "spec": {"nodeName": "worker-2"}}])
        self.k8s.publish = False
        res = agg.noisy()
        row = res["noisy"][0]
        self.assertEqual(row["node"], "worker-2")
        self.assertTrue(row["ready"])
        self.assertEqual(row["uiUrl"], "https://noisy-a-0001-ns.example/")
        self.assertEqual([e["name"] for e in row["endpoints"]], ["ui"])
        self.assertEqual(row["placement"], "any node")
        self.assertEqual(res["nodes"], ["worker-1", "worker-2"])
        # A noisy neighbour is not offered as a victim.
        self.assertEqual(res["victims"], ["writer-mxl-1"])

    def test_no_link_before_the_handle_is_ready(self):
        claim = noisy_claim("noisy-a-0001")
        claim["status"] = {"handle": {"ready": False, "endpoints": [
            {"name": "ui", "url": "u", "externalUrl": "https://x.example/"}]}}
        self.assertIsNone(agg._noisy_row(claim)["uiUrl"])

    def test_off_lists_nothing_and_refuses_writes(self):
        with mock.patch.object(agg, "NOISY_ENABLED", False), \
                mock.patch.object(agg, "safe_k8s", lambda *a: self.fail("read while off")):
            self.assertEqual(agg.noisy()["noisy"], [])
            self.assertEqual(agg.noisy_create({"role": "sink"})[0], 403)
            self.assertEqual(agg.noisy_pair_create({})[0], 403)
            self.assertEqual(agg.noisy_delete("noisy-a-0001")[0], 403)


FABRIC = {"nodeLabel": "fabric-kind", "hostNetwork": True, "fabricCidr": "192.168.100.0/24",
          "kinds": {"verbs": {"resourceName": "rdma/hca_shared_devices"},
                    "irdma": {"resourceName": "rdma/irdma_shared_devices",
                              "mountInfiniband": False}}}


class NoisyFabricPerNode(NoisyBase):
    """Each kind of RDMA NIC is its own device-plugin resource. A booking that
    asked for the wrong one on a pinned node was rejected by the kubelet in a
    loop, so the values must follow the node the booking lands on."""

    def setUp(self):
        p = mock.patch.object(agg, "NOISY_FABRIC", FABRIC)
        p.start()
        self.addCleanup(p.stop)
        self.cluster(nodes=("n05", "n06", "n09"),
                     node_labels={"n05": {"fabric-kind": "verbs"},
                                  "n06": {"fabric-kind": "irdma"}},
                     claims=[{"metadata": {"name": "victim", "labels": {}},
                              "spec": {"className": "mxl-writer"}}],
                     pods=[{"metadata": {"name": "victim-x",
                                         "labels": {agg._INSTANCE_LABEL: "victim"}},
                            "spec": {"nodeName": "n06"}}])

    def params(self, name):
        return self.k8s.claims[name]["spec"]["parameters"]

    def test_pinned_node_gets_its_kinds_resource(self):
        code, row = agg.noisy_create({"role": "aggressor", "fabric": {"enabled": True},
                                      "placement": {"nodeName": "n06"}})
        self.assertEqual(code, 201, row)
        p = self.params(row["name"])
        self.assertEqual(p["fabric"], {"enabled": True, "hostNetwork": True,
                                       "resourceName": "rdma/irdma_shared_devices",
                                       "mountInfiniband": False})
        self.assertEqual(p["network"]["fabricCidr"], "192.168.100.0/24")

    def test_victim_placement_uses_the_victims_node(self):
        code, row = agg.noisy_create({"role": "aggressor", "fabric": {"enabled": True},
                                      "placement": {"victim": "victim"}})
        self.assertEqual(code, 201, row)
        self.assertEqual(self.params(row["name"])["fabric"]["resourceName"],
                         "rdma/irdma_shared_devices")

    def test_pair_resolves_each_side_on_its_own_node(self):
        code, res = agg.noisy_pair_create({"fabric": {"enabled": True},
                                           "sink": {"placement": {"nodeName": "n06"}},
                                           "sender": {"placement": {"nodeName": "n05"}}})
        self.assertEqual(code, 201, res)
        sink, sender = (self.params(r["name"]) for r in res["noisy"])
        self.assertEqual(sink["fabric"]["resourceName"], "rdma/irdma_shared_devices")
        self.assertEqual(sender["fabric"]["resourceName"], "rdma/hca_shared_devices")

    def test_node_without_a_known_fabric_is_refused_before_booking(self):
        code, res = agg.noisy_create({"role": "aggressor", "fabric": {"enabled": True},
                                      "placement": {"nodeName": "n09"}})
        self.assertEqual(code, 409)
        self.assertIn("n09 has no RDMA fabric", res["error"])
        self.assertEqual(self.k8s.posted(), [])

    def test_fabric_without_a_node_is_refused(self):
        code, res = agg.noisy_create({"role": "aggressor", "fabric": {"enabled": True}})
        self.assertEqual(code, 400)
        self.assertIn("needs a node or a victim", res["error"])

    def test_without_fabric_nothing_is_added(self):
        code, row = agg.noisy_create({"role": "aggressor", "placement": {"nodeName": "n09"}})
        self.assertEqual(code, 201, row)
        p = self.params(row["name"])
        self.assertNotIn("fabric", p)
        self.assertNotIn("network", p)


def _rfc3339(offset_secs):
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + offset_secs))


def page_claim(name, component, phase="Bound", end=3600, deleting=False,
               manager=None, **labels):
    """A claim one of the pages booked: phase, window end in seconds from now
    (None for no window), and whether it is being deleted."""
    meta = {"name": name, "labels": {
        agg._GEN_LABEL_MANAGED: manager or agg.GEN_MANAGER,
        agg._GEN_LABEL_COMPONENT: component, **labels}}
    if deleting:
        meta["deletionTimestamp"] = _rfc3339(-10)
    spec = {"className": "x", "parameters": {}}
    if end is not None:
        spec["booking"] = {"window": {"end": _rfc3339(end)}}
    return {"metadata": meta, "spec": spec, "status": {"phase": phase}}


class Prune(unittest.TestCase):
    """POST /api/prune releases every page-booked claim whose function has
    ended, so weeks of Expired generators and readers do not have to be
    released one row at a time -- and nothing that still runs, nor anything
    this app did not book, is in its reach."""

    def cluster(self, *claims, fail=()):
        self.k8s = FakeClaims(claims=claims)
        real_json = self.k8s.k8s_json

        def k8s_json(path, method="GET", body=None):
            if method == "DELETE" and path.rsplit("/", 1)[1] in fail:
                self.k8s.calls.append((method, path))
                return 500, {"error": "the server is on fire"}
            return real_json(path, method, body)

        patches = [
            mock.patch.object(agg, "GEN_ENABLED", True),
            mock.patch.object(agg, "BOOKING_ENABLED", True),
            mock.patch.object(agg, "NOISY_ENABLED", True),
            mock.patch.object(agg, "safe_k8s", self.k8s.safe_k8s),
            mock.patch.object(agg, "k8s_json", k8s_json),
            mock.patch.object(agg, "snapshot_drop", lambda *a, **k: None),
        ]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)
        return self.k8s

    def test_releases_every_component_in_an_ended_phase(self):
        k8s = self.cluster(
            page_claim("generator-a-0001", agg._GEN_COMPONENT, phase="Expired"),
            page_claim("generator-r-0001", agg._READER_COMPONENT, phase="Released"),
            page_claim("booked-b-0001", agg._BOOKING_COMPONENT, phase="Failed"),
            page_claim("noisy-n-0001", agg._NOISY_COMPONENT, phase="Expired"))
        code, res = agg.prune({"pages": ["generators", "bookings", "noisy"]})
        self.assertEqual(code, 200)
        want = ["generator-a-0001", "generator-r-0001", "booked-b-0001", "noisy-n-0001"]
        self.assertEqual(sorted(res["removed"]), sorted(want))
        self.assertEqual(res["failed"], [])
        self.assertEqual(sorted(k8s.deleted()), sorted(want))

    def test_a_bound_claim_past_its_window_is_outdated(self):
        k8s = self.cluster(page_claim("generator-a-0001", agg._GEN_COMPONENT, end=-60))
        code, res = agg.prune({"pages": ["generators", "bookings", "noisy"]})
        self.assertEqual(code, 200)
        self.assertEqual(res["removed"], ["generator-a-0001"])
        self.assertEqual(k8s.deleted(), ["generator-a-0001"])

    def test_leaves_live_claims_alone(self):
        k8s = self.cluster(
            page_claim("generator-a-0001", agg._GEN_COMPONENT),
            page_claim("generator-r-0001", agg._READER_COMPONENT, phase="Pending"),
            page_claim("booked-b-0001", agg._BOOKING_COMPONENT, end=None),
            page_claim("noisy-n-0001", agg._NOISY_COMPONENT))
        code, res = agg.prune({"pages": ["generators", "bookings", "noisy"]})
        self.assertEqual((code, res), (200, {"removed": [], "failed": []}))
        self.assertEqual(k8s.deleted(), [])

    def test_never_reaches_a_claim_this_app_did_not_book(self):
        k8s = self.cluster(
            page_claim("writer-mxl-1", agg._GEN_COMPONENT, phase="Expired", manager="Helm"),
            page_claim("generator-x-0001", agg._GEN_COMPONENT, phase="Expired",
                       manager="someone-else"),
            page_claim("generator-y-0001", "something-else", phase="Expired"))
        code, res = agg.prune({"pages": ["generators", "bookings", "noisy"]})
        self.assertEqual((code, res), (200, {"removed": [], "failed": []}))
        self.assertEqual(k8s.deleted(), [])

    def test_a_claim_already_being_deleted_is_skipped(self):
        k8s = self.cluster(
            page_claim("generator-a-0001", agg._GEN_COMPONENT, phase="Expired", deleting=True))
        code, res = agg.prune({"pages": ["generators", "bookings", "noisy"]})
        self.assertEqual((code, res), (200, {"removed": [], "failed": []}))
        self.assertEqual(k8s.deleted(), [])

    def test_reports_a_failed_release_and_releases_the_rest(self):
        self.cluster(
            page_claim("generator-a-0001", agg._GEN_COMPONENT, phase="Expired"),
            page_claim("booked-b-0001", agg._BOOKING_COMPONENT, phase="Expired"),
            fail=("generator-a-0001",))
        code, res = agg.prune({"pages": ["generators", "bookings", "noisy"]})
        self.assertEqual(code, 200)
        self.assertEqual(res["removed"], ["booked-b-0001"])
        self.assertEqual(res["failed"], [{"name": "generator-a-0001",
                                          "error": "the server is on fire"}])

    def test_a_reader_released_with_its_generator_counts_as_removed(self):
        k8s = self.cluster(
            page_claim("generator-a-0001", agg._GEN_COMPONENT, phase="Expired"),
            page_claim("generator-r-0001", agg._READER_COMPONENT, phase="Expired",
                       **{agg._READER_LABEL_GENERATOR: "generator-a-0001"}))
        code, res = agg.prune({"pages": ["generators", "bookings", "noisy"]})
        self.assertEqual(code, 200)
        self.assertEqual(sorted(res["removed"]), ["generator-a-0001", "generator-r-0001"])
        self.assertEqual(res["failed"], [])
        self.assertEqual(sorted(k8s.deleted()), ["generator-a-0001", "generator-r-0001"])

    def test_a_disabled_page_is_skipped(self):
        k8s = self.cluster(page_claim("noisy-n-0001", agg._NOISY_COMPONENT, phase="Expired"))
        with mock.patch.object(agg, "NOISY_ENABLED", False):
            code, res = agg.prune({"pages": ["generators", "bookings", "noisy"]})
        self.assertEqual((code, res), (200, {"removed": [], "failed": []}))
        self.assertEqual(k8s.deleted(), [])

    def test_a_failed_listing_is_an_error_not_an_empty_prune(self):
        self.cluster(page_claim("generator-a-0001", agg._GEN_COMPONENT, phase="Expired"))
        with mock.patch.object(agg, "safe_k8s", lambda *a, **k: {"_error": "timed out"}):
            code, res = agg.prune({"pages": ["generators", "bookings", "noisy"]})
        self.assertEqual(code, 503)
        self.assertIn("timed out", res["error"])
        self.assertEqual(self.k8s.deleted(), [])

    def test_prunes_only_the_pages_it_names(self):
        k8s = self.cluster(
            page_claim("generator-a-0001", agg._GEN_COMPONENT, phase="Expired"),
            page_claim("generator-r-0001", agg._READER_COMPONENT, phase="Expired"),
            page_claim("booked-b-0001", agg._BOOKING_COMPONENT, phase="Expired"),
            page_claim("noisy-n-0001", agg._NOISY_COMPONENT, phase="Expired"))
        code, res = agg.prune({"pages": ["generators"]})
        self.assertEqual(code, 200)
        self.assertEqual(sorted(res["removed"]), ["generator-a-0001", "generator-r-0001"])
        self.assertEqual(sorted(k8s.deleted()), ["generator-a-0001", "generator-r-0001"])
        code, res = agg.prune({"pages": ["bookings"]})
        self.assertEqual(res["removed"], ["booked-b-0001"])
        self.assertIn("noisy-n-0001", k8s.claims)
        code, res = agg.prune({"pages": ["noisy"]})
        self.assertEqual(res["removed"], ["noisy-n-0001"])

    def test_a_bookings_prune_leaves_outdated_generators(self):
        k8s = self.cluster(
            page_claim("generator-a-0001", agg._GEN_COMPONENT, phase="Expired"),
            page_claim("generator-r-0001", agg._READER_COMPONENT, phase="Expired"))
        code, res = agg.prune({"pages": ["bookings"]})
        self.assertEqual((code, res), (200, {"removed": [], "failed": []}))
        self.assertEqual(k8s.deleted(), [])

    def test_refuses_a_missing_or_unknown_scope(self):
        k8s = self.cluster(page_claim("generator-a-0001", agg._GEN_COMPONENT, phase="Expired"))
        for req in ({}, {"pages": []}, {"pages": "generators"}, {"pages": ["everything"]},
                    {"pages": ["generators", "chart"]}, {"pages": [None]}):
            code, _ = agg.prune(req)
            self.assertEqual(code, 400, req)
        self.assertEqual(k8s.deleted(), [])
        self.assertEqual([c for c in k8s.calls if c[0] == "GET"], [])

    def test_every_listing_row_flags_what_a_prune_would_release(self):
        rows = (agg._gen_row, agg._reader_row, agg._booking_row, agg._noisy_row)
        for row in rows:
            name = row.__name__
            self.assertTrue(row(page_claim("a", "c", phase="Expired"))["outdated"], name)
            self.assertTrue(row(page_claim("a", "c", end=-60))["outdated"], name)
            self.assertFalse(row(page_claim("a", "c"))["outdated"], name)
            self.assertFalse(
                row(page_claim("a", "c", phase="Expired", deleting=True))["outdated"], name)


class FakeLists:
    """Stands in for k8s(): a list per API path, an exception where a list is
    refused, and a 404 for any path the cluster does not serve."""

    def __init__(self, lists):
        self.lists = lists

    def __call__(self, path, method="GET"):
        found = self.lists.get(path)
        if isinstance(found, Exception):
            raise found
        if found is None:
            raise urllib.error.HTTPError(agg.API + path, 404, "Not Found", {}, io.BytesIO())
        return {"items": found}


def mxl_flow(flow_id, origin=None, locations=(), fmt="video", rate=None, channels=None, label=None):
    d = {"id": flow_id, "format": f"urn:x-nmos:format:{fmt}", "label": label or flow_id}
    if rate:
        d["grain_rate"] = {"numerator": rate[0], "denominator": rate[1]}
    if channels:
        d["channel_count"] = channels
    return {"metadata": {"name": flow_id}, "spec": {"definition": d},
            "status": {**({"originNode": origin} if origin else {}),
                       "locations": [{"nodeName": n, "phase": p} for n, p in locations]}}


def media_function(ns, name, cls, params=None, ready=True):
    return {"metadata": {"name": f"mf-{name}"},
            "spec": {"className": cls, "claimRef": {"namespace": ns, "name": name},
                     "parameters": params or {}},
            "status": {"workloadReady": ready}}


def running_pod(ns, name, node, release=None, deleting=False, **labels):
    md = {"namespace": ns, "name": name, "labels": dict(labels)}
    if release:
        md["labels"][agg._INSTANCE_LABEL] = release
    if deleting:
        md["deletionTimestamp"] = "2026-01-01T00:00:00Z"
    return {"metadata": md, "spec": {"nodeName": node}, "status": {"phase": "Running"}}


class MxlGraph(unittest.TestCase):
    """GET /api/mxl-graph: who writes each flow, who reads it, and whether the
    read crosses a node boundary. Which reads stay in shared memory and which
    the gateway carries across the fabric is the whole point of the picture,
    so it is asserted rather than left to the eye."""

    FLOW = "5fbec3b1-1b0f-417d-9059-8b94a47197ed"
    OTHER = "5fbec3b1-1b0f-417d-9059-8b94a47197ee"
    MXL = agg._MXL_API
    LEASES = f"/apis/coordination.k8s.io/v1/namespaces/{agg.LEASE_NS}/leases"

    def setUp(self):
        self.lists = {
            f"{self.MXL}/mxlflows": [mxl_flow(self.FLOW, locations=[("worker", "Origin"), ("worker2", "Ready")],
                                              rate=(60000, 1001), label="Test Flow")],
            f"{self.MXL}/mxlflowmirrors": [],
            agg._FUNCTIONS_API: [
                media_function("p", "demo-writer", "mxl-writer", {"video_output": {"id": self.FLOW}}),
                media_function("p", "demo-reader", "mxl-reader", {"flows": [self.FLOW]}),
            ],
            agg._ALL_CLAIMS_API: [],
            agg._PODS_API: [running_pod("p", "demo-writer", "worker"),
                            running_pod("p", "demo-reader", "worker2")],
            self.LEASES: [],
            agg._SETS_API: [],
        }
        p = mock.patch.object(agg, "k8s", FakeLists(self.lists))
        p.start()
        self.addCleanup(p.stop)

    def graph(self):
        return agg.mxl_graph()

    def flow(self, flow_id=None):
        return next(f for f in self.graph()["flows"] if f["id"] == (flow_id or self.FLOW))

    def consumer(self, flow, name):
        return [c for c in flow["consumers"] if c["function"] == name]

    # -- reads and writers ----------------------------------------------------

    def test_a_reader_on_another_node_is_mirrored_not_local(self):
        f = self.flow()
        [reader] = self.consumer(f, "demo-reader")
        self.assertEqual(reader["node"], "worker2")
        self.assertFalse(reader["local"])
        self.assertTrue(reader["mirrored"])
        self.assertEqual(f["mirrors"], ["worker2"])

    def test_a_reader_on_the_writers_node_is_local(self):
        self.lists[agg._PODS_API][1] = running_pod("p", "demo-reader", "worker")
        [reader] = self.consumer(self.flow(), "demo-reader")
        self.assertTrue(reader["local"])

    def test_a_remote_reader_without_a_copy_is_not_mirrored(self):
        self.lists[f"{self.MXL}/mxlflows"][0]["status"]["locations"] = [{"nodeName": "worker", "phase": "Origin"}]
        [reader] = self.consumer(self.flow(), "demo-reader")
        self.assertFalse(reader["mirrored"])

    def test_the_writer_is_the_producer_and_no_consumer(self):
        f = self.flow()
        self.assertEqual(f["producer"], {"function": "demo-writer", "production": "p",
                                         "class": "mxl-writer", "node": "worker", "ready": True})
        self.assertEqual(self.consumer(f, "demo-writer"), [])
        self.assertEqual(self.graph()["nodes"], ["worker", "worker2"])

    def test_the_origin_comes_from_the_locations_when_the_field_is_empty(self):
        self.lists[agg._FUNCTIONS_API] = []
        self.assertEqual(self.flow()["originNode"], "worker")

    def test_a_flow_carries_its_rate_label_and_kind(self):
        f = self.flow()
        self.assertAlmostEqual(f["rate"], 60000 / 1001)
        self.assertEqual((f["label"], f["kind"]), ("Test Flow", "video"))

    def test_an_audio_flow_carries_its_channels_and_no_rate(self):
        self.lists[f"{self.MXL}/mxlflows"] = [mxl_flow(self.FLOW, "worker", fmt="audio", channels=8)]
        f = self.flow()
        self.assertEqual(f["channels"], 8)
        self.assertNotIn("rate", f)

    def test_a_function_declaring_a_flow_as_output_is_its_producer(self):
        """A class name that says nothing still writes what its claim declares."""
        self.lists[agg._FUNCTIONS_API] = [media_function("p", "conv", "converter", {"in": self.OTHER}),
                                          media_function("p", "demo-reader", "mxl-reader", {"f": self.FLOW})]
        self.lists[agg._ALL_CLAIMS_API] = [{"metadata": {"namespace": "p", "name": "conv"},
                                            "spec": {"io": [{"direction": "Output", "type": "MxlFlow",
                                                             "id": self.FLOW.upper()}]}}]
        self.lists[agg._PODS_API].append(running_pod("p", "conv", "worker"))
        self.assertEqual(self.flow()["producer"]["function"], "conv")

    def test_a_declared_writer_outranks_a_class_named_like_one(self):
        self.lists[agg._FUNCTIONS_API] = [
            media_function("p", "a-writer-reader", "mxl-writer", {"flows": [self.FLOW]}),
            media_function("p", "ingest", "converter", {"anc_output": {"id": self.FLOW}}),
        ]
        self.assertEqual(self.flow()["producer"]["function"], "ingest")

    def test_the_declarer_on_the_flows_node_is_its_producer(self):
        """Catalog defaults give several bookings one flow id; the one on the
        node holding the flow writes it, whatever the listing order."""
        self.lists[agg._FUNCTIONS_API] = [
            media_function("a", "w", "mxl-writer", {"video_output": {"id": self.FLOW}}),
            media_function("b", "w", "mxl-writer", {"video_output": {"id": self.FLOW}}),
        ]
        self.lists[agg._PODS_API] = [running_pod("a", "w", "worker2"), running_pod("b", "w", "worker")]
        f = self.flow()
        self.assertEqual((f["producer"]["production"], f["producer"]["node"]), ("b", "worker"))
        # The other booking still names the flow, so it is drawn reading it.
        self.assertEqual([c["production"] for c in f["consumers"]], ["a"])

    def test_without_a_declared_writer_the_class_name_decides(self):
        self.lists[agg._FUNCTIONS_API] = [media_function("p", "src", "ross-testsrc", {"flow": self.FLOW}),
                                          media_function("p", "viewer", "mxl-reader", {"flow": self.FLOW})]
        self.assertEqual(self.flow()["producer"]["function"], "src")

    # -- placement ------------------------------------------------------------

    def test_a_same_named_function_in_another_production_lends_no_node(self):
        self.lists[agg._FUNCTIONS_API].append(media_function("q", "demo-reader", "mxl-reader", {"f": self.FLOW}))
        ends = self.consumer(self.flow(), "demo-reader")
        self.assertEqual({(c["production"], c.get("node")) for c in ends}, {("p", "worker2"), ("q", None)})

    def test_a_claim_named_like_the_start_of_another_takes_not_its_node(self):
        self.lists[agg._FUNCTIONS_API] = [media_function("p", "mtx", "mediamtx", {"f": self.FLOW}),
                                          media_function("p", "mtx-2", "mediamtx", {"f": self.FLOW})]
        self.lists[agg._PODS_API] = [running_pod("p", "mtx-2-origin-abc", "worker2", release="mtx-2"),
                                     running_pod("p", "mtx-origin-abc", "worker", release="mtx")]
        nodes = {c["function"]: c["node"] for c in self.flow()["consumers"]}
        self.assertEqual(nodes, {"mtx": "worker", "mtx-2": "worker2"})

    def test_a_function_with_pods_on_several_nodes_keeps_one_node(self):
        """A server's read replicas may never open a flow; only a set's
        engines read on every node they run on."""
        self.lists[agg._PODS_API][1:] = [running_pod("p", "demo-reader-b", "worker3", release="demo-reader"),
                                         running_pod("p", "demo-reader-a", "worker2", release="demo-reader")]
        [reader] = self.consumer(self.flow(), "demo-reader")
        self.assertEqual(reader["node"], "worker2")

    def test_a_pod_being_deleted_gives_way_to_its_replacement(self):
        self.lists[agg._PODS_API][1:] = [running_pod("p", "demo-reader-a", "worker3", release="demo-reader",
                                                     deleting=True),
                                         running_pod("p", "demo-reader-b", "worker2", release="demo-reader")]
        [reader] = self.consumer(self.flow(), "demo-reader")
        self.assertEqual(reader["node"], "worker2")

    def test_a_release_with_only_a_deleting_pod_keeps_its_node(self):
        self.lists[agg._PODS_API][1:] = [running_pod("p", "demo-reader-a", "worker3", release="demo-reader",
                                                     deleting=True)]
        [reader] = self.consumer(self.flow(), "demo-reader")
        self.assertEqual(reader["node"], "worker3")

    def test_a_matrox_service_runs_where_its_media_service_pod_runs(self):
        self.lists[agg._FUNCTIONS_API].append(media_function("p", "tx", "matrox-network-ts-transmitter",
                                                             {"f": self.FLOW}))
        self.lists[agg._FUNCTIONS_API].append(media_function("p", "plain", "mxl-reader", {"f": self.FLOW}))
        self.lists[agg._PODS_API].append(running_pod("origin-system", "svc-xyz", "worker3",
                                                     **{"origin.matrox.com/media-service": "tx"}))
        self.lists[agg._PODS_API].append(running_pod("origin-system", "svc-abc", "worker3",
                                                     **{"origin.matrox.com/media-service": "plain"}))
        nodes = {c["function"]: c.get("node") for c in self.flow()["consumers"]}
        self.assertEqual(nodes["tx"], "worker3")
        self.assertIsNone(nodes["plain"])

    def test_functions_survive_pods_that_cannot_be_read(self):
        self.lists[agg._PODS_API] = RuntimeError("forbidden")
        g = self.graph()
        [reader] = self.consumer(g["flows"][0], "demo-reader")
        self.assertNotIn("node", reader)
        self.assertEqual(g["degraded"], {agg._PODS_API: "forbidden"})

    # -- ST 2110 --------------------------------------------------------------

    def session(self, name, node, direction="rx", phase="Running", nmos_io=None):
        labels = {"mtl.qvest-digital.com/nmos-io": nmos_io} if nmos_io else {}
        return {"metadata": {"namespace": "p", "name": name, "labels": labels},
                "spec": {"direction": direction, "video": {"flowID": self.FLOW.upper()}},
                "status": {"nodeName": node, "phase": phase}}

    def test_an_st2110_booking_writes_what_its_session_receives_where_it_is_served(self):
        self.lists[agg._FUNCTIONS_API] = [media_function("p", "rx", "st2110-nmos-receiver"),
                                          media_function("p", "demo-reader", "mxl-reader", {"f": self.FLOW})]
        self.lists[agg._SESSIONS_API] = [self.session("rx-session-1", "worker", nmos_io="rx")]
        p = self.flow()["producer"]
        self.assertEqual((p["function"], p["node"]), ("rx", "worker"))

    def test_a_failed_session_places_its_booking_nowhere(self):
        self.lists[agg._FUNCTIONS_API] = [media_function("p", "rx", "st2110-receiver")]
        self.lists[agg._SESSIONS_API] = [self.session("rx", "worker", phase="Failed")]
        p = self.flow()["producer"]
        self.assertEqual(p["function"], "rx")
        self.assertNotIn("node", p)

    def test_only_an_st2110_class_takes_a_sessions_node(self):
        self.lists[agg._FUNCTIONS_API] = [media_function("p", "rx", "mxl-reader", {"f": self.FLOW})]
        self.lists[agg._SESSIONS_API] = [self.session("rx", "worker3", direction="tx")]
        [reader] = self.consumer(self.flow(), "rx")
        self.assertNotIn("node", reader)

    # -- failing reads --------------------------------------------------------

    def test_a_crd_the_cluster_does_not_serve_is_not_degraded(self):
        self.assertNotIn(agg._SESSIONS_API, self.lists)
        self.assertNotIn("degraded", self.graph())

    def test_a_refused_list_is_named_and_the_rest_still_drawn(self):
        self.lists[agg._ALL_CLAIMS_API] = RuntimeError("HTTP Error 403: Forbidden")
        g = self.graph()
        self.assertEqual(g["degraded"], {agg._ALL_CLAIMS_API: "HTTP Error 403: Forbidden"})
        self.assertEqual(g["flows"][0]["producer"]["function"], "demo-writer")

    def test_without_flows_there_is_no_graph(self):
        self.lists[f"{self.MXL}/mxlflows"] = RuntimeError("down")
        with self.assertRaises(RuntimeError):
            self.graph()

    def test_the_route_serves_the_graph(self):
        with agg._snapshot_guard:
            agg._snapshots.clear()
        self.addCleanup(agg.snapshot_drop, "mxl-graph")
        status, body = get("/api/mxl-graph")
        self.assertEqual(status, 200)
        self.assertEqual([f["id"] for f in body["flows"]], [self.FLOW])


class MxlGraphSets(unittest.TestCase):
    """A redundancy set merges one output from members written on different
    nodes. Each member reaches each merge node by a leg: local where it is
    written there, through a mirror otherwise."""

    A = "aaaaaaaa-0000-4000-8000-00000000000a"
    B = "bbbbbbbb-0000-4000-8000-00000000000b"
    OUT = "cccccccc-0000-4000-8000-00000000000c"
    MXL = agg._MXL_API

    def setUp(self):
        self.set = {"metadata": {"name": "prog", "generation": 2},
                    "spec": {"members": [{"flowID": self.A}, {"flowID": self.B}], "output": {"flowID": self.OUT}},
                    "status": {"nodes": ["n1"], "conditions": [
                        {"type": "Valid", "status": "True", "observedGeneration": 2},
                        {"type": "MembersReady", "status": "False", "reason": "MemberStale",
                         "message": "b is stale", "observedGeneration": 2}]}}
        self.lists = {
            f"{self.MXL}/mxlflows": [mxl_flow(self.A, "n1", rate=(50, 1)), mxl_flow(self.B, "n2", rate=(50, 1))],
            f"{self.MXL}/mxlflowmirrors": [
                {"spec": {"flowID": self.B, "sourceNode": "n2", "targetNode": "n1"}, "status": {"phase": "Failed"}},
                {"spec": {"flowID": self.B, "sourceNode": "n2", "targetNode": "n1"}, "status": {"phase": "Ready"}},
            ],
            agg._FUNCTIONS_API: [
                media_function("p", "cam-a", "mxl-writer", {"video_output": {"id": self.A}, "set": self.OUT}),
                media_function("p", "cam-b", "mxl-writer", {"video_output": {"id": self.B}, "set": self.OUT}),
                media_function("p", "viewer", "mxl-reader", {"flows": [self.OUT]}),
            ],
            agg._ALL_CLAIMS_API: [],
            agg._PODS_API: [running_pod("p", "cam-a", "n1"), running_pod("p", "cam-b", "n2"),
                            running_pod("p", "viewer", "n1")],
            agg._SETS_API: [self.set],
        }
        p = mock.patch.object(agg, "k8s", FakeLists(self.lists))
        p.start()
        self.addCleanup(p.stop)

    def only_set(self):
        [s] = agg.mxl_graph()["sets"]
        return s

    def leg(self, s, member):
        return next(l for l in s["legs"] if l["member"] == member)

    def test_a_member_on_the_merge_node_is_a_local_leg(self):
        leg = self.leg(self.only_set(), self.A)
        self.assertEqual((leg["local"], leg["phase"], leg["source"]), (True, "Local", "n1"))

    def test_a_remote_leg_takes_the_mirror_closest_to_carrying_grains(self):
        leg = self.leg(self.only_set(), self.B)
        self.assertEqual((leg["local"], leg["phase"]), (False, "Ready"))

    def test_a_remote_leg_without_a_mirror_says_so(self):
        self.lists[f"{self.MXL}/mxlflowmirrors"] = []
        self.assertEqual(self.leg(self.only_set(), self.B)["phase"], "NoMirror")

    def test_a_leg_without_the_mirror_list_is_unknown(self):
        self.lists[f"{self.MXL}/mxlflowmirrors"] = RuntimeError("refused")
        self.assertEqual(self.leg(self.only_set(), self.B)["phase"], "Unknown")
        self.assertEqual(self.leg(self.only_set(), self.A)["phase"], "Local")

    def test_a_member_without_an_mxlflow_has_no_origin(self):
        self.lists[f"{self.MXL}/mxlflows"].pop()
        s = self.only_set()
        member = next(m for m in s["members"] if m["id"] == self.B)
        self.assertFalse(member["exists"])
        self.assertEqual(self.leg(s, self.B)["phase"], "NoOrigin")

    def test_each_member_names_its_producer(self):
        members = {m["id"]: m.get("producer") for m in self.only_set()["members"]}
        self.assertEqual(members, {self.A: "cam-a", self.B: "cam-b"})

    def test_the_sets_producers_are_not_its_readers(self):
        readers = self.only_set()["readers"]
        self.assertEqual(readers, [{"function": "viewer", "production": "p", "class": "mxl-reader",
                                    "node": "n1", "ready": True}])

    def test_a_degraded_member_says_how_and_a_stale_condition_is_dropped(self):
        self.set["status"]["conditions"].append({"type": "OutputReady", "status": "False",
                                                 "observedGeneration": 1})
        s = self.only_set()
        self.assertEqual(s["valid"], {"status": "True"})
        self.assertEqual(s["membersReady"], {"status": "False", "reason": "MemberStale", "message": "b is stale"})
        self.assertNotIn("outputReady", s)

    def test_a_current_output_ready_is_reported(self):
        self.set["status"]["conditions"].append({"type": "OutputReady", "status": "False",
                                                 "reason": "NoGateway", "observedGeneration": 2})
        self.assertEqual(self.only_set()["outputReady"], {"status": "False", "reason": "NoGateway"})

    def test_the_graph_survives_sets_that_cannot_be_read(self):
        self.lists[agg._SETS_API] = RuntimeError("refused")
        g = agg.mxl_graph()
        self.assertEqual(g["sets"], [])
        self.assertIn(agg._SETS_API, g["degraded"])
        self.assertEqual(len(g["flows"]), 2)

    def test_the_kind_comes_from_the_members(self):
        self.assertEqual(self.only_set()["kind"], "video")


class MxlGraphEngines(unittest.TestCase):
    """A redundant switchframe runs engine a on one node and engine b on
    another. Each engine writes its own program flows and reads its inputs
    where it runs; a set per essence merges the two engines' programs."""

    INPUT = "11111111-0000-4000-8000-000000000001"
    PROG_A = "aaaaaaaa-0000-4000-8000-0000000000a1"
    PROG_B = "bbbbbbbb-0000-4000-8000-0000000000b1"
    OUT = "cccccccc-0000-4000-8000-0000000000c1"
    MXL = agg._MXL_API

    def setUp(self):
        params = {"inputs": [{"mxl": {"videoFlowId": self.INPUT}}],
                  "outputs": [{"mxl": {"videoFlowId": self.PROG_A, "redundantVideoFlowId": self.OUT,
                                       "engineB": {"videoFlowId": self.PROG_B}}}],
                  "redundancy": {"enabled": True}}
        self.lists = {
            f"{self.MXL}/mxlflows": [mxl_flow(self.INPUT, "n04"), mxl_flow(self.PROG_A, "n01"),
                                     mxl_flow(self.PROG_B, "n06")],
            f"{self.MXL}/mxlflowmirrors": [],
            agg._FUNCTIONS_API: [
                media_function("p", "sf", "switchframe", params),
                media_function("p", "ingest", "srt-mxl-ingest", {"video_output": {"id": self.INPUT}}),
                media_function("p", "viewer", "mxl-reader", {"flows": [self.OUT]}),
            ],
            agg._ALL_CLAIMS_API: [],
            agg._PODS_API: [running_pod("p", "sf-a-0", "n01", release="sf"),
                            running_pod("p", "sf-b-0", "n06", release="sf"),
                            running_pod("p", "ingest", "n04"), running_pod("p", "viewer", "n06")],
            agg._SETS_API: [{"metadata": {"name": "sf.video", "generation": 1},
                             "spec": {"members": [{"flowID": self.PROG_A}, {"flowID": self.PROG_B}],
                                      "output": {"flowID": self.OUT}},
                             "status": {"nodes": ["n06"]}}],
        }
        p = mock.patch.object(agg, "k8s", FakeLists(self.lists))
        p.start()
        self.addCleanup(p.stop)

    def flow(self, g, flow_id):
        return next(f for f in g["flows"] if f["id"] == flow_id)

    def test_each_engine_writes_its_program_on_its_own_node(self):
        g = agg.mxl_graph()
        for flow_id, node in ((self.PROG_A, "n01"), (self.PROG_B, "n06")):
            f = self.flow(g, flow_id)
            self.assertEqual((f["producer"]["function"], f["producer"]["node"], f["originNode"]),
                             ("sf", node, node))

    def test_each_engine_reads_its_input_on_its_own_node(self):
        ends = self.flow(agg.mxl_graph(), self.INPUT)["consumers"]
        self.assertEqual(sorted((c["function"], c["node"]) for c in ends), [("sf", "n01"), ("sf", "n06")])

    def test_every_member_is_produced_by_its_switchframe(self):
        [s] = agg.mxl_graph()["sets"]
        self.assertEqual({m["producer"] for m in s["members"]}, {"sf"})
        self.assertEqual(s["readers"][0]["function"], "viewer")

    def test_an_engine_being_deleted_is_no_reader(self):
        self.lists[agg._PODS_API][1] = running_pod("p", "sf-b-0", "n06", release="sf", deleting=True)
        ends = self.flow(agg.mxl_graph(), self.INPUT)["consumers"]
        self.assertEqual([(c["function"], c["node"]) for c in ends], [("sf", "n01")])

    def test_engine_b_counts_only_with_redundancy(self):
        params = self.lists[agg._FUNCTIONS_API][0]["spec"]["parameters"]
        self.assertEqual(agg._switchframe_outputs("switchframe", params), [self.PROG_A, self.PROG_B])
        params["redundancy"]["enabled"] = False
        self.assertEqual(agg._switchframe_outputs("switchframe", params), [self.PROG_A])
        self.assertEqual(agg._switchframe_outputs("compositor", params), [])


class FlowMediaTest(unittest.TestCase):
    """What a preview tile's format header reads off the flow definition."""

    def test_transfer_characteristic_is_forwarded(self):
        d = video_flow("v")["spec"]["definition"]
        d.update(colorspace="BT2020", transfer_characteristic="PQ",
                 interlace_mode="progressive")
        media = agg.flow_media(d)
        self.assertEqual(media["transferCharacteristic"], "PQ")
        self.assertEqual(media["colorspace"], "BT2020")
        self.assertEqual(media["interlaceMode"], "progressive")

    def test_missing_transfer_characteristic_is_unknown_not_sdr(self):
        # The register defaults an absent value to SDR, but a header that
        # claimed SDR for a flow that never said so would be a guess.
        d = video_flow("v")["spec"]["definition"]
        self.assertIsNone(agg.flow_media(d)["transferCharacteristic"])


if __name__ == "__main__":
    unittest.main()
