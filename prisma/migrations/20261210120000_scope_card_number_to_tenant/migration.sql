-- DropIndex
DROP INDEX "issued_cards_card_number_key";

-- CreateIndex
CREATE UNIQUE INDEX "issued_cards_tenant_id_card_number_key" ON "issued_cards"("tenant_id", "card_number");
