export function aggregateOrderStatus(db: D1Database, orderId: string) {
  const next = `CASE
    WHEN NOT EXISTS (SELECT 1 FROM order_items WHERE order_id = ? AND status NOT IN ('delivered', 'rejected', 'cancelled'))
      AND EXISTS (SELECT 1 FROM order_items WHERE order_id = ? AND status = 'delivered') THEN 'delivered'
    WHEN NOT EXISTS (SELECT 1 FROM order_items WHERE order_id = ? AND status NOT IN ('ready', 'delivered')) THEN 'ready'
    WHEN EXISTS (SELECT 1 FROM order_items WHERE order_id = ? AND status IN ('ready', 'delivered')) THEN 'partially_ready'
    WHEN EXISTS (SELECT 1 FROM order_items WHERE order_id = ? AND status = 'preparing') THEN 'preparing'
    WHEN EXISTS (SELECT 1 FROM order_items WHERE order_id = ? AND status = 'accepted') THEN 'accepted'
    WHEN NOT EXISTS (SELECT 1 FROM order_items WHERE order_id = ? AND status NOT IN ('rejected', 'cancelled')) THEN 'rejected'
    ELSE 'submitted' END`;
  return db.prepare(`UPDATE orders SET status = (${next}), revision = revision + 1 WHERE id = ? AND status <> (${next})`)
    .bind(orderId, orderId, orderId, orderId, orderId, orderId, orderId,
      orderId, orderId, orderId, orderId, orderId, orderId, orderId, orderId);
}
