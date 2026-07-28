-- AlterTable
ALTER TABLE "EtapeData" ADD COLUMN     "items" JSONB;

-- AlterTable
ALTER TABLE "Tache" ADD COLUMN     "description" TEXT,
ADD COLUMN     "echeance" TEXT;
