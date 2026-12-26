begin;
-- Render only the public amenity fields on the server. Do not add another
-- anonymous table grant or non-aggregate public function.
grant select (slug,name,description,display_order) on public.amenities to service_role;
commit;
