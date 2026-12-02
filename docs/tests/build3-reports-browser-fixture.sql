\set ON_ERROR_STOP on
BEGIN;
DO $$
BEGIN
  IF current_database() !~ '^swiftletcare_remediation_browser_[0-9]+$' THEN
    RAISE EXCEPTION 'Expected an isolated remediation browser database';
  END IF;
  IF (SELECT count(*) FROM swiftletcare.devices d
      JOIN swiftletcare.zones z ON z.id=d.zone_id
      JOIN swiftletcare.houses h ON h.id=z.house_id
      WHERE h.name='Local test house' AND z.name='Local test zone'
        AND d.device_id='ESP32-LOCAL' AND d.enabled) <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one local seed ESP32';
  END IF;
END $$;

INSERT INTO swiftletcare.telemetry
  (device_id,event_id,timestamp,received_at,temperature,humidity,co2,light,sensor_status)
SELECT d.id, sample.event_id, sample.observed_at, sample.observed_at,
       sample.temperature, 80, NULL, NULL, 'OK'
FROM swiftletcare.devices d
JOIN swiftletcare.zones z ON z.id=d.zone_id
JOIN swiftletcare.houses h ON h.id=z.house_id
CROSS JOIN (VALUES
    ('remediation-reports-01', TIMESTAMPTZ '2026-11-29 01:10:00+00', 20),
    ('remediation-reports-02', TIMESTAMPTZ '2026-11-29 01:40:00+00', 30)
) AS sample(event_id,observed_at,temperature)
WHERE h.name='Local test house' AND z.name='Local test zone' AND d.device_id='ESP32-LOCAL'
ON CONFLICT (device_id,event_id) DO NOTHING;
COMMIT;

SELECT count(temperature) AS sample_count, avg(temperature) AS avg_temperature,
       min(temperature) AS min_temperature, max(temperature) AS max_temperature
FROM swiftletcare.telemetry
WHERE event_id IN ('remediation-reports-01','remediation-reports-02');
