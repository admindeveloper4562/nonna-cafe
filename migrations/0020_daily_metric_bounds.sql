CREATE TRIGGER daily_metric_revision_value_bounds
BEFORE INSERT ON daily_metric_revisions
WHEN (NEW.revenue_satang IS NOT NULL AND (typeof(NEW.revenue_satang) <> 'integer' OR NEW.revenue_satang > 1000000000000))
  OR (NEW.food_revenue_satang IS NOT NULL AND (typeof(NEW.food_revenue_satang) <> 'integer' OR NEW.food_revenue_satang > 1000000000000))
  OR (NEW.beverage_revenue_satang IS NOT NULL AND (typeof(NEW.beverage_revenue_satang) <> 'integer' OR NEW.beverage_revenue_satang > 1000000000000))
  OR (NEW.ad_cost_satang IS NOT NULL AND (typeof(NEW.ad_cost_satang) <> 'integer' OR NEW.ad_cost_satang > 1000000000000))
  OR (NEW.operating_expense_satang IS NOT NULL AND (typeof(NEW.operating_expense_satang) <> 'integer' OR NEW.operating_expense_satang > 1000000000000))
  OR (NEW.guests IS NOT NULL AND (typeof(NEW.guests) <> 'integer' OR NEW.guests > 1000000000))
  OR (NEW.transactions IS NOT NULL AND (typeof(NEW.transactions) <> 'integer' OR NEW.transactions > 1000000000))
BEGIN
  SELECT RAISE(ABORT, 'daily metric value is outside the accepted integer range');
END;
