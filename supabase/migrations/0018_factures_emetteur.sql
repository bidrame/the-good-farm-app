-- Qui a établi la facture (nom et téléphone figés au moment de la facture, imprimés dessus).
alter table public.factures add column emetteur jsonb;
-- Tampon « PAYÉ » apposé sur la facture, au choix de celui qui la remplit.
alter table public.factures add column tampon_paye boolean not null default false;
