// @vitest-environment node
import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'

it('numérote les factures par année, sans jamais changer un numéro, réservé aux comptes autorisés', async () => {
  const db = new PGlite()
  await db.exec(`create schema auth; create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as
      $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    create role anon nologin; create role authenticated nologin; grant usage on schema public, auth to anon, authenticated;`)
  for (const f of readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort()) await db.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'))
  await db.exec(`grant all on all tables in schema public to anon, authenticated;
    insert into clients (id, nom) values ('00000000-0000-0000-0000-0000000000c1', 'Dame');
    insert into factures (id, date, client_id, montant) values
      ('00000000-0000-0000-0000-0000000000f1', '2026-11-30', '00000000-0000-0000-0000-0000000000c1', 1000),
      ('00000000-0000-0000-0000-0000000000f2', '2026-12-01', '00000000-0000-0000-0000-0000000000c1', 2000),
      ('00000000-0000-0000-0000-0000000000f3', '2027-01-02', '00000000-0000-0000-0000-0000000000c1', 3000);
    update reglages set facturation = '{"ninea": "123"}';`)
  const num = async () => (await db.query<{ numero: string }>(`select numero from factures order by date`)).rows.map((r) => r.numero)
  expect(await num()).toEqual(['TGF-2026-0001', 'TGF-2026-0002', 'TGF-2027-0001'])
  // Un renvoi depuis un téléphone (upsert) sans numéro, ou avec un autre, ne le change pas.
  await db.exec(`insert into factures (id, date, client_id, montant, numero) values ('00000000-0000-0000-0000-0000000000f2', '2026-12-01', '00000000-0000-0000-0000-0000000000c1', 2500, null)
    on conflict (id) do update set montant = excluded.montant, numero = excluded.numero;
    update factures set numero = 'X' where id = '00000000-0000-0000-0000-0000000000f1';`)
  expect(await num()).toEqual(['TGF-2026-0001', 'TGF-2026-0002', 'TGF-2027-0001'])
  await expect(db.exec(`insert into factures (date, echeance, client_id, montant) values ('2026-12-05', '2026-12-01', '00000000-0000-0000-0000-0000000000c1', 1)`)).rejects.toThrow()
  await db.exec(`set role authenticated; set request.jwt.claims = '{"email":"intrus@example.com"}';`)
  expect((await db.query(`select * from factures`)).rows).toEqual([])
  await db.exec('reset role')
  await db.close()
})
