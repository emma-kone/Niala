# Variables d'environnement

| Variable | Obligatoire | Rôle |
|---|---|---|
| `DATABASE_URL` | oui | Connexion Postgres (pooler Supabase en production : `?pgbouncer=true`) |
| `DIRECT_URL` | oui | Connexion directe (migrations Prisma) |
| `AUTH_SECRET` | oui en production | Secret de signature des sessions, **32 caractères minimum** (`openssl rand -hex 32`) |
| `NEXT_PUBLIC_SUPABASE_URL` | pour le stockage Supabase | URL du projet Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | oui en production | Stockage des fichiers originaux (bucket privé `documents`, créé automatiquement). **Serveur uniquement : ne jamais exposer au client.** Sans elle : stockage disque local (développement). |
| `SUPABASE_STORAGE_BUCKET` | non | Nom du bucket (défaut `documents`) |
| `STORAGE_DIR` | non | Dossier du stockage local (défaut `./storage`) |
| `GEMINI_API_KEY` | pour les fonctions IA | Clé Google Gemini (fournisseur principal). **Serveur uniquement** : jamais dans le code, le client ou Git. Sans elle : plan issu de la numérotation seulement, les autres fonctions IA sont indisponibles et le disent |
| `GEMINI_MODEL` | non | Modèle Gemini (défaut `gemini-3.5-flash-lite`, vérifié disponible ; `gemini-3.6-flash` et `gemini-3.8-flash` existent mais répondaient très lentement ou en 503 lors des essais) |
| `TAVILY_API_KEY` | non | Recherche web du chat (https://tavily.com, offre gratuite). Cherche d'abord sur des domaines de référence (documentation officielle, universités, revues), puis élargit. **Serveur uniquement.** Sans elle, Niala essaie Google Search via Gemini, qui exige un plan Gemini payant (sinon quota refusé : la recherche web est alors indiquée « indisponible ») |
| `GEMINI_EMBEDDING_MODEL` | non | Modèle de vecteurs sémantiques (défaut `gemini-embedding-001`, 768 dimensions normalisées) |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | non | Repli, utilisé uniquement si `GEMINI_API_KEY` est absente |
| `AI_PROVIDER` | non | `openrouter` : les textes structurés (génération, correction, analyse) passent d'abord par OpenRouter, Gemini prend le relais au moindre échec. Toute autre valeur : Gemini seul |
| `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` | non | Clé et modèle OpenRouter (défaut `z-ai/glm-5.3:free` : texte seul, 50 requêtes par jour pour toute l'application, retrait annoncé le 7 janvier 2027). `GEMINI_API_KEY` reste nécessaire (chat, fichiers joints, vecteurs) |
| `AI_DAILY_CALL_LIMIT` | non | Appels IA maximum par utilisateur et par 24 h (défaut 300) |
| `LAB_MAX_CONCURRENT` | non | Nombre maximum d'exécutions isolées simultanées (défaut 3 ; chaque exécution Python pèse ~100 Mo) |
| `EXERCISE_MAX_QUESTIONS` | non | Nombre maximum de questions par exercice (défaut 40, plafond 100) |
| `NEXT_DIST_DIR` | non | Dossier de build Next (utilisé par `scripts/dev-local.mjs` pour coexister avec un autre `next dev`) |
| `PRISMA_LOG_QUERIES` | non | `1` pour journaliser les requêtes SQL en développement |

Un modèle `.env.example` (sans valeur) est fourni.

## Développement local sans Supabase

```bash
node scripts/dev-db.mjs      # Postgres local (PGlite) sur le port 5433, migrations appliquées
node scripts/dev-local.mjs   # Next.js sur http://localhost:3100 branché sur cette base
SF_PASSWORD='mot-de-passe-10-car-min' DATABASE_URL='postgresql://postgres:postgres@127.0.0.1:5433/postgres?connection_limit=1&pgbouncer=true' node scripts/create-user.mjs moi@exemple.fr "Mon nom"
```
