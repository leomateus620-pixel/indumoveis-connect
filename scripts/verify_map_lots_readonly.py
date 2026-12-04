"""Read-only RPC regression checks using an already authorized app session.

Run `lovable auth-session --json --self` first, then this script. It does not
create accounts, alter roles, or write application data. No payloads are logged.
"""
import asyncio
import hashlib
from playwright.async_api import async_playwright
from lovable_playwright_defaults import signed_in_context


async def main():
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=True)
        context = await signed_in_context(browser)
        page = await context.new_page()
        await page.goto("http://localhost:8080/", wait_until="domcontentloaded")
        result = await page.evaluate("""async () => {
          const { supabase } = await import('/src/integrations/supabase/client.ts');
          const user = await supabase.auth.getUser();
          if (!user.data.user || user.error) throw new Error('Authenticated session required');
          const editions = await supabase.from('editions').select('id').eq('is_active', true);
          if (editions.error || editions.data.length !== 1) throw new Error('Active edition required');
          const editionId = editions.data[0].id;
          const segments = [null, 'p1', 'p3', 'p8', 'p12', 'p13', 'p14', 'external', 'automobile'];
          const checks = [];
          const hashes = [];
          const normalize = value => JSON.stringify(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)));
          for (const segment of segments) {
            const params = {p_edition_id: editionId, p_segment: segment};
            const original = await supabase.rpc('get_commercial_lots', params);
            const mapped = await supabase.rpc('get_map_lots', params);
            if (original.error || mapped.error) throw new Error('RPC read failed');
            let sold = 0;
            let unchanged = 0;
            let preserved = original.data.length === mapped.data.length;
            for (let i = 0; i < original.data.length; i++) {
              const before = original.data[i];
              const after = mapped.data[i];
              if (!after || before.id !== after.id) {preserved = false; continue;}
              if (before.status === 'vendido' && before.deal?.id) {
                sold++;
                preserved &&= after.status === 'vendido' && /^[a-f0-9]{32}$/.test(after.saleGroupKey);
                const {status: oldStatus, ...oldRest} = before;
                const {status: newStatus, saleGroupKey, ...newRest} = after;
                preserved &&= normalize(oldRest) === normalize(newRest);
                hashes.push({editionId, dealId: before.deal.id, key: saleGroupKey});
              } else {
                unchanged++;
                preserved &&= normalize(before) === normalize(after);
              }
            }
            checks.push({segment, count: mapped.data.length, sold, unchanged, preserved});
          }
          const invalidSegment = await supabase.rpc('get_map_lots', {p_edition_id: editionId, p_segment: 'invalid'});
          const missingEdition = await supabase.rpc('get_map_lots', {p_edition_id: '00000000-0000-0000-0000-000000000000'});
          const defaultSegment = await supabase.rpc('get_map_lots', {p_edition_id: editionId});
          const anonymous = await fetch(supabase.supabaseUrl + '/rest/v1/rpc/get_map_lots', {
            method: 'POST',
            headers: {apikey: supabase.supabaseKey, 'Content-Type': 'application/json'},
            body: JSON.stringify({p_edition_id: editionId})
          });
          const anonymousBody = await anonymous.json();
          return {checks, hashes, invalidSegment: invalidSegment.error?.code,
            missingEdition: missingEdition.error?.code,
            anonymousDenied: !anonymous.ok && anonymousBody.code === '42501',
            defaultSegmentCount: defaultSegment.data?.length, defaultSegmentError: !!defaultSegment.error};
        }""")
        assert len(result["checks"]) == 9, "All supported segment filters must be checked"
        for check in result["checks"]:
            assert check["preserved"], "Ordering, existing fields, and non-sold lots must remain identical"
        total = result["checks"][0]
        assert total["sold"] > 0, "Checks must exercise actual sold lots"
        assert total["unchanged"] > 0, "Checks must exercise actual non-sold lots"
        assert total["count"] == sum(c["count"] for c in result["checks"][1:]), "Segment filters must partition inventory"
        for item in result["hashes"]:
            expected = hashlib.md5(f'{item["editionId"]}:{item["dealId"]}'.encode()).hexdigest()
            assert item["key"] == expected, "Grouping must use the edition and real deal without exposing UUIDs in the key"
        assert result["invalidSegment"] == "22023", "Invalid segments must be rejected"
        assert result["missingEdition"] == "22023", "Missing editions must be rejected"
        assert result["anonymousDenied"], "Anonymous execution must be rejected"
        assert not result["defaultSegmentError"], "Optional segment must default to null"
        assert result["defaultSegmentCount"] == total["count"], "Default segment must return the complete permitted inventory"
        print(f'PASS: 9 segment reads; {total["count"]} lots; {total["sold"]} sold; {total["unchanged"]} unchanged; masks, ordering, hashes, defaults, invalid inputs and anonymous denial verified.')
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())