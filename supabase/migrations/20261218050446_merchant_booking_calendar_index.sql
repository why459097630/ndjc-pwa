create index appointment_requests_merchant_calendar
  on public.appointment_requests (store_id, preferred_date, preferred_time, id);
