import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
let db;
const ids = {
  admin: "10000000-0000-4000-8000-000000000001",
  alice: "10000000-0000-4000-8000-000000000002",
  bob: "10000000-0000-4000-8000-000000000003",
  pending: "10000000-0000-4000-8000-000000000004",
  outsider: "10000000-0000-4000-8000-000000000005",
  revoked: "10000000-0000-4000-8000-000000000006",
  unverified: "10000000-0000-4000-8000-000000000007",
};
async function as(role, id, sql, params = []) {
  await db.exec(`reset role; set role ${role};`);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
    id ?? "",
  ]);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec("reset role");
  }
}
async function denied(fn) {
  await assert.rejects(fn);
}
before(async () => {
  db = new PGlite();
  await db.exec(`
 create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create schema storage;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,is_anonymous boolean default false);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to anon,authenticated,service_role;
 grant execute on function auth.uid() to anon,authenticated,service_role;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
 alter table storage.objects enable row level security;
 grant usage on schema storage to anon,authenticated,service_role;
 grant all on storage.objects to anon,authenticated,service_role;
 create policy broad_fixture_policy on storage.objects for all to anon,authenticated using(true) with check(true);
 `);
  // Snapshot of the existing OTW schema: verify both apps coexist in one project.
  await db.exec(
    await readFile(
      new URL("./fixtures/otw-schema.sql", import.meta.url),
      "utf8",
    ),
  );
  await db.exec(
    await readFile(
      new URL(
        "../supabase/migrations/202612280001_catalog.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await db.exec(
    await readFile(
      new URL(
        "../supabase/migrations/202612290001_letters_only_usernames.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await db.exec(await readFile(new URL("../supabase/migrations/202612300001_reusable_publication_slots.sql", import.meta.url), "utf8"));
  await db.exec(await readFile(new URL("../supabase/migrations/202701010001_owner_only_photo_deletion.sql", import.meta.url), "utf8"));
  for (const [name, id] of Object.entries(ids)) {
    await db.query(
      "insert into auth.users(id,email,email_confirmed_at) values($1,$2,$3)",
      [
        id,
        `${name}@example.test`,
        ["pending", "unverified"].includes(name)
          ? null
          : new Date().toISOString(),
      ],
    );
    if (name === "outsider") continue;
    await db.query(
      "insert into public.catalog_profiles(id,username,acknowledged_at,role,status) values($1,$2,$3,$4,$5)",
      [
        id,
        name === "pending" ? null : name,
        name === "pending" ? null : new Date().toISOString(),
        name === "admin" ? "admin" : "contributor",
        name === "pending"
          ? "invited"
          : name === "revoked"
            ? "revoked"
            : "active",
      ],
    );
  }
  await db.query(
    "insert into public.catalog_invitations(email,auth_user_id) values($1,$2)",
    ["pending@example.test", ids.pending],
  );
});
after(async () => {
  await db?.close();
});

async function asset(owner, status = "validated") {
  const {
    rows: [row],
  } = await db.query(
    "insert into public.catalog_image_uploads(owner_id,expected_size,status,width,height) values($1,100,$2,1200,800) returning path",
    [owner, status],
  );
  return row.path;
}
async function publish(owner, date = "2025-03-01", path) {
  return as(
    "authenticated",
    owner,
    "insert into public.catalog_submissions(contributor_id,photo_date,description,image_path) values($1,$2,'A photograph',$3) returning *",
    [owner, date, path ?? (await asset(owner))],
  );
}
test("public readers cannot see private profile fields, invitations, or publication ledger", async () => {
  await as("anon", null, "select id,username from public.catalog_profiles");
  for (const table of [
    "catalog_profiles",
    "catalog_invitations",
    "catalog_publications",
  ])
    await denied(() => as("anon", null, `select * from public.${table}`));
  await denied(() =>
    as(
      "authenticated",
      ids.alice,
      "select public.catalog_prepare_first_admin('x@example.test')",
    ),
  );
  await denied(() =>
    as(
      "authenticated",
      ids.alice,
      "update public.catalog_profiles set role='admin' where id=$1",
      [ids.alice],
    ),
  );
});
test("onboarding requires a matching verified invitation, acknowledgement, and unique username", async () => {
  await denied(() =>
    as(
      "authenticated",
      ids.outsider,
      "select public.catalog_complete_profile('Outside',true)",
    ),
  );
  await denied(() =>
    as(
      "authenticated",
      ids.pending,
      "select public.catalog_complete_profile('NewUser',true)",
    ),
  );
  await db.query("update auth.users set email_confirmed_at=now() where id=$1", [
    ids.pending,
  ]);
  await denied(() =>
    as(
      "authenticated",
      ids.pending,
      "select public.catalog_complete_profile('NewUser',false)",
    ),
  );
  await denied(() =>
    as(
      "authenticated",
      ids.pending,
      "select public.catalog_complete_profile('ALICE',true)",
    ),
  );
  await db.query(
    "update auth.users set email='wrong@example.test' where id=$1",
    [ids.pending],
  );
  await denied(() =>
    as(
      "authenticated",
      ids.pending,
      "select public.catalog_complete_profile('NewUser',true)",
    ),
  );
  await db.query(
    "update auth.users set email='pending@example.test' where id=$1",
    [ids.pending],
  );
  for (const value of [
    "New_User",
    "New-User",
    "New5",
    "New User",
    "",
    "A".repeat(33),
  ]) {
    await denied(() =>
      as(
        "authenticated",
        ids.pending,
        "select public.catalog_complete_profile($1,true)",
        [value],
      ),
    );
  }
  await as(
    "authenticated",
    ids.pending,
    "select public.catalog_complete_profile('NewUser',true)",
  );
});
test("publication requires active verified membership and an owned processed image", async () => {
  for (const id of [ids.outsider, ids.revoked, ids.unverified]) {
    if (id !== ids.outsider) await denied(() => publish(id));
    await denied(() =>
      as(
        "authenticated",
        id,
        "select * from public.catalog_reserve_image_upload(100)",
      ),
    );
  }
  const image = await asset(ids.alice);
  await denied(() => publish(ids.bob, "2025-03-01", image));
  await denied(async () =>
    publish(ids.alice, "2025-03-01", await asset(ids.alice, "pending")),
  );
  const {
    rows: [entry],
  } = await publish(ids.alice, "2025-03-01", image);
  assert.equal(entry.width, 1200);
  const other = await as(
    "authenticated",
    ids.bob,
    "update public.catalog_submissions set description='Wrong' where id=$1 returning id",
    [entry.id],
  );
  assert.equal(other.rows.length, 0);
});
test("backdating and December/January use separate annual allowances", async () => {
  await publish(ids.alice, "2023-12-31");
  await publish(ids.alice, "2024-01-01");
  for (const year of [2023, 2024]) {
    const result = await as(
      "authenticated",
      ids.alice,
      "select public.catalog_my_allowance($1) remaining",
      [year],
    );
    assert.equal(result.rows[0].remaining, 9);
  }
  await denied(() => publish(ids.alice, "9999-01-01"));
});
test("the eleventh publication fails; deletion frees a slot but edits cannot move years", async () => {
  const entries = [];
  for (let i = 0; i < 10; i++)
    entries.push((await publish(ids.bob, "2022-05-01")).rows[0]);
  await denied(() => publish(ids.bob, "2022-06-01"));
  await as(
    "authenticated",
    ids.bob,
    "delete from public.catalog_submissions where id=$1",
    [entries[0].id],
  );
  const freed = await as("authenticated", ids.bob, "select public.catalog_my_allowance(2022) remaining");
  assert.equal(freed.rows[0].remaining, 1);
  const reused = (await publish(ids.bob, "2022-06-01")).rows[0];
  const slot = await db.query("select slot from public.catalog_publications where submission_id=$1", [reused.id]);
  assert.equal(slot.rows[0].slot, 1);
  await denied(() => publish(ids.bob, "2022-06-01"));
  await denied(() =>
    as(
      "authenticated",
      ids.bob,
      "update public.catalog_submissions set photo_date='2021-05-01' where id=$1",
      [entries[1].id],
    ),
  );
  await as(
    "authenticated",
    ids.bob,
    "update public.catalog_submissions set photo_date='2022-04-01',description='Corrected' where id=$1",
    [entries[1].id],
  );
  const replacement = await asset(ids.bob);
  await as(
    "authenticated",
    ids.bob,
    "update public.catalog_submissions set image_path=$1 where id=$2",
    [replacement, entries[1].id],
  );
  const quota = await as(
    "authenticated",
    ids.bob,
    "select public.catalog_my_allowance(2022) remaining",
  );
  assert.equal(quota.rows[0].remaining, 0);
  await denied(() =>
    as(
      "authenticated",
      ids.bob,
      "delete from public.catalog_publications where contributor_id=$1",
      [ids.bob],
    ),
  );
  const queue = await db.query(
    "select path from public.catalog_file_deletions where path=$1",
    [entries[1].image_path],
  );
  assert.equal(queue.rows.length, 1);
});
test("a burst of publication requests admits only the remaining annual slot", async () => {
  for (let i = 0; i < 9; i++) await publish(ids.pending, "2020-01-01");
  const paths = await Promise.all(
    Array.from({ length: 5 }, () => asset(ids.pending)),
  );
  await db.exec("set role authenticated");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
    ids.pending,
  ]);
  const results = await Promise.allSettled(
    paths.map((path) =>
      db.query(
        "insert into public.catalog_submissions(contributor_id,photo_date,description,image_path) values($1,'2020-01-01','Burst',$2)",
        [ids.pending, path],
      ),
    ),
  );
  await db.exec("reset role");
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const count = await db.query(
    "select count(*)::int n from public.catalog_publications where contributor_id=$1 and publication_year=2020",
    [ids.pending],
  );
  assert.equal(count.rows[0].n, 10);
  // PGlite queues statements; a hosted multi-connection race remains a deployment check.
});
test("month counts filter before grouping and exclude empty months", async () => {
  const { rows } = await as(
    "anon",
    null,
    "select * from public.catalog_month_counts($1)",
    [ids.alice],
  );
  assert.deepEqual(
    rows.map((r) => r.month),
    ["2025-03", "2024-01", "2023-12"],
  );
});
test("storage denies direct uploads; admins cannot delete other photos and revocation blocks existing sessions", async () => {
  for (const bucket of ["catalog-pending-images", "catalog-photographs"])
    await denied(() =>
      as(
        "authenticated",
        ids.alice,
        "insert into storage.objects(bucket_id,name) values($1,$2)",
        [bucket, "overwrite"],
      ),
    );
  const {
    rows: [entry],
  } = await publish(ids.alice, "2021-01-01");
  const blocked = await as(
    "authenticated",
    ids.admin,
    "delete from public.catalog_submissions where id=$1 returning id",
    [entry.id],
  );
  assert.equal(blocked.rows.length, 0);
  assert.equal((await db.query("select id from public.catalog_submissions where id=$1", [entry.id])).rows.length, 1);
  await as(
    "authenticated",
    ids.admin,
    "select public.catalog_revoke_contributor($1)",
    [ids.alice],
  );
  await denied(() => publish(ids.alice, "2021-01-02"));
});

test("Catalog migration and revocation preserve OTW tables and membership", async () => {
  await db.query(
    "insert into public.profiles(id,username,discipline,role,status) values($1,'OTW_user','Testing','contributor','active')",
    [ids.alice],
  );
  const result = await as(
    "authenticated",
    ids.alice,
    "insert into public.submissions(contributor_id,title,authors,description) values($1,'Unchanged OTW','Author','Notes') returning title",
    [ids.alice],
  );
  assert.equal(result.rows[0].title, "Unchanged OTW");
  await denied(() => publish(ids.alice, "2019-01-01"));
});

test("private Catalog migration denies anonymous, nonmember and revoked reads while preserving OTW public reading", async () => {
  await db.exec(
    await readFile(
      new URL(
        "../supabase/migrations/202612280002_private_catalog.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  for (const table of ["catalog_profiles", "catalog_submissions"])
    await denied(() => as("anon", null, `select id from public.${table}`));
  await denied(() =>
    as("anon", null, "select * from public.catalog_month_counts(null)"),
  );
  for (const id of [ids.outsider, ids.revoked, ids.unverified, ids.alice]) {
    const rows = await as(
      "authenticated",
      id,
      "select id from public.catalog_submissions",
    );
    assert.equal(rows.rows.length, 0);
    const counts = await as(
      "authenticated",
      id,
      "select * from public.catalog_month_counts(null)",
    );
    assert.equal(counts.rows.length, 0);
    const profiles = await as(
      "authenticated",
      id,
      "select id,username from public.catalog_profiles",
    );
    assert.equal(profiles.rows.length, 0);
  }
  const allowed = await as(
    "authenticated",
    ids.pending,
    "select id from public.catalog_submissions",
  );
  assert.ok(allowed.rows.length > 0);
  const buckets = await db.query(
    "select public from storage.buckets where id='catalog-photographs'",
  );
  assert.equal(buckets.rows[0].public, false);
  const otw = await as("anon", null, "select title from public.submissions");
  assert.ok(otw.rows.length > 0);
});

test("short-description migration preserves history and rejects new or edited descriptions over 60 characters", async () => {
  const {
    rows: [old],
  } = await publish(ids.pending, "2018-01-01");
  await as(
    "authenticated",
    ids.pending,
    "update public.catalog_submissions set description=$1 where id=$2",
    ["a".repeat(100), old.id],
  );
  await db.exec(
    await readFile(
      new URL(
        "../supabase/migrations/202612290002_short_descriptions.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const preserved = await as(
    "authenticated",
    ids.pending,
    "select description from public.catalog_submissions where id=$1",
    [old.id],
  );
  assert.equal(preserved.rows[0].description.length, 100);
  await denied(() =>
    as(
      "authenticated",
      ids.pending,
      "update public.catalog_submissions set description=$1 where id=$2",
      ["a".repeat(61), old.id],
    ),
  );
  await as(
    "authenticated",
    ids.pending,
    "update public.catalog_submissions set description=$1 where id=$2",
    ["a".repeat(60), old.id],
  );
  const path = await asset(ids.pending);
  const sql =
    "insert into public.catalog_submissions(contributor_id,photo_date,description,image_path) values($1,$2,$3,$4) returning id";
  await denied(() =>
    as("authenticated", ids.pending, sql, [
      ids.pending,
      "2018-02-01",
      "a".repeat(61),
      path,
    ]),
  );
  const {
    rows: [fresh],
  } = await as("authenticated", ids.pending, sql, [
    ids.pending,
    "2018-02-01",
    "a".repeat(60),
    path,
  ]);
  const ledger = await db.query(
    "select slot from public.catalog_publications where submission_id=$1",
    [fresh.id],
  );
  assert.equal(ledger.rows[0].slot, 2);
});

test("30-character descriptions preserve history and enforce the tightened boundary", async () => {
  await db.exec(
    await readFile(
      new URL(
        "../supabase/migrations/202612290003_thirty_character_descriptions.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const {
    rows: [old],
  } = await db.query(
    "select id,description from public.catalog_submissions where contributor_id=$1 and char_length(description)>30 limit 1",
    [ids.pending],
  );
  assert.ok(old.description.length > 30);
  await denied(() =>
    as(
      "authenticated",
      ids.pending,
      "update public.catalog_submissions set description=$1 where id=$2",
      ["a".repeat(31), old.id],
    ),
  );
  await as(
    "authenticated",
    ids.pending,
    "update public.catalog_submissions set description=$1 where id=$2",
    ["a".repeat(30), old.id],
  );
  const path = await asset(ids.pending);
  const sql =
    "insert into public.catalog_submissions(contributor_id,photo_date,description,image_path) values($1,$2,$3,$4) returning id";
  await denied(() =>
    as("authenticated", ids.pending, sql, [
      ids.pending,
      "2017-02-01",
      "a".repeat(31),
      path,
    ]),
  );
  await as("authenticated", ids.pending, sql, [
    ids.pending,
    "2017-02-01",
    "a".repeat(30),
    path,
  ]);
});

test("owner deletion restores the allowance and a rolled-back deletion does not", async () => {
  const entry = (await publish(ids.bob, "2015-01-01")).rows[0];
  await db.exec("begin");
  await as("authenticated", ids.bob, "delete from public.catalog_submissions where id=$1", [entry.id]);
  await db.exec("rollback");
  assert.equal((await as("authenticated", ids.bob, "select public.catalog_my_allowance(2015) remaining")).rows[0].remaining, 9);
  await as("authenticated", ids.bob, "delete from public.catalog_submissions where id=$1", [entry.id]);
  assert.equal((await as("authenticated", ids.bob, "select public.catalog_my_allowance(2015) remaining")).rows[0].remaining, 10);
});
test("migration removes historical deleted-photo slots without renumbering surviving photos", async () => {
  const entry = (await publish(ids.bob, "2014-01-01")).rows[0];
  await db.query("insert into public.catalog_publications(submission_id,contributor_id,publication_year,slot) values(gen_random_uuid(),$1,2014,2)", [ids.bob]);
  await db.exec(await readFile(new URL("../supabase/migrations/202612300001_reusable_publication_slots.sql", import.meta.url), "utf8"));
  assert.equal((await as("authenticated", ids.bob, "select public.catalog_my_allowance(2014) remaining")).rows[0].remaining, 9);
  assert.equal((await db.query("select slot from public.catalog_publications where submission_id=$1", [entry.id])).rows[0].slot, 1);
});

test("only the owner can delete; nonowners and admins cannot change the row, allowance or cleanup queue", async () => {
  const entry = (await publish(ids.bob, "2013-01-01")).rows[0];
  const queueBefore = (await db.query("select count(*)::int n from public.catalog_file_deletions")).rows[0].n;
  for (const id of [ids.admin, ids.pending, ids.alice, ids.revoked, ids.unverified, ids.outsider]) {
    const result = await as("authenticated", id, "delete from public.catalog_submissions where id=$1 returning id", [entry.id]);
    assert.equal(result.rows.length, 0);
  }
  await denied(() => as("anon", null, "delete from public.catalog_submissions where id=$1", [entry.id]));
  assert.equal((await db.query("select id from public.catalog_submissions where id=$1", [entry.id])).rows.length, 1);
  assert.equal((await db.query("select count(*)::int n from public.catalog_file_deletions")).rows[0].n, queueBefore);
  assert.equal((await as("authenticated", ids.bob, "select public.catalog_my_allowance(2013) remaining")).rows[0].remaining, 9);
  const removed = await as("authenticated", ids.bob, "delete from public.catalog_submissions where id=$1 returning id", [entry.id]);
  assert.equal(removed.rows.length, 1);
  assert.equal((await as("authenticated", ids.bob, "select public.catalog_my_allowance(2013) remaining")).rows[0].remaining, 10);
  assert.ok((await db.query("select count(*)::int n from public.catalog_file_deletions")).rows[0].n > queueBefore);
});
test("restrictive ownership holds even alongside an unrelated broad policy; admins can delete their own photos", async () => {
  await db.exec("create policy temporary_broad_delete on public.catalog_submissions for delete to authenticated using (true)");
  try {
    const entry = (await publish(ids.bob, "2012-01-01")).rows[0];
    const blocked = await as("authenticated", ids.admin, "delete from public.catalog_submissions where id=$1 returning id", [entry.id]);
    assert.equal(blocked.rows.length, 0);
    const own = (await publish(ids.admin, "2012-01-01")).rows[0];
    const removed = await as("authenticated", ids.admin, "delete from public.catalog_submissions where id=$1 returning id", [own.id]);
    assert.equal(removed.rows.length, 1);
  } finally { await db.exec("drop policy temporary_broad_delete on public.catalog_submissions"); }
  await db.exec(await readFile(new URL("../supabase/migrations/202701010001_owner_only_photo_deletion.sql", import.meta.url), "utf8"));
});
