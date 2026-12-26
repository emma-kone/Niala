-- Mémoire de Niala : ce que l'assistant retient de chaque étudiant, et deux préférences (mémoire, taquineries).
-- Table et colonnes nouvelles : aucune donnée existante n'est modifiée.

CREATE TABLE IF NOT EXISTS "StudentMemory" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StudentMemory_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StudentMemory_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "StudentMemory_userId_updatedAt_idx" ON "StudentMemory"("userId", "updatedAt");
ALTER TABLE "public"."StudentMemory" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "UserSettings" ADD COLUMN IF NOT EXISTS "memoryEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "UserSettings" ADD COLUMN IF NOT EXISTS "teasingEnabled" BOOLEAN NOT NULL DEFAULT true;
