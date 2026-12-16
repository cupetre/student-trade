// Moves a database from the old separate tables (ListingItem, HousingListing,
// ServiceOffer) to the shared Post table, with db/move-to-posts.sql.
//
//   node scripts/move-to-posts.js
//
// Make a backup first ("Sidro Data Model.html" has the commands). It's one
// transaction that checks itself: when something doesn't add up, nothing changes.
// Safe to start twice: a database that was already moved is left alone.
require('dotenv').config({ quiet: true });
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');

async function main() {
    const db = new Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    try {
        const { rows } = await db.query("SELECT to_regclass('\"Post\"') AS post, to_regclass('\"ListingItem\"') AS item, current_database() AS name");
        const { post, item, name } = rows[0];
        if (post && !item) return console.log(`${name}: already moved, nothing to do.`);
        if (post || !item) throw new Error(`${name} doesn't have the old tables this script expects. Nothing was changed.`);

        await db.query(fs.readFileSync(path.join(__dirname, '../db/move-to-posts.sql'), 'utf8'));
        const count = await db.query('SELECT type, COUNT(*)::int AS n FROM "Post" GROUP BY type ORDER BY type');
        console.log(`${name}: moved. ${count.rows.map((r) => `${r.n} ${r.type}`).join(', ')}.`);
    } finally {
        await db.end();
    }
}

main().catch((err) => {
    console.error(`Not moved: ${err.message}`);
    process.exitCode = 1;
});
