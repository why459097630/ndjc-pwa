-- Public display and payment reservation must agree with the store's Stripe mode.
-- Do not change the required flag when the account is unavailable.
create or replace function ndjc_private.current_deposit(p_store text,p_dish uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('required',true,'amount_minor',x.amount,'currency',s.currency,
    'cancel_notice_hours',s.cancel_notice_hours,'available',x.amount is not null and
    coalesce(a.charges_enabled and a.payouts_enabled and a.details_submitted
      and a.stripe_mode=public.ndjc_stripe_store_mode(p_store),false))
  from public.dishes d join public.booking_deposit_settings s on s.store_id=d.store_id and s.enabled
  left join public.store_payment_accounts a on a.store_id=d.store_id
  cross join lateral (select ndjc_private.deposit_minor(coalesce(d.discount_price,d.price),s.currency,
    case when d.booking_deposit_mode='default' then s.default_mode else d.booking_deposit_mode end,
    case when d.booking_deposit_mode='default' then s.default_value else d.booking_deposit_value end) amount) x
  where d.store_id=p_store and d.id=p_dish and d.booking_deposit_required
$$;
