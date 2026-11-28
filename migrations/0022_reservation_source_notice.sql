-- Create a new revision only for an existing synthetic development reservation policy.
INSERT INTO settings_revisions
  (id, setting_key, revision, value_json, state, author_id, created_at, published_at)
SELECT 'synthetic-reservation-policy-source-v2', 'reservation_policy', current.revision + 1,
  json_set(current.value_json, '$.noticeVersion', 'synthetic-development-v2'), 'published', current.author_id,
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM settings_revisions current
WHERE current.setting_key = 'reservation_policy' AND current.state = 'published'
  AND current.revision = (SELECT MAX(revision) FROM settings_revisions WHERE setting_key = 'reservation_policy' AND state = 'published')
  AND json_extract(current.value_json, '$.mode') = 'synthetic'
  AND json_extract(current.value_json, '$.noticeVersion') = 'synthetic-development-v1';
