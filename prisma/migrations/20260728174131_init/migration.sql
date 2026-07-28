-- CreateTable
CREATE TABLE "Ministere" (
    "id" TEXT NOT NULL,
    "sigle" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "etape" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Ministere_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EtapeData" (
    "id" TEXT NOT NULL,
    "ministereId" TEXT NOT NULL,
    "stepIndex" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "notes" TEXT,
    "next" TEXT,
    "copro" TEXT[],
    "besoins" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EtapeData_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tache" (
    "id" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    "ministereId" TEXT,
    "etape" TEXT NOT NULL,
    "assignee" TEXT,
    "priorite" TEXT NOT NULL,
    "statut" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Tache_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Ministere_sigle_key" ON "Ministere"("sigle");

-- CreateIndex
CREATE UNIQUE INDEX "EtapeData_ministereId_stepIndex_key" ON "EtapeData"("ministereId", "stepIndex");

-- AddForeignKey
ALTER TABLE "EtapeData" ADD CONSTRAINT "EtapeData_ministereId_fkey" FOREIGN KEY ("ministereId") REFERENCES "Ministere"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tache" ADD CONSTRAINT "Tache_ministereId_fkey" FOREIGN KEY ("ministereId") REFERENCES "Ministere"("id") ON DELETE SET NULL ON UPDATE CASCADE;
