-- Prénom ou surnom que l'étudiant a choisi pour que Niala l'appelle ainsi. Colonne facultative : aucune donnée existante n'est modifiée.

ALTER TABLE "StudentProfile" ADD COLUMN IF NOT EXISTS "preferredName" TEXT;
