DO $$
BEGIN
  IF to_regclass('public.commercial_2027_review_v') IS NULL
    OR to_regclass('public.finance_contracts_v') IS NULL
    OR to_regprocedure('public.get_finance_ledger(uuid)') IS NULL
    OR to_regprocedure('public.finance_schedule_sale(uuid,uuid,uuid,jsonb,text)') IS NULL
    OR to_regprocedure('public.finance_receive_installment(uuid,uuid,uuid,date,bigint,bigint,bigint,text,text)') IS NULL
    OR position('commercial_sale_block' in pg_get_functiondef('public.preview_guided_sale'::regproc)) = 0
    OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.payments'::regclass AND tgname='finance_guard_receipt' AND tgenabled='O') THEN
    RAISE EXCEPTION 'PR43 - objetos de conciliação ou financeiro ausentes';
  END IF;
  IF (SELECT count(*) FROM pg_class WHERE oid IN ('public.commercial_hold_resolutions'::regclass,
    'public.commercial_control_evidence'::regclass,'public.finance_schedule_log'::regclass,
    'public.finance_receipt_log'::regclass) AND relrowsecurity) <> 4
    OR has_function_privilege('authenticated','public.reconcile_commercial_2027(uuid,uuid,jsonb,uuid)','EXECUTE')
    OR has_function_privilege('anon','public.get_finance_ledger(uuid)','EXECUTE')
    OR has_table_privilege('authenticated','public.finance_receipt_log','SELECT')
    OR has_table_privilege('authenticated','public.commercial_control_evidence','SELECT') THEN
    RAISE EXCEPTION 'PR43 - revisar permissões';
  END IF;
END $$;