import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("audit_ack_timing", Path(__file__).with_name("audit-ack-timing.py"))
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)


class AckTimingTest(unittest.TestCase):
    def setUp(self):
        self.events = [
            {"kind": "publish", "event_id": "qa-1"},
            {"kind": "stored", "event_id": "qa-1", "elapsed_ms": 8},
        ]
        self.lines = [
            "Telemetry ACK PUBACK eventId=qa-1 attempt=1 pubAckNs=7000000",
            "Telemetry ingest eventId=qa-1 receivedNs=1000000 acceptedNs=2000000 inserted=true",
            "Telemetry ACK queued eventId=qa-1 pending=2 queuedNs=3000000",
            "Telemetry ACK published to Paho eventId=qa-1 messageId=10 attempt=1 publishStartedNs=6000000 publishReturnedNs=8000000",
        ]

    def test_correlates_out_of_order_logs_and_streamed_collector(self):
        result = audit.summarize(iter(self.events), iter(self.lines))
        self.assertEqual(result["samples"], 1)
        self.assertEqual(result["backend_intervals"]["queue_to_publish"]["p95_ms"], 3)
        self.assertEqual(result["backend_intervals"]["publish_call_to_puback"]["max_ms"], 1)

    def test_rejects_incomplete_or_duplicate_stage(self):
        with self.assertRaisesRegex(ValueError, "Missing timing"):
            audit.summarize(self.events, self.lines[:-1])
        with self.assertRaisesRegex(ValueError, "Ambiguous queue"):
            audit.summarize(self.events, self.lines + [self.lines[2]])
