-- Sidro / Anchor: the whole database in plain SQL, for a fresh, empty database
-- (docker-compose loads it the first time). Made from prisma/schema.prisma:
--   npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "User" (
    "id" SERIAL NOT NULL,
    "fullname" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "hashedpassword" VARCHAR(255),
    "google_id" VARCHAR(255),
    "bio" TEXT,
    "profile_picture" VARCHAR(500),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "role" VARCHAR(20) NOT NULL DEFAULT 'student',
    "phone" VARCHAR(50),
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "verification_token_hash" VARCHAR(64),
    "verification_expires_at" TIMESTAMP(3),
    "verification_sent_at" TIMESTAMP(3),
    "password_reset_token_hash" VARCHAR(64),
    "password_reset_expires_at" TIMESTAMP(3),
    "password_reset_sent_at" TIMESTAMP(3),
    "blocked_at" TIMESTAMP(3),
    "blocked_reason" VARCHAR(300),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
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

-- CreateTable
CREATE TABLE "ProviderProfile" (
    "user_id" INTEGER NOT NULL,
    "display_name" VARCHAR(120),
    "headline" VARCHAR(160),
    "about" TEXT,
    "provider_type" VARCHAR(20) NOT NULL DEFAULT 'individual',
    "registration_number" VARCHAR(30),
    "website" VARCHAR(300),
    "city" VARCHAR(100),
    "languages" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProviderProfile_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "StudentProfile" (
    "user_id" INTEGER NOT NULL,
    "university" VARCHAR(150),
    "faculty" VARCHAR(150),
    "study_programme" VARCHAR(150),
    "study_level" VARCHAR(20),
    "study_year" SMALLINT,
    "student_type" VARCHAR(20),
    "home_country" VARCHAR(2),
    "home_city" VARCHAR(100),
    "languages" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "birth_date" DATE,
    "smoker" BOOLEAN,
    "has_pets" BOOLEAN,
    "lifestyle" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "budget_max" INTEGER,
    "move_in_date" DATE,
    "preferred_city" VARCHAR(100),
    "stay_length" VARCHAR(10),
    "stay_note" VARCHAR(100),
    "stay_months" SMALLINT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentProfile_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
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

-- CreateTable
CREATE TABLE "MarketDetails" (
    "post_id" INTEGER NOT NULL,
    "category" VARCHAR(30) NOT NULL DEFAULT 'other',
    "condition" VARCHAR(20),
    "contact_preference" VARCHAR(20) NOT NULL DEFAULT 'message',
    "pickup_area" VARCHAR(120),

    CONSTRAINT "MarketDetails_pkey" PRIMARY KEY ("post_id")
);

-- CreateTable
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

-- CreateTable
CREATE TABLE "ServiceDetails" (
    "post_id" INTEGER NOT NULL,
    "category" VARCHAR(30) NOT NULL,
    "price_type" VARCHAR(10) NOT NULL DEFAULT 'ask',
    "languages" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "online" BOOLEAN NOT NULL DEFAULT false,
    "badge" VARCHAR(30),

    CONSTRAINT "ServiceDetails_pkey" PRIMARY KEY ("post_id")
);

-- CreateTable
CREATE TABLE "PostPhoto" (
    "id" SERIAL NOT NULL,
    "post_id" INTEGER NOT NULL,
    "url" VARCHAR(500) NOT NULL,
    "position" SMALLINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PostPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SavedPost" (
    "user_id" INTEGER NOT NULL,
    "post_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SavedPost_pkey" PRIMARY KEY ("user_id","post_id")
);

-- CreateTable
CREATE TABLE "Chat" (
    "id" SERIAL NOT NULL,
    "user1_id" INTEGER NOT NULL,
    "user2_id" INTEGER NOT NULL,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Chat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatTopic" (
    "chat_id" INTEGER NOT NULL,
    "post_id" INTEGER NOT NULL,
    "started_by" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatTopic_pkey" PRIMARY KEY ("chat_id","post_id")
);

-- CreateTable
CREATE TABLE "Message" (
    "id" SERIAL NOT NULL,
    "chat_id" INTEGER NOT NULL,
    "sender_id" INTEGER NOT NULL,
    "receiver_id" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "read_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tenancy" (
    "id" SERIAL NOT NULL,
    "post_id" INTEGER,
    "post_title" VARCHAR(255) NOT NULL,
    "landlord_id" INTEGER NOT NULL,
    "student_id" INTEGER NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmed_at" TIMESTAMP(3),
    "ended_at" TIMESTAMP(3),

    CONSTRAINT "Tenancy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Review" (
    "id" SERIAL NOT NULL,
    "reviewer_id" INTEGER NOT NULL,
    "reviewee_id" INTEGER NOT NULL,
    "rating" SMALLINT NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "context" VARCHAR(20) NOT NULL DEFAULT 'marketplace',
    "tenancy_id" INTEGER,
    "post_id" INTEGER,
    "post_title" VARCHAR(255),

    CONSTRAINT "Review_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Report" (
    "id" SERIAL NOT NULL,
    "reporter_id" INTEGER NOT NULL,
    "reported_id" INTEGER NOT NULL,
    "post_id" INTEGER,
    "description" TEXT,
    "status" VARCHAR(10) NOT NULL DEFAULT 'open',
    "handled_at" TIMESTAMP(3),
    "handled_by" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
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

-- CreateTable
CREATE TABLE "SettleProfile" (
    "user_id" INTEGER NOT NULL,
    "passport_country" VARCHAR(2) NOT NULL,
    "city" VARCHAR(100) NOT NULL,
    "university" VARCHAR(150),
    "accommodation" VARCHAR(20) NOT NULL DEFAULT 'not_yet',
    "arrival_date" DATE,
    "permit_date" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SettleProfile_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "Guide" (
    "id" SERIAL NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "topic" VARCHAR(20) NOT NULL,
    "phase" VARCHAR(20) NOT NULL,
    "position" SMALLINT NOT NULL DEFAULT 0,
    "city" VARCHAR(100),
    "applies_to" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "depends_on" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "deadline_anchor" VARCHAR(20),
    "deadline_days" SMALLINT,
    "asks_date" VARCHAR(20),
    "content" JSONB NOT NULL,
    "sources" JSONB NOT NULL DEFAULT '[]',
    "last_checked" DATE NOT NULL,
    "status" VARCHAR(10) NOT NULL DEFAULT 'draft',
    "updated_by" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Guide_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChecklistItem" (
    "user_id" INTEGER NOT NULL,
    "guide_id" INTEGER NOT NULL,
    "status" VARCHAR(10) NOT NULL,
    "done_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChecklistItem_pkey" PRIMARY KEY ("user_id","guide_id")
);

-- CreateTable
CREATE TABLE "CostItem" (
    "id" SERIAL NOT NULL,
    "city" VARCHAR(100),
    "category" VARCHAR(20) NOT NULL,
    "option" VARCHAR(30) NOT NULL,
    "low" INTEGER NOT NULL,
    "typical" INTEGER NOT NULL,
    "high" INTEGER NOT NULL,
    "label" JSONB NOT NULL,
    "source_title" VARCHAR(150) NOT NULL,
    "source_url" VARCHAR(500) NOT NULL,
    "last_checked" DATE NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CostItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InterestLead" (
    "id" SERIAL NOT NULL,
    "type" VARCHAR(20) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "phone" VARCHAR(50),
    "city" VARCHAR(100),
    "message" TEXT,
    "language" VARCHAR(5),
    "contacted" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InterestLead_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_google_id_key" ON "User"("google_id");

-- CreateIndex
CREATE UNIQUE INDEX "User_verification_token_hash_key" ON "User"("verification_token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "User_password_reset_token_hash_key" ON "User"("password_reset_token_hash");

-- CreateIndex
CREATE INDEX "MemberUse_status_created_at_idx" ON "MemberUse"("status", "created_at");

-- CreateIndex
CREATE INDEX "Post_type_status_created_at_idx" ON "Post"("type", "status", "created_at");

-- CreateIndex
CREATE INDEX "Post_type_status_city_idx" ON "Post"("type", "status", "city");

-- CreateIndex
CREATE INDEX "Post_status_created_at_idx" ON "Post"("status", "created_at");

-- CreateIndex
CREATE INDEX "Post_owner_id_idx" ON "Post"("owner_id");

-- CreateIndex
CREATE INDEX "Post_public_latitude_public_longitude_idx" ON "Post"("public_latitude", "public_longitude");

-- CreateIndex
CREATE INDEX "MarketDetails_category_idx" ON "MarketDetails"("category");

-- CreateIndex
CREATE INDEX "ServiceDetails_category_idx" ON "ServiceDetails"("category");

-- CreateIndex
CREATE INDEX "PostPhoto_post_id_position_idx" ON "PostPhoto"("post_id", "position");

-- CreateIndex
CREATE INDEX "SavedPost_post_id_idx" ON "SavedPost"("post_id");

-- CreateIndex
CREATE INDEX "ChatTopic_post_id_idx" ON "ChatTopic"("post_id");

-- CreateIndex
CREATE INDEX "Message_receiver_id_read_at_idx" ON "Message"("receiver_id", "read_at");

-- CreateIndex
CREATE INDEX "Tenancy_student_id_idx" ON "Tenancy"("student_id");

-- CreateIndex
CREATE INDEX "Tenancy_landlord_id_idx" ON "Tenancy"("landlord_id");

-- CreateIndex
CREATE UNIQUE INDEX "Tenancy_post_id_student_id_key" ON "Tenancy"("post_id", "student_id");

-- CreateIndex
CREATE INDEX "Review_reviewee_id_idx" ON "Review"("reviewee_id");

-- CreateIndex
CREATE INDEX "Review_post_id_idx" ON "Review"("post_id");

-- CreateIndex
CREATE UNIQUE INDEX "Review_tenancy_id_reviewer_id_key" ON "Review"("tenancy_id", "reviewer_id");

-- CreateIndex
CREATE UNIQUE INDEX "Review_reviewer_id_reviewee_id_key" ON "Review"("reviewer_id", "reviewee_id");

-- CreateIndex
CREATE INDEX "Report_status_created_at_idx" ON "Report"("status", "created_at");

-- CreateIndex
CREATE INDEX "Report_reported_id_idx" ON "Report"("reported_id");

-- CreateIndex
CREATE INDEX "AdminAction_created_at_idx" ON "AdminAction"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "Guide_slug_key" ON "Guide"("slug");

-- CreateIndex
CREATE INDEX "Guide_status_idx" ON "Guide"("status");

-- CreateIndex
CREATE UNIQUE INDEX "CostItem_city_category_option_key" ON "CostItem"("city", "category", "option");

-- AddForeignKey
ALTER TABLE "MemberUse" ADD CONSTRAINT "MemberUse_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemberUse" ADD CONSTRAINT "MemberUse_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProviderProfile" ADD CONSTRAINT "ProviderProfile_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentProfile" ADD CONSTRAINT "StudentProfile_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Post" ADD CONSTRAINT "Post_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Post" ADD CONSTRAINT "Post_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketDetails" ADD CONSTRAINT "MarketDetails_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HousingDetails" ADD CONSTRAINT "HousingDetails_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceDetails" ADD CONSTRAINT "ServiceDetails_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PostPhoto" ADD CONSTRAINT "PostPhoto_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedPost" ADD CONSTRAINT "SavedPost_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedPost" ADD CONSTRAINT "SavedPost_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Chat" ADD CONSTRAINT "Chat_user1_id_fkey" FOREIGN KEY ("user1_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Chat" ADD CONSTRAINT "Chat_user2_id_fkey" FOREIGN KEY ("user2_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatTopic" ADD CONSTRAINT "ChatTopic_chat_id_fkey" FOREIGN KEY ("chat_id") REFERENCES "Chat"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatTopic" ADD CONSTRAINT "ChatTopic_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatTopic" ADD CONSTRAINT "ChatTopic_started_by_fkey" FOREIGN KEY ("started_by") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_chat_id_fkey" FOREIGN KEY ("chat_id") REFERENCES "Chat"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_receiver_id_fkey" FOREIGN KEY ("receiver_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tenancy" ADD CONSTRAINT "Tenancy_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tenancy" ADD CONSTRAINT "Tenancy_landlord_id_fkey" FOREIGN KEY ("landlord_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tenancy" ADD CONSTRAINT "Tenancy_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_reviewee_id_fkey" FOREIGN KEY ("reviewee_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_tenancy_id_fkey" FOREIGN KEY ("tenancy_id") REFERENCES "Tenancy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_reported_id_fkey" FOREIGN KEY ("reported_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_handled_by_fkey" FOREIGN KEY ("handled_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminAction" ADD CONSTRAINT "AdminAction_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminAction" ADD CONSTRAINT "AdminAction_target_user_id_fkey" FOREIGN KEY ("target_user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminAction" ADD CONSTRAINT "AdminAction_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminAction" ADD CONSTRAINT "AdminAction_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "Report"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SettleProfile" ADD CONSTRAINT "SettleProfile_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChecklistItem" ADD CONSTRAINT "ChecklistItem_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChecklistItem" ADD CONSTRAINT "ChecklistItem_guide_id_fkey" FOREIGN KEY ("guide_id") REFERENCES "Guide"("id") ON DELETE CASCADE ON UPDATE CASCADE;

