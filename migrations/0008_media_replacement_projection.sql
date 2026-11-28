CREATE VIEW media_replacement_projection AS
WITH RECURSIVE chain (old_media_id, new_media_id, depth) AS (
  SELECT old_media_id, new_media_id, 1 FROM media_replacements
  UNION ALL
  SELECT chain.old_media_id, replacement.new_media_id, chain.depth + 1
  FROM chain
  JOIN media_replacements replacement ON replacement.old_media_id = chain.new_media_id
  WHERE chain.depth < 32
)
SELECT chain.old_media_id, chain.new_media_id
FROM chain
WHERE NOT EXISTS (
  SELECT 1 FROM media_replacements replacement WHERE replacement.old_media_id = chain.new_media_id
);
