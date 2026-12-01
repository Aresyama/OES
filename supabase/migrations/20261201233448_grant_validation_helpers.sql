-- CHECK constraints call these pure, immutable validators (no table access),
-- so every role that writes the constrained columns must be able to execute
-- them. Found by the Phase 004 authorization tests: without this, attendee
-- profile and registrant writes failed with "permission denied for function".
grant execute on function private.is_email(text) to authenticated, service_role;
grant execute on function private.is_http_url(text) to authenticated, service_role;
grant execute on function private.is_hex_color(text) to authenticated, service_role;
grant execute on function private.is_slug(text) to authenticated, service_role;
