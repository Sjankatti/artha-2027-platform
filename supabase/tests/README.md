# Database tests

`workflow_test.sql` exercises the full paper lifecycle and the RLS boundaries end to end:
draft → submit (atomic `ARTHA2027-001` ID) → reviewer assignment → blind review → admin decision →
released reviews (no confidential comments) → camera-ready → verified publication → certificate issue →
public verification, plus negative tests (author cannot change status, reviewer cannot decide, other users
and anonymous visitors cannot see papers/registrations, publishing is blocked until verification).

Run it against a **disposable** database after applying migrations and seed:

```bash
psql "$DATABASE_URL" -f supabase/tests/workflow_test.sql
```

It simulates Supabase Auth by setting `request.jwt.claim.sub` and switching to the `authenticated`/`anon` roles.
Never run it against production — it inserts test users.
