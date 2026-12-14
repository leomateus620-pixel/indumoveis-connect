DO $$
BEGIN
  IF to_regprocedure('public.get_agenda_people()') IS NULL THEN
    RAISE EXCEPTION 'PR40 verify: public.get_agenda_people() ausente';
  END IF;
  IF to_regclass('public.agenda_push_deliveries') IS NULL THEN
    RAISE EXCEPTION 'PR40 verify: tabela public.agenda_push_deliveries ausente';
  END IF;
  IF NOT (SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = 'public.agenda_push_deliveries'::regclass) THEN
    RAISE EXCEPTION 'PR40 verify: RLS desabilitada em public.agenda_push_deliveries';
  END IF;
  IF to_regprocedure('public.claim_agenda_push_batch(boolean,integer)') IS NULL THEN
    RAISE EXCEPTION 'PR40 verify: public.claim_agenda_push_batch(boolean,integer) ausente';
  END IF;
  IF to_regprocedure('public.get_commercial_details(uuid,text)') IS NULL
     OR position('openInstallmentCount' IN pg_get_functiondef('public.get_commercial_details(uuid,text)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION 'PR40 verify: projeção openInstallmentCount ausente em public.get_commercial_details(uuid,text)';
  END IF;
END $$;