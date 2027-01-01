-- SongRate: дозвіл видаляти СВОЇ оцінки (запусти один раз у Supabase → SQL Editor).
-- Чужі оцінки видалити не вийде.
drop policy if exists "ratings: delete own" on public.ratings;
create policy "ratings: delete own"
  on public.ratings for delete
  using (auth.uid()::text = user_id::text);
