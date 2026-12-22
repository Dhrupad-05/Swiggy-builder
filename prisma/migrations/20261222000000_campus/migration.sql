-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "CampusRoom" (
    "id" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "members" TEXT[],
    "invite" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "closes" TIMESTAMP(3) NOT NULL,
    "updated" TIMESTAMP(3) NOT NULL,
    "state" JSONB NOT NULL,

    CONSTRAINT "CampusRoom_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CampusRoom_invite_key" ON "CampusRoom"("invite");

-- CreateIndex
CREATE INDEX "CampusRoom_members_idx" ON "CampusRoom" USING GIN ("members");

ALTER TABLE "CampusRoom" ENABLE ROW LEVEL SECURITY;
