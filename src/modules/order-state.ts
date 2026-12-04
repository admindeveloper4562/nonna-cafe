export function aggregateOrderStatus(db: D1Database, orderId: string, synthetic?: boolean) {
  const scope = synthetic === false ? " AND is_synthetic = 0" : "";
  const orderScope = synthetic === false ? " AND is_synthetic = 0" : "";
  const next = `CASE
    WHEN NOT EXISTS (SELECT 1 FROM order_items WHERE order_id = ?${scope} AND status NOT IN ('delivered', 'rejected', 'cancelled'))
      AND EXISTS (SELECT 1 FROM order_items WHERE order_id = ?${scope} AND status = 'delivered') THEN 'delivered'
    WHEN NOT EXISTS (SELECT 1 FROM order_items WHERE order_id = ?${scope} AND status NOT IN ('ready', 'delivered')) THEN 'ready'
    WHEN EXISTS (SELECT 1 FROM order_items WHERE order_id = ?${scope} AND status IN ('ready', 'delivered')) THEN 'partially_ready'
    WHEN EXISTS (SELECT 1 FROM order_items WHERE order_id = ?${scope} AND status = 'preparing') THEN 'preparing'
    WHEN EXISTS (SELECT 1 FROM order_items WHERE order_id = ?${scope} AND status = 'accepted') THEN 'accepted'
    WHEN NOT EXISTS (SELECT 1 FROM order_items WHERE order_id = ?${scope} AND status NOT IN ('rejected', 'cancelled')) THEN 'rejected'
    ELSE 'submitted' END`;
  const ids = () => Array.from({ length: 7 }, () => orderId);
  return db.prepare(`UPDATE orders SET status = (${next}), revision = revision + 1 WHERE id = ?${orderScope} AND status <> (${next})`)
    .bind(...ids(), orderId, ...ids());
}
