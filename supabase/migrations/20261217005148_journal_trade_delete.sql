begin;

grant delete on public.journal_trades to authenticated;

create policy journal_trades_owner_delete on public.journal_trades
for delete to authenticated
using (user_id = (select auth.uid()));

commit;
