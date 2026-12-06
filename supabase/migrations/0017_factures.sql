-- Facturation : factures numérotées par année, et identité de l'entreprise (NINEA, RCCM, signature…) dans les réglages.
-- L'identité et la signature restent dans la base, protégées par les comptes : jamais dans le code (dépôt public).

alter table public.reglages add column facturation jsonb;

create table public.factures (
  id uuid primary key default gen_random_uuid(),
  -- Attribué par la base à l'enregistrement (TGF-2026-0001), pour que deux téléphones ne prennent jamais le même.
  numero text,
  date date not null,
  echeance date,
  client_id uuid not null references public.clients (id),
  -- [{ designation, quantite, unite, prix_unitaire, transaction_id? }]
  lignes jsonb not null default '[]',
  montant bigint not null check (montant >= 0),
  observation text,
  cree_le timestamptz not null default now(),
  cree_par uuid default auth.uid(),
  modifie_le timestamptz,
  modifie_par uuid,
  supprime_le timestamptz,
  check (echeance is null or echeance >= date)
);
create unique index factures_numero on public.factures (numero);
create index factures_client on public.factures (client_id);

create or replace function public.f_numero_facture() returns trigger
language plpgsql set search_path = '' as $$
declare
  prefixe text;
  suivant integer;
begin
  if tg_op = 'UPDATE' then
    -- Le numéro ne change jamais une fois donné.
    new.numero := old.numero;
    return new;
  end if;
  if new.numero is not null then
    return new;
  end if;
  prefixe := 'TGF-' || to_char(new.date, 'YYYY') || '-';
  perform pg_advisory_xact_lock(hashtext('factures_numero'));
  select coalesce(max(substring(numero from length(prefixe) + 1)::integer), 0) + 1 into suivant
    from public.factures where numero like prefixe || '%';
  new.numero := prefixe || lpad(suivant::text, 4, '0');
  return new;
end $$;

create trigger factures_numero before insert or update on public.factures for each row execute function public.f_numero_facture();
create trigger factures_audit before update on public.factures for each row execute function public.f_audit();
alter table public.factures enable row level security;
create policy connectes on public.factures for all to authenticated using (prive.est_autorise()) with check (prive.est_autorise());
