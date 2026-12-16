-- Moves the old tables (ListingItem, HousingListing, ServiceOffer …) into the
-- shared Post table. Explained in "Sidro Data Model.html". Run once per database,
-- after a backup:
--
--   node scripts/move-to-posts.js
--
-- Everything happens in one transaction: if a check at the end fails, nothing
-- has changed. A database that was already moved is left alone (the script checks).

BEGIN;

-- ---------- 1. the new tables ----------

CREATE TABLE "MemberUse" (
    "user_id" INTEGER NOT NULL,
    "use" VARCHAR(10) NOT NULL,
    "status" VARCHAR(10) NOT NULL DEFAULT 'waiting',
    "reject_reason" VARCHAR(500),
    "reviewed_at" TIMESTAMP(3),
    "reviewed_by" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MemberUse_pkey" PRIMARY KEY ("user_id","use")
);

CREATE TABLE "Post" (
    "id" SERIAL NOT NULL,
    "type" VARCHAR(10) NOT NULL,
    "owner_id" INTEGER NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "price" DECIMAL(10,2),
    "city" VARCHAR(100),
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "public_latitude" DOUBLE PRECISION,
    "public_longitude" DOUBLE PRECISION,
    "status" VARCHAR(10) NOT NULL DEFAULT 'waiting',
    "admin_note" VARCHAR(500),
    "reviewed_at" TIMESTAMP(3),
    "reviewed_by" INTEGER,
    "done_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Post_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MarketDetails" (
    "post_id" INTEGER NOT NULL,
    "category" VARCHAR(30) NOT NULL DEFAULT 'other',
    "condition" VARCHAR(20),
    "contact_preference" VARCHAR(20) NOT NULL DEFAULT 'message',
    "pickup_area" VARCHAR(120),

    CONSTRAINT "MarketDetails_pkey" PRIMARY KEY ("post_id")
);

CREATE TABLE "HousingDetails" (
    "post_id" INTEGER NOT NULL,
    "listing_type" VARCHAR(20) NOT NULL,
    "property_type" VARCHAR(30) NOT NULL,
    "deposit" DECIMAL(10,2),
    "utilities_included" BOOLEAN NOT NULL DEFAULT false,
    "utilities_estimate" DECIMAL(10,2),
    "spots_total" SMALLINT NOT NULL,
    "spots_open" SMALLINT NOT NULL,
    "total_rooms" SMALLINT,
    "bathrooms" SMALLINT,
    "area_m2" INTEGER,
    "furnishing" VARCHAR(20) NOT NULL,
    "street" VARCHAR(200) NOT NULL,
    "postal_code" VARCHAR(10),
    "neighbourhood" VARCHAR(100),
    "location_source" VARCHAR(10),
    "available_from" DATE NOT NULL,
    "available_until" DATE,
    "min_stay_months" SMALLINT,
    "address_registration_allowed" BOOLEAN NOT NULL DEFAULT false,
    "subsidy_eligible" BOOLEAN NOT NULL DEFAULT false,
    "smoking_allowed" BOOLEAN NOT NULL DEFAULT false,
    "pets_allowed" BOOLEAN NOT NULL DEFAULT false,
    "amenities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "languages" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "video_tour_url" VARCHAR(500),

    CONSTRAINT "HousingDetails_pkey" PRIMARY KEY ("post_id")
);

CREATE TABLE "ServiceDetails" (
    "post_id" INTEGER NOT NULL,
    "category" VARCHAR(30) NOT NULL,
    "price_type" VARCHAR(10) NOT NULL DEFAULT 'ask',
    "languages" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "online" BOOLEAN NOT NULL DEFAULT false,
    "badge" VARCHAR(30),

    CONSTRAINT "ServiceDetails_pkey" PRIMARY KEY ("post_id")
);

CREATE TABLE "PostPhoto" (
    "id" SERIAL NOT NULL,
    "post_id" INTEGER NOT NULL,
    "url" VARCHAR(500) NOT NULL,
    "position" SMALLINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PostPhoto_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SavedPost" (
    "user_id" INTEGER NOT NULL,
    "post_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SavedPost_pkey" PRIMARY KEY ("user_id","post_id")
);

CREATE TABLE "AdminAction" (
    "id" SERIAL NOT NULL,
    "admin_id" INTEGER,
    "action" VARCHAR(30) NOT NULL,
    "target_user_id" INTEGER,
    "post_id" INTEGER,
    "report_id" INTEGER,
    "target_label" VARCHAR(255) NOT NULL,
    "note" VARCHAR(500),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminAction_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "User" ADD COLUMN "blocked_at" TIMESTAMP(3), ADD COLUMN "blocked_reason" VARCHAR(300);
ALTER TABLE "ChatTopic" ADD COLUMN "post_id" INTEGER;
ALTER TABLE "Tenancy" ADD COLUMN "post_id" INTEGER;
ALTER TABLE "Review" ADD COLUMN "post_id" INTEGER;
ALTER TABLE "Report" ADD COLUMN "post_id" INTEGER, ADD COLUMN "status" VARCHAR(10) NOT NULL DEFAULT 'open',
    ADD COLUMN "handled_at" TIMESTAMP(3), ADD COLUMN "handled_by" INTEGER;
ALTER TABLE "Report" RENAME COLUMN "date" TO "created_at";
ALTER TABLE "Tenancy" RENAME COLUMN "listing_title" TO "post_title";
ALTER TABLE "Tenancy" ALTER COLUMN "post_title" TYPE VARCHAR(255);
ALTER TABLE "Review" RENAME COLUMN "listing_title" TO "post_title";
ALTER TABLE "Review" ALTER COLUMN "post_title" TYPE VARCHAR(255);

-- ---------- 2. which old row becomes which post ----------

-- Oldest first, so the numbers follow the order things were published in
CREATE TEMP TABLE moved ON COMMIT DROP AS
SELECT type, old_id, row_number() OVER (ORDER BY at, type, old_id)::int AS post_id
FROM (
    SELECT 'market' AS type, id AS old_id, date AS at FROM "ListingItem"
    UNION ALL SELECT 'housing', id, created_at FROM "HousingListing"
    UNION ALL SELECT 'service', id, created_at FROM "ServiceOffer"
) AS everything;

-- ---------- 3. the data ----------

INSERT INTO "Post" (id, type, owner_id, title, description, price, city, latitude, longitude, public_latitude, public_longitude, status, done_at, created_at, updated_at)
SELECT m.post_id, 'market', i.owner_id, i.title, i.description, i.price, i.city, i.latitude, i.longitude, i.public_latitude, i.public_longitude,
       CASE i.status WHEN 'sold' THEN 'done' ELSE 'live' END, i.sold_at, i.date, i.updated_at
FROM "ListingItem" i JOIN moved m ON m.type = 'market' AND m.old_id = i.id;

INSERT INTO "Post" (id, type, owner_id, title, description, price, city, latitude, longitude, public_latitude, public_longitude, status, reviewed_at, created_at, updated_at)
SELECT m.post_id, 'housing', h.owner_id, h.title, h.description, h.rent_per_person, h.city, h.latitude, h.longitude, h.public_latitude, h.public_longitude,
       CASE h.status WHEN 'active' THEN 'live' WHEN 'pending_review' THEN 'waiting' WHEN 'filled' THEN 'done' ELSE h.status END, h.reviewed_at, h.created_at, h.updated_at
FROM "HousingListing" h JOIN moved m ON m.type = 'housing' AND m.old_id = h.id;

INSERT INTO "Post" (id, type, owner_id, title, description, price, city, status, reviewed_at, created_at, updated_at)
SELECT m.post_id, 'service', s.owner_id, s.title, s.description, s.price, s.city,
       CASE s.status WHEN 'active' THEN 'live' WHEN 'pending_review' THEN 'waiting' ELSE s.status END, s.reviewed_at, s.created_at, s.updated_at
FROM "ServiceOffer" s JOIN moved m ON m.type = 'service' AND m.old_id = s.id;

SELECT setval(pg_get_serial_sequence('"Post"', 'id'), (SELECT COALESCE(MAX(id), 0) + 1 FROM "Post"), false);

INSERT INTO "MarketDetails" (post_id, category, condition, contact_preference, pickup_area)
SELECT m.post_id, i.category, i.condition, i.contact_preference, i.pickup_area
FROM "ListingItem" i JOIN moved m ON m.type = 'market' AND m.old_id = i.id;

INSERT INTO "HousingDetails" (post_id, listing_type, property_type, deposit, utilities_included, utilities_estimate, spots_total, spots_open, total_rooms, bathrooms, area_m2, furnishing, street, postal_code, neighbourhood, location_source, available_from, available_until, min_stay_months, address_registration_allowed, subsidy_eligible, smoking_allowed, pets_allowed, amenities, languages, video_tour_url)
SELECT m.post_id, h.listing_type, h.property_type, h.deposit, h.utilities_included, h.utilities_estimate, h.spots_total, h.spots_open, h.total_rooms, h.bathrooms, h.area_m2, h.furnishing, h.street, h.postal_code, h.neighbourhood, h.location_source, h.available_from, h.available_until, h.min_stay_months, h.address_registration_allowed, h.subsidy_eligible, h.smoking_allowed, h.pets_allowed, h.amenities, h.languages, h.video_tour_url
FROM "HousingListing" h JOIN moved m ON m.type = 'housing' AND m.old_id = h.id;

INSERT INTO "ServiceDetails" (post_id, category, price_type, languages, online, badge)
SELECT m.post_id, s.category, s.price_type, s.languages, s.online, s.badge
FROM "ServiceOffer" s JOIN moved m ON m.type = 'service' AND m.old_id = s.id;

INSERT INTO "PostPhoto" (post_id, url, position, created_at)
SELECT m.post_id, p.url, p.position, p.created_at
FROM "ItemPhoto" p JOIN moved m ON m.type = 'market' AND m.old_id = p.item_id
ORDER BY m.post_id, p.position, p.id;

-- Items from before the photos table only had a cover
INSERT INTO "PostPhoto" (post_id, url, position, created_at)
SELECT m.post_id, i.photo, 0, i.date
FROM "ListingItem" i JOIN moved m ON m.type = 'market' AND m.old_id = i.id
WHERE i.photo IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "ItemPhoto" p WHERE p.item_id = i.id);

INSERT INTO "PostPhoto" (post_id, url, position, created_at)
SELECT m.post_id, p.url, p.position, p.created_at
FROM "HousingPhoto" p JOIN moved m ON m.type = 'housing' AND m.old_id = p.listing_id
ORDER BY m.post_id, p.position, p.id;

INSERT INTO "SavedPost" (user_id, post_id, created_at)
SELECT s.user_id, m.post_id, s.created_at FROM "SavedItem" s JOIN moved m ON m.type = 'market' AND m.old_id = s.item_id
UNION ALL
SELECT s.user_id, m.post_id, s.created_at FROM "SavedListing" s JOIN moved m ON m.type = 'housing' AND m.old_id = s.listing_id;

-- Members: one row for each thing they use Sidro for
INSERT INTO "MemberUse" (user_id, use, status, created_at)
SELECT id, 'housing', CASE landlord_status WHEN 'pending' THEN 'waiting' ELSE landlord_status END, created_at
FROM "User" WHERE role IN ('member', 'landlord') AND landlord_status IS NOT NULL;

INSERT INTO "MemberUse" (user_id, use, status, reviewed_at, created_at)
SELECT p.user_id, 'services', CASE p.status WHEN 'pending' THEN 'waiting' ELSE p.status END, p.reviewed_at, p.created_at
FROM "ProviderProfile" p JOIN "User" u ON u.id = p.user_id WHERE u.role IN ('member', 'landlord');

UPDATE "User" SET role = 'member' WHERE role = 'landlord';

-- Chats, stays, reviews and reports point to the post
UPDATE "ChatTopic" t SET post_id = m.post_id FROM moved m
WHERE (m.type = 'market' AND m.old_id = t.market_item_id)
   OR (m.type = 'housing' AND m.old_id = t.housing_listing_id)
   OR (m.type = 'service' AND m.old_id = t.service_offer_id);
DELETE FROM "ChatTopic" WHERE post_id IS NULL; -- pointed at nothing already
DELETE FROM "ChatTopic" t WHERE NOT EXISTS (SELECT 1 FROM "User" u WHERE u.id = t.started_by);
UPDATE "Tenancy" t SET post_id = m.post_id FROM moved m WHERE m.type = 'housing' AND m.old_id = t.listing_id;
UPDATE "Review" r SET post_id = m.post_id FROM moved m WHERE m.type = 'housing' AND m.old_id = r.housing_listing_id;
UPDATE "Report" r SET post_id = m.post_id FROM moved m WHERE m.type = 'market' AND m.old_id = r.item_id;

-- ---------- 4. compare before anything old goes ----------

DO $$
DECLARE
    bad INTEGER;
BEGIN
    SELECT COUNT(*) INTO bad FROM (
        (SELECT m.post_id, i.owner_id, i.title, i.description, i.price, i.city, i.latitude, i.public_latitude, i.longitude, i.public_longitude, i.status = 'sold' AS done, i.sold_at, i.date, i.updated_at, i.category, i.condition, i.contact_preference, i.pickup_area
         FROM "ListingItem" i JOIN moved m ON m.type = 'market' AND m.old_id = i.id)
        EXCEPT
        (SELECT p.id, p.owner_id, p.title, p.description, p.price, p.city, p.latitude, p.public_latitude, p.longitude, p.public_longitude, p.status = 'done', p.done_at, p.created_at, p.updated_at, d.category, d.condition, d.contact_preference, d.pickup_area
         FROM "Post" p JOIN "MarketDetails" d ON d.post_id = p.id WHERE p.type = 'market')
    ) AS x;
    IF bad > 0 THEN RAISE EXCEPTION '% marketplace item(s) came out different', bad; END IF;

    SELECT COUNT(*) INTO bad FROM (
        (SELECT m.post_id, h.owner_id, h.title, h.description, h.rent_per_person, h.city::text, h.latitude, h.public_latitude, h.longitude, h.public_longitude, h.reviewed_at, h.created_at, h.updated_at, h.listing_type, h.property_type, h.deposit, h.utilities_included, h.utilities_estimate, h.spots_total, h.spots_open, h.total_rooms, h.bathrooms, h.area_m2, h.furnishing, h.street, h.postal_code, h.neighbourhood, h.location_source, h.available_from, h.available_until, h.min_stay_months, h.address_registration_allowed, h.subsidy_eligible, h.smoking_allowed, h.pets_allowed, h.amenities, h.languages, h.video_tour_url
         FROM "HousingListing" h JOIN moved m ON m.type = 'housing' AND m.old_id = h.id)
        EXCEPT
        (SELECT p.id, p.owner_id, p.title, p.description, p.price, p.city::text, p.latitude, p.public_latitude, p.longitude, p.public_longitude, p.reviewed_at, p.created_at, p.updated_at, d.listing_type, d.property_type, d.deposit, d.utilities_included, d.utilities_estimate, d.spots_total, d.spots_open, d.total_rooms, d.bathrooms, d.area_m2, d.furnishing, d.street, d.postal_code, d.neighbourhood, d.location_source, d.available_from, d.available_until, d.min_stay_months, d.address_registration_allowed, d.subsidy_eligible, d.smoking_allowed, d.pets_allowed, d.amenities, d.languages, d.video_tour_url
         FROM "Post" p JOIN "HousingDetails" d ON d.post_id = p.id WHERE p.type = 'housing')
    ) AS x;
    IF bad > 0 THEN RAISE EXCEPTION '% place(s) came out different', bad; END IF;

    SELECT COUNT(*) INTO bad FROM (
        (SELECT m.post_id, s.owner_id, s.title, s.description, s.price, s.city, s.reviewed_at, s.created_at, s.updated_at, s.category, s.price_type, s.languages, s.online, s.badge
         FROM "ServiceOffer" s JOIN moved m ON m.type = 'service' AND m.old_id = s.id)
        EXCEPT
        (SELECT p.id, p.owner_id, p.title, p.description, p.price, p.city, p.reviewed_at, p.created_at, p.updated_at, d.category, d.price_type, d.languages, d.online, d.badge
         FROM "Post" p JOIN "ServiceDetails" d ON d.post_id = p.id WHERE p.type = 'service')
    ) AS x;
    IF bad > 0 THEN RAISE EXCEPTION '% service(s) came out different', bad; END IF;

    IF (SELECT COUNT(*) FROM "Post") <> (SELECT COUNT(*) FROM "ListingItem") + (SELECT COUNT(*) FROM "HousingListing") + (SELECT COUNT(*) FROM "ServiceOffer")
        THEN RAISE EXCEPTION 'the number of posts doesn''t add up'; END IF;
    IF EXISTS (SELECT 1 FROM "Post" WHERE status NOT IN ('waiting', 'live', 'paused', 'done', 'rejected', 'removed', 'archived'))
        THEN RAISE EXCEPTION 'a post has a status the new model doesn''t know'; END IF;
    IF (SELECT COUNT(*) FROM "PostPhoto") <> (SELECT COUNT(*) FROM "ItemPhoto") + (SELECT COUNT(*) FROM "HousingPhoto")
        + (SELECT COUNT(*) FROM "ListingItem" i WHERE i.photo IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "ItemPhoto" p WHERE p.item_id = i.id))
        THEN RAISE EXCEPTION 'the number of photos doesn''t add up'; END IF;
    IF (SELECT COUNT(*) FROM "SavedPost") <> (SELECT COUNT(*) FROM "SavedItem") + (SELECT COUNT(*) FROM "SavedListing")
        THEN RAISE EXCEPTION 'the number of likes doesn''t add up'; END IF;
    IF EXISTS (SELECT 1 FROM "Tenancy" WHERE (post_id IS NULL) <> (listing_id IS NULL))
        OR EXISTS (SELECT 1 FROM "Review" WHERE (post_id IS NULL) <> (housing_listing_id IS NULL))
        OR EXISTS (SELECT 1 FROM "Report" WHERE (post_id IS NULL) <> (item_id IS NULL))
        THEN RAISE EXCEPTION 'a stay, review or report lost its post'; END IF;
END $$;

-- ---------- 5. the old tables and columns go ----------

ALTER TABLE "ChatTopic" DROP CONSTRAINT "ChatTopic_pkey", DROP COLUMN "id", DROP COLUMN "market_item_id", DROP COLUMN "housing_listing_id", DROP COLUMN "service_offer_id",
    ALTER COLUMN "post_id" SET NOT NULL, ADD CONSTRAINT "ChatTopic_pkey" PRIMARY KEY ("chat_id", "post_id");
DROP INDEX IF EXISTS "ChatTopic_chat_id_idx";
ALTER TABLE "Tenancy" DROP COLUMN "listing_id";
ALTER TABLE "Review" DROP COLUMN "housing_listing_id";
ALTER TABLE "Report" DROP COLUMN "item_id";
ALTER TABLE "User" DROP COLUMN "landlord_status";
ALTER TABLE "ProviderProfile" DROP COLUMN "status", DROP COLUMN "reviewed_at";
DROP TABLE "ItemPhoto", "SavedItem", "HousingPhoto", "SavedListing", "ListingItem", "HousingListing", "ServiceOffer";

-- ---------- 6. indexes and links ----------

CREATE INDEX "MemberUse_status_created_at_idx" ON "MemberUse"("status", "created_at");
CREATE INDEX "Post_type_status_created_at_idx" ON "Post"("type", "status", "created_at");
CREATE INDEX "Post_type_status_city_idx" ON "Post"("type", "status", "city");
CREATE INDEX "Post_status_created_at_idx" ON "Post"("status", "created_at");
CREATE INDEX "Post_owner_id_idx" ON "Post"("owner_id");
CREATE INDEX "Post_public_latitude_public_longitude_idx" ON "Post"("public_latitude", "public_longitude");
CREATE INDEX "MarketDetails_category_idx" ON "MarketDetails"("category");
CREATE INDEX "ServiceDetails_category_idx" ON "ServiceDetails"("category");
CREATE INDEX "PostPhoto_post_id_position_idx" ON "PostPhoto"("post_id", "position");
CREATE INDEX "SavedPost_post_id_idx" ON "SavedPost"("post_id");
CREATE INDEX "AdminAction_created_at_idx" ON "AdminAction"("created_at");
CREATE INDEX "ChatTopic_post_id_idx" ON "ChatTopic"("post_id");
CREATE INDEX "Report_status_created_at_idx" ON "Report"("status", "created_at");
CREATE INDEX "Report_reported_id_idx" ON "Report"("reported_id");
CREATE INDEX "Review_post_id_idx" ON "Review"("post_id");
CREATE UNIQUE INDEX "Tenancy_post_id_student_id_key" ON "Tenancy"("post_id", "student_id");

ALTER TABLE "MemberUse" ADD CONSTRAINT "MemberUse_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MemberUse" ADD CONSTRAINT "MemberUse_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Post" ADD CONSTRAINT "Post_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Post" ADD CONSTRAINT "Post_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "MarketDetails" ADD CONSTRAINT "MarketDetails_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HousingDetails" ADD CONSTRAINT "HousingDetails_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ServiceDetails" ADD CONSTRAINT "ServiceDetails_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PostPhoto" ADD CONSTRAINT "PostPhoto_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SavedPost" ADD CONSTRAINT "SavedPost_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SavedPost" ADD CONSTRAINT "SavedPost_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChatTopic" ADD CONSTRAINT "ChatTopic_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChatTopic" ADD CONSTRAINT "ChatTopic_started_by_fkey" FOREIGN KEY ("started_by") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Tenancy" ADD CONSTRAINT "Tenancy_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Review" ADD CONSTRAINT "Review_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Report" ADD CONSTRAINT "Report_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Report" ADD CONSTRAINT "Report_handled_by_fkey" FOREIGN KEY ("handled_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AdminAction" ADD CONSTRAINT "AdminAction_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AdminAction" ADD CONSTRAINT "AdminAction_target_user_id_fkey" FOREIGN KEY ("target_user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AdminAction" ADD CONSTRAINT "AdminAction_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AdminAction" ADD CONSTRAINT "AdminAction_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "Report"("id") ON DELETE SET NULL ON UPDATE CASCADE;

COMMIT;
