CREATE UNIQUE INDEX bill_payment_single_allocation
  ON bill_payment_allocations (payment_id);
