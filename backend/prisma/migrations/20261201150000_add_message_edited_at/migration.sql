-- AlterTable
ALTER TABLE "Message" ADD COLUMN "edited_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Message_conversation_id_edited_at_id_idx" ON "Message"("conversation_id", "edited_at", "id");
