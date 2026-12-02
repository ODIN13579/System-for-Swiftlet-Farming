\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE
  target_device bigint;
  target_zone bigint;
BEGIN
  IF current_database() !~ '^swiftletcare_final_validation_wokwi_[0-9]+$' THEN
    RAISE EXCEPTION 'Expected a dedicated Wokwi QA database';
  END IF;
  SELECT d.id, z.id INTO STRICT target_device, target_zone
  FROM swiftletcare.devices d JOIN swiftletcare.zones z ON z.id=d.zone_id
  JOIN swiftletcare.houses h ON h.id=z.house_id
  WHERE d.device_id='ESP32-LOCAL' AND d.type='ESP32' AND d.enabled AND z.active AND h.active;
  LOCK TABLE swiftletcare.actuators IN SHARE ROW EXCLUSIVE MODE;
  INSERT INTO swiftletcare.actuators(device_id,kind)
  SELECT target_device, kinds.kind FROM (VALUES ('FAN'),('MIST'),('HEATER'),('AMPLIFIER')) kinds(kind)
  WHERE NOT EXISTS (SELECT 1 FROM swiftletcare.actuators a WHERE a.device_id=target_device AND a.kind=kinds.kind);
  INSERT INTO swiftletcare.zone_configs(zone_id,humidity_on,humidity_off,temp_min,temp_max)
  VALUES (target_zone,75,80,26,31) ON CONFLICT (zone_id) DO NOTHING;
END $$;
COMMIT;
