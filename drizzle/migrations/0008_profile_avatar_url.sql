alter table public.profiles add column if not exists avatar_url text;
comment on column public.profiles.avatar_url is 'Foto opcional do perfil (URL de imagem do sistema).';