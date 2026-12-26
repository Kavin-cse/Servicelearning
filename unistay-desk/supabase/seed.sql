begin;
insert into public.settings(id) values(true) on conflict do nothing;
insert into public.rent_rates(sharing_type,monthly_amount) values(2,12000),(3,9000) on conflict do nothing;
insert into public.rooms(id,floor)
select (f*100+r)::smallint,f::smallint from generate_series(1,6) f cross join generate_series(1,8) r
on conflict do nothing;
-- Intentionally no beds, residents, payments, or staff passwords in the seed.
insert into public.amenities(slug,name,description,quantity,floor,display_order) values
 ('meals','Three meals daily','Breakfast, lunch and dinner included in monthly rent.',3,null,1),
 ('snacks','Evening snacks','Snacks served at 5:30 PM.',null,null,2),
 ('wifi','Unlimited internet','Unlimited internet included in monthly rent.',null,null,3),
 ('power','Power included','Power included in monthly rent.',null,null,4),
 ('gym','Gym','Shared gym on the top floor.',1,6,5),
 ('washing-machines','Washing machines','Four shared washing machines on the top floor.',4,6,6),
 ('drying-area','Clothes drying area','Shared clothes drying area on the top floor.',1,6,7)
on conflict (slug) do nothing;
commit;
