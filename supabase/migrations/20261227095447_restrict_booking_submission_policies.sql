-- Submission checks must narrow the existing ownership policies. Permissive
-- policies are ORed together and would otherwise grant access across stores.
drop policy if exists ndjc_submitted_bookings_only on public.appointment_requests;
create policy ndjc_submitted_bookings_only on public.appointment_requests
as restrictive for select to anon, authenticated
using (
  ndjc_private.booking_is_submitted(id)
  or (
    public.can_chat_public_store(store_id, client_id)
    and ndjc_private.booking_is_active_hold(id)
  )
);

drop policy if exists ndjc_submitted_bookings_update on public.appointment_requests;
create policy ndjc_submitted_bookings_update on public.appointment_requests
as restrictive for update to anon, authenticated
using (ndjc_private.booking_is_submitted(id))
with check (ndjc_private.booking_is_submitted(id));
