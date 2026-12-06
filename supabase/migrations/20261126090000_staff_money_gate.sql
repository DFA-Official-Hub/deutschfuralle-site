-- R5 money gate: discount / scholarship / refund records are money. Staff may read them only with
-- record_payments or discounts_refunds (admins always). view_students alone (the Teacher preset) no longer
-- reads public.fee_adjustments from the browser. Same rule as the admission function (prologic.canSeeMoney).
-- No new flag. Re-runnable.
drop policy if exists adj_staff_select on public.fee_adjustments;
create policy adj_staff_select on public.fee_adjustments for select to authenticated
  using ((select private.is_admin()) or (select private.staff_can('discounts_refunds')) or (select private.staff_can('record_payments')));
