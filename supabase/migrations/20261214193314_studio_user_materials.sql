-- Independent copies of named exterior finishes. Match the Studio preview gate.
create table public.studio_user_materials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('lap','bb','shingle','paint','stucco','parged','trim','brick','stone','roof')),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 40),
  color text not null check (color ~ '^#[a-fA-F0-9]{6}$'),
  pattern text check (char_length(pattern) <= 48),
  mortar text check (mortar ~ '^#[a-fA-F0-9]{6}$'),
  rev integer not null default 1 check (rev > 0)
);

create unique index studio_user_materials_name
  on public.studio_user_materials (user_id, kind, lower(name));

alter table public.studio_user_materials enable row level security;
revoke all on table public.studio_user_materials from public, anon, authenticated;
grant select, delete on table public.studio_user_materials to authenticated;
grant insert (kind, name, color, pattern, mortar),
      update (name, color, pattern, mortar, rev)
  on table public.studio_user_materials to authenticated;

create policy "Manage own Studio materials" on public.studio_user_materials
  for all to authenticated
  using (user_id = (select auth.uid()) and (select public.has_role(auth.uid(), 'admin'::public.app_role)))
  with check (user_id = (select auth.uid()) and (select public.has_role(auth.uid(), 'admin'::public.app_role)));
