"""Join a clean QA load run to one JVM's monotonic ACK stage logs."""
import argparse
import json
import math
import re
from pathlib import Path


PATTERNS = {
    "ingest": re.compile(r"Telemetry ingest eventId=(\S+) receivedNs=(-?\d+) acceptedNs=(-?\d+) inserted=true"),
    "queue": re.compile(r"Telemetry ACK queued eventId=(\S+) pending=\d+ queuedNs=(-?\d+)"),
    "publish": re.compile(r"Telemetry ACK published to Paho eventId=(\S+) messageId=\d+ attempt=1 publishStartedNs=(-?\d+) publishReturnedNs=(-?\d+)"),
    "confirm": re.compile(r"Telemetry ACK PUBACK eventId=(\S+) attempt=1 pubAckNs=(-?\d+)"),
}


def distribution(samples):
    ordered = sorted(samples)
    return {
        key: round(ordered[math.ceil(len(ordered) * q) - 1], 3)
        for key, q in (("p50_ms", 0.5), ("p95_ms", 0.95), ("max_ms", 1))
    }


def summarize(events, backend):
    events = list(events)
    sent = [event["event_id"] for event in events if event["kind"] == "publish"]
    stored = [event for event in events if event["kind"] == "stored"]
    received = {event["event_id"]: event["elapsed_ms"] for event in stored}
    if not sent or len(sent) != len(set(sent)) or len(received) != len(stored) or set(received) != set(sent):
        raise ValueError("Expected one STORED ACK per published event_id")
    stages = {stage: {} for stage in PATTERNS}
    for line in backend:
        for stage, pattern in PATTERNS.items():
            match = pattern.search(line)
            if match and match[1] in received:
                if match[1] in stages[stage]:
                    raise ValueError(f"Ambiguous {stage} for {match[1]}")
                stages[stage][match[1]] = tuple(map(int, match.groups()[1:]))
    if any(set(rows) != set(sent) for rows in stages.values()):
        raise ValueError("Missing timing stage for one or more event_ids")

    intervals = {name: [] for name in (
        "callback_to_commit", "commit_to_queue", "queue_to_publish", "publish_call_to_puback",
    )}
    for event in sent:
        arrival, accepted = stages["ingest"][event]
        queued, = stages["queue"][event]
        publish, _ = stages["publish"][event]
        confirmed, = stages["confirm"][event]
        if not arrival <= accepted <= queued <= publish <= confirmed:
            raise ValueError(f"Non-monotonic JVM timing for {event}")
        for values, start, end in zip(intervals.values(),
                                     (arrival, accepted, queued, publish),
                                     (accepted, queued, publish, confirmed)):
            values.append((end - start) / 1_000_000)
    return {"samples": len(sent), "backend_intervals": {
        name: distribution(values) for name, values in intervals.items()
    }, "collector_publish_to_stored": distribution(received.values())}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--events", type=Path, required=True)
    parser.add_argument("--backend", type=Path, required=True)
    args = parser.parse_args()
    with args.events.open(encoding="utf-8-sig") as events, args.backend.open(encoding="utf-8-sig") as backend:
        print(json.dumps(summarize(map(json.loads, events), backend), indent=2))
