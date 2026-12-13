-- AlterTable
ALTER TABLE "card_template_versions" ADD COLUMN     "layout_schema_version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "issued_cards" ADD COLUMN     "snapshot_version" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "tenant_id" INTEGER;

-- Backfill the tenant for cards issued before this column existed.
UPDATE "issued_cards" AS card
SET "tenant_id" = membership."tenant_id"
FROM "organization_memberships" AS membership
WHERE membership."id" = card."organization_membership_id";

ALTER TABLE "issued_cards" ALTER COLUMN "tenant_id" SET NOT NULL;

-- A tenant may not reuse an external membership identifier.
CREATE UNIQUE INDEX "organization_memberships_tenant_external_id_key"
ON "organization_memberships" ("tenant_id", "external_identifier")
WHERE "external_identifier" IS NOT NULL;

-- CreateIndex
CREATE INDEX "issued_cards_tenant_id_status_idx" ON "issued_cards"("tenant_id", "status");

-- AddForeignKey
ALTER TABLE "issued_cards" ADD CONSTRAINT "issued_cards_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
