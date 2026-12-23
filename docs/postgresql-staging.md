# PostgreSQL migration branch

This branch prepares a private JSONB snapshot for migration testing. The running
application still uses its filesystem. The snapshot can contain personal data
and account hashes. Use a restricted, disposable PostgreSQL database and a
dedicated owner. Keep database logs and backups private.

1. Pause writes while taking a consistent backup of the entire content directory.
   Work from an offline copy. Keep uploaded files alongside the backup because
   the import preserves references only.
2. Set CONTENT_DATA_DIR to that copy and run `node scripts/stage-postgres.mjs`.
   Check the printed list against the original stores. Missing stores are skipped.
3. Install the PostgreSQL client and configure PGHOST, PGDATABASE, PGUSER and
   a protected password file. Use verified TLS for remote connections.
4. Run `node scripts/stage-postgres.mjs --apply`. The transaction creates
   areva_staging.documents with one row per store. An existing schema stops
   the import without replacing the previous snapshot.
5. Check `SELECT store, jsonb_typeof(body) FROM areva_staging.documents ORDER BY store;`
   and compare each document with its source in the private environment.

No production rollback is required for this rehearsal. Discard the disposable
database after verification. Before cutover, map documents to the relational
schema, integrate application reads and writes, migrate file storage, and test
permissions, concurrent updates, backups and restore in staging.
