-- Routing applies only to clearly synthetic local menu rows.
UPDATE menu_item_revisions
SET preparation_station = CASE
  WHEN item_id IN ('item-sample-coffee', 'item-sample-herbal-drink') THEN 'beverage'
  ELSE 'food'
END
WHERE state = 'published'
  AND item_id IN (SELECT id FROM menu_items WHERE is_synthetic = 1);
