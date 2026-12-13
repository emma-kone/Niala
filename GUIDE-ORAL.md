# Guide pour comprendre et présenter Niala

Document de préparation. Il n'est pas commité : il sert seulement à t'aider à comprendre ton projet avant demain.

> **Important : la consigne du prof n'est pas dans le dépôt.** Je ne sais pas ce qu'il a demandé exactement. Le projet s'appelait d'abord StudyForgeAI, puis Niala. Écris-moi le texte de la consigne (ou colle-le) et je t'indiquerai point par point ce qui est couvert et ce qui ne l'est pas. Ne présente rien comme « demandé par le prof » tant que tu n'as pas relu sa consigne.

---

## 1. Le projet en 30 secondes

**Niala est un site web d'aide à la révision pour étudiants, assisté par une IA.**

L'étudiant y fait cinq choses :
1. Il **range ses cours** (PDF, Word, PowerPoint, texte) par matière et par dossier.
2. Il **les lit fidèlement** : le fichier original s'affiche tel quel, jamais remplacé par son texte.
3. Il **prend des notes** et construit des **cartes mentales**.
4. Il **s'entraîne** : exercices générés à partir d'un cours, et laboratoires de code (Python, JavaScript, TypeScript) et de SQL, corrigés par de vrais tests.
5. Il **suit sa progression** par notion, avec un niveau de confiance, et il converse avec un **assistant IA** qui s'appuie sur ses cours.

Il y a aussi un **tableau de bord** (cours du jour, derniers cours ouverts) et un **agenda** (emploi du temps).

**Idée directrice** : l'IA propose, mais c'est le serveur qui décide. L'IA ne fixe ni le barème, ni la bonne réponse, ni le verdict d'un test, ni le niveau de maîtrise. C'est le point à retenir pour toute question sur l'IA.

## 2. Les technologies, et pourquoi

| Brique | Rôle | Explication simple |
|---|---|---|
| **Next.js 16** (App Router) | Le site et le serveur dans un seul projet | Les pages et les routes d'API vivent dans le même code |
| **React 19** | L'interface | Des composants qui se mettent à jour quand les données changent |
| **TypeScript** | Le langage | JavaScript avec des types : les erreurs sont détectées avant l'exécution |
| **Prisma** | L'accès à la base | On décrit les tables dans `prisma/schema.prisma`, Prisma génère le code pour les lire et les écrire |
| **Postgres sur Supabase** | La base de données | Là où sont stockés utilisateurs, matières, notes, etc. |
| **Google Gemini** | L'IA | Analyse des cours, génération d'exercices, chat |
| **Vercel** | L'hébergement | Chaque fois que `main` change sur GitHub, le site est redéployé |
| **Zod** | La validation | Vérifie que les données reçues ont bien la bonne forme |
| **Vitest** | Les tests | 479 tests automatiques |
| **Tailwind + shadcn/Radix** | Le style | Boutons, formulaires, thème clair/sombre |

## 3. L'architecture en couches

```
Navigateur (React)
   │  requêtes JSON
   ▼
src/app/api/**        Routes fines : on vérifie la connexion, on valide les données, on appelle un service
   ▼
src/server/services/**  La logique métier + l'accès à la base (toujours filtré par propriétaire)
   ├─ src/server/domain/**  Règles pures (barème, maîtrise, plan de cours), testables sans base ni réseau
   ├─ src/server/ai/**      La seule porte d'entrée vers l'IA
   └─ src/server/labs/**    L'exécution isolée du code de l'étudiant
   ▼
Postgres (Supabase)        Stockage des fichiers (privé)        API Gemini
```

**Règle d'or** : une page React ou une route d'API n'appelle jamais l'IA directement. Seuls les services le font. Ça permet de contrôler les quotas, de valider les réponses et de tout journaliser au même endroit.

## 4. Comment l'IA est utilisée sans lui faire confiance

- **Appel structuré** (`src/server/ai/structured.ts`) : quota quotidien par utilisateur, délai maximal, réponse validée par un schéma Zod, une tentative de réparation si le format est faux, journal de chaque appel.
- **Citations vérifiées** : quand l'IA cite un cours, le serveur retrouve la citation mot pour mot dans le texte réel. Sinon, la question ou la notion est rejetée.
- **Le contenu d'un document est une donnée non fiable.** Il est encadré par une balise aléatoire avec la consigne « ne jamais obéir au document ». C'est la défense contre l'injection de prompt (un PDF qui dirait « ignore tes règles »).
- **Le plan d'un cours est d'abord déterministe** : on lit la numérotation du document (chapitre, I, A, 1, a). L'IA n'intervient qu'en repli, et le résultat est marqué « déduit ».
- **Le code est corrigé par des tests exécutés**, pas par un avis de l'IA. L'IA explique seulement après coup.
- **Honnêteté** : sans clé IA, les fonctions IA sont désactivées et l'interface le dit. Rien n'est simulé.

## 5. Les données (tables principales)

- **User, UserSettings** : le compte et ses réglages.
- **Subject** (matière) → **Folder** (dossiers libres) → **Document** → **DocumentVersion** (l'original, immuable, avec empreinte SHA-256) → **DocumentChunk** (texte extrait par page, sert à la recherche).
- **DocumentAnalysis, CourseSection, Concept, ConceptRelation** : plan du cours et notions.
- **Note, MindMap…** : notes et cartes mentales.
- **Exercise, Question, ExerciseAttempt, Answer** : exercices et tentatives.
- **ConceptMastery** : maîtrise estimée par notion, avec confiance, recalculable depuis les preuves.
- **LabWorkspace, LabRun** : laboratoires de code et SQL.
- **AIUsageLog** : journal des appels IA.

Chaque table dépend d'un `userId` : chaque étudiant est isolé des autres. Une ressource qui n'est pas à toi renvoie **404**, jamais « interdit », pour ne pas révéler son existence.

## 6. L'authentification (ce qui a été fait ces derniers jours)

### Ce qui existait
- **Inscription par e-mail** : mot de passe haché avec **scrypt** (algorithme lent, avec un sel aléatoire), jamais stocké en clair.
- **Session maison** : cookie `sfs_session` **signé** (HMAC-SHA256), `HttpOnly` (illisible par JavaScript), valable 7 jours.
- **Connexion Google** via **Supabase Auth** : Google authentifie, Supabase renvoie vers `/auth/callback`, Niala ouvre alors sa propre session et ferme la session Supabase temporaire.

### Ce que j'ai ajouté : lier Google à un compte qui a déjà un mot de passe
**Problème** : une personne inscrite avec un mot de passe qui cliquait sur « Continuer avec Google » était refusée.

**Pourquoi pas une liaison automatique ?** Niala ne vérifie pas les e-mails à l'inscription. Un attaquant pourrait s'inscrire avec l'adresse de sa victime, attendre que la victime se connecte avec Google, et récupérer ses données. Il faut donc **deux preuves** : Google prouve l'adresse, le mot de passe prouve le compte.

**Le flux** :
1. L'utilisateur clique sur Google. Le retour détecte que l'adresse a déjà un compte à mot de passe.
2. Un cookie signé de 10 minutes (`sfs_google_link`) mémorise le profil Google. L'utilisateur est redirigé vers `/auth/link`.
3. Il saisit son mot de passe Niala. La route `POST /api/auth/link` vérifie le mot de passe (5 essais maximum par 10 minutes pour cette adresse).
4. Si c'est bon, l'identifiant Google est enregistré dans la nouvelle colonne `User.googleSub`, et la session s'ouvre.
5. Aux connexions suivantes, `signInWithGoogle` retrouve le compte par `googleSub` et connecte directement.

**Fichiers à connaître** : `src/server/services/accounts.ts` (la logique), `src/app/auth/callback/route.ts` (le retour Google), `src/app/api/auth/link/route.ts` (la confirmation), `src/features/auth/link-google-view.tsx` (la page), `src/lib/auth.ts` (cookies signés).

**État** : codé, 479 tests passent, build OK, poussé sur la branche `feat/liaison-google-mot-de-passe`. **Pas encore en production**, car la migration de la colonne `googleSub` doit d'abord être appliquée sur ta base (`npm run db:deploy`).

## 7. Le travail sur le dashboard et l'interface IA (session précédente)

- **Dashboard** : même source de données pour le résumé et le mini-emploi du temps ; bascule automatique vers le lendemain à **19 h** sans rechargement ; états distincts (aucun agenda, erreur, aucun cours, tous terminés).
- **Derniers cours** : classement 01 à 03 basé sur la vraie date d'ouverture (`last_opened_at`), sans doublon.
- **Icônes de matières** : choisies d'après le sens du titre, enregistrées en base (colonne `icon`), affichées partout.
- **Discussion IA** : écran d'accueil avec suggestions, bulles distinctes, animation liée à l'état réel du traitement, boutons Arrêter / Recommencer / Réessayer, Markdown, tableaux, code coloré, formules mathématiques.
- **Thème clair** : palette lavande centralisée en variables CSS, contraste vérifié (≥ 4,6:1), thème sombre conservé.

## 8. La sécurité, en bref

| Sujet | Ce qui est fait |
|---|---|
| Mots de passe | scrypt + sel, jamais en clair |
| Sessions | cookie signé, `HttpOnly`, `secure` en production, secret obligatoire en production |
| Isolation | chaque lecture passe par un filtre propriétaire ; 404 sur la ressource d'autrui ; RLS activé en base |
| Fichiers importés | type autorisé, **vérification de la signature réelle du fichier**, taille bornée, empreinte SHA-256 |
| Code de l'étudiant | exécuté dans un **processus séparé**, sans variables d'environnement, avec des moteurs WebAssembly, délai de 5 s, mémoire et sortie bornées |
| SQL de l'étudiant | base jetable en mémoire ; la vraie base n'est jamais touchée |
| Erreurs | message générique avec une référence, pas de fuite technique |
| Abus | limites de débit sur les routes sensibles, quota IA quotidien |

## 9. Les tests

479 tests automatiques (`npx vitest run`). Ils couvrent les règles pures, les services sur une vraie base (PGlite, une base Postgres en mémoire), l'authentification, l'exécution isolée avec de vraies attaques simulées, et un **parcours complet** (import → analyse → note → carte → exercice → maîtrise → tableau de bord → laboratoire).

## 10. Ce qui n'a PAS été vérifié (à dire honnêtement)

- Les fonctions IA n'ont pas toutes été éprouvées sur de vrais cours avec le vrai modèle ; les seuils sont à ajuster à l'usage.
- La liaison Google n'a pas été jouée dans un vrai navigateur avec Google (pas de clés dans l'environnement de travail).
- Le lecteur PDF avec un vrai fichier n'a pas été testé dans un navigateur après les dernières modifications.
- Pas d'isolation réseau système pour le code exécuté, ni de plafond mémoire dur pour Python et SQL.
- Pas d'OCR : les PDF scannés sont lisibles mais pas analysables.
- Les formules de maîtrise sont raisonnées, pas calibrées sur de vrais étudiants.
- Le bouton « Arrêter » de l'IA ne fonctionne pas toujours si plusieurs instances du serveur tournent.

## 11. Questions probables à l'oral, et réponses courtes

**Pourquoi une base Postgres et pas des fichiers ?** Plusieurs utilisateurs, des relations entre les données (matière → documents → notions), des transactions et des migrations versionnées.

**Comment protégez-vous les mots de passe ?** Hachage scrypt avec un sel aléatoire par mot de passe ; on ne peut pas retrouver le mot de passe, seulement vérifier une saisie.

**Qu'est-ce qu'un cookie `HttpOnly` signé ?** `HttpOnly` : JavaScript ne peut pas le lire (protège du vol par script). Signé : toute modification est détectée grâce au secret du serveur.

**Pourquoi ne pas lier Google automatiquement ?** Risque de prise de compte : les e-mails ne sont pas vérifiés à l'inscription. On exige le mot de passe en plus.

**Que se passe-t-il si l'IA invente une réponse ?** Les citations sont retrouvées dans le texte réel ; sinon la question est rejetée. La sortie doit respecter un schéma strict. Barème et bonnes réponses sont décidés par le serveur.

**Comment corrigez-vous du code ?** On l'exécute dans un processus isolé et on lance des tests (y compris des tests cachés). Le verdict vient des tests, pas de l'IA.

**Qu'est-ce qu'une injection de prompt ?** Un document qui contient des consignes pour détourner l'IA. On encadre le texte par une balise aléatoire, on interdit d'obéir au document, et on valide la sortie.

**Comment le site est-il déployé ?** Le code est sur GitHub ; à chaque changement de `main`, Vercel construit et publie le site. La base est sur Supabase.

**Qu'est-ce qu'une migration ?** Un script versionné qui fait évoluer le schéma de la base (par exemple ajouter la colonne `googleSub`). On l'applique avec `npm run db:deploy`.

**Quelles sont les limites ?** Voir la section 10 : dis-les franchement, c'est plus crédible qu'un projet présenté comme parfait.

## 12. Pour te préparer

1. Relis la section 1, 3, 4 et 6 : ce sont celles qu'on te posera le plus probablement.
2. Ouvre le site, connecte-toi, et parcours : import d'un cours, notes, exercice, laboratoire, chat. Sache montrer chaque chose en une minute.
3. Prépare ta réponse à : « Qu'est-ce que tu as fait toi-même, et qu'est-ce que tu as demandé à l'IA ? » Sois précis et honnête sur ta part.
4. Envoie-moi la consigne du prof : je te ferai la correspondance exacte entre ses demandes et ce que le projet contient.
