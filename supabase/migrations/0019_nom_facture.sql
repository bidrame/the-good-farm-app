-- Nom complet du client pour les factures (le nom court reste celui de tous les jours),
-- et nom imprimé sur chaque facture, figé à la création (corrigeable ensuite).
alter table public.clients add column nom_facture text;
alter table public.factures add column client_nom text;
