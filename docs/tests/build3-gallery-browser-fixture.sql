\set ON_ERROR_STOP on
BEGIN;
DO $$
BEGIN
  IF current_database() !~ '^swiftletcare_remediation_browser_[0-9]+$' THEN
    RAISE EXCEPTION 'Expected an isolated remediation browser database';
  END IF;
  IF (SELECT count(*) FROM swiftletcare.houses WHERE name='Local test house') <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one local seed house';
  END IF;
  IF EXISTS (SELECT 1 FROM swiftletcare.zones WHERE name='Gallery acceptance QA') THEN
    RAISE EXCEPTION 'Gallery fixture already installed';
  END IF;
END $$;

WITH gallery AS (
  INSERT INTO swiftletcare.zones(house_id,name,active)
  SELECT id,'Gallery acceptance QA',true FROM swiftletcare.houses WHERE name='Local test house'
  RETURNING id
), cameras AS (
  INSERT INTO swiftletcare.devices(zone_id,device_id,name,type,enabled)
  SELECT gallery.id,'GALLERY-QA-'||n,'Gallery camera '||n,'CAMERA',true
  FROM gallery CROSS JOIN generate_series(1,7) AS n
  RETURNING id,zone_id,device_id
), images AS (
  INSERT INTO swiftletcare.ai_snapshots(camera_id,media_type,image_bytes,byte_size,sha256)
  SELECT cameras.id,'image/jpeg',fixture.bytes,octet_length(fixture.bytes),
         encode(sha256(fixture.bytes),'hex')
  FROM cameras
  CROSS JOIN LATERAL (SELECT CASE WHEN cameras.device_id='GALLERY-QA-7'
     THEN decode('00','hex') ELSE decode(:'jpeg_base64','base64') END AS bytes) fixture
  RETURNING id,camera_id
)
INSERT INTO swiftletcare.alerts(zone_id,device_id,snapshot_id,type,level,status,message,created_at,handled_at)
SELECT cameras.zone_id,cameras.id,images.id,'PREDATOR','CRITICAL','RESOLVED',
       'QA gallery '||right(cameras.device_id,1),
       now()-make_interval(mins => 20-right(cameras.device_id,1)::integer),now()
FROM images JOIN cameras ON cameras.id=images.camera_id;
COMMIT;
