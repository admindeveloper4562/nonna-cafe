DROP TRIGGER order_item_insert_guard;
CREATE TRIGGER order_item_insert_guard
BEFORE INSERT ON order_items
WHEN NOT EXISTS (
  SELECT 1 FROM orders order_row
  JOIN menu_items item ON item.id = NEW.menu_item_id AND item.published_revision = NEW.menu_revision
    AND item.archived_at IS NULL AND item.is_synthetic = NEW.is_synthetic
  JOIN menu_item_revisions revision ON revision.item_id = item.id AND revision.revision = NEW.menu_revision
    AND revision.state = 'published' AND revision.available = 1 AND revision.sold_out = 0
    AND revision.price_satang + COALESCE((
      SELECT SUM(json_extract(selected.value, '$.addPriceSatang'))
      FROM json_each(NEW.option_snapshot_json) selected
    ), 0) = NEW.unit_price_satang
    AND revision.preparation_station = NEW.preparation_station
  JOIN menu_categories category ON category.id = revision.category_id AND category.active = 1
    AND category.state = 'published' AND category.published_revision IS NOT NULL AND category.archived_at IS NULL
    AND category.is_synthetic = NEW.is_synthetic
  JOIN menu_translations translation ON translation.item_id = item.id AND translation.revision = NEW.menu_revision
    AND translation.locale = NEW.locale AND translation.name = NEW.item_name_snapshot AND translation.state = 'published'
  WHERE order_row.id = NEW.order_id AND order_row.status = 'building' AND order_row.is_synthetic = NEW.is_synthetic
    AND json_array_length(NEW.option_snapshot_json) = (
      SELECT COUNT(DISTINCT json_extract(selected.value, '$.id')) FROM json_each(NEW.option_snapshot_json) selected
    )
    AND NOT EXISTS (
      SELECT 1 FROM json_each(NEW.option_snapshot_json) selected
      WHERE json_type(selected.value) <> 'object'
        OR json_type(selected.value, '$.id') <> 'text'
        OR json_type(selected.value, '$.nameTh') <> 'text'
        OR json_type(selected.value, '$.nameEn') <> 'text'
        OR json_type(selected.value, '$.addPriceSatang') <> 'integer'
        OR NOT EXISTS (
        SELECT 1 FROM json_each(revision.option_choices_json) available
        WHERE json_extract(available.value, '$.id') = json_extract(selected.value, '$.id')
          AND json_extract(available.value, '$.nameTh') = json_extract(selected.value, '$.nameTh')
          AND json_extract(available.value, '$.nameEn') = json_extract(selected.value, '$.nameEn')
          AND json_extract(available.value, '$.addPriceSatang') = json_extract(selected.value, '$.addPriceSatang')
      )
    )
)
BEGIN
  SELECT RAISE(ABORT, 'menu_item_not_available_for_order');
END;
