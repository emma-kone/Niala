// ─────────────────────────────────────────────────────────────────────────────
// Langage des étudiants : écriture SMS, français de Côte d'Ivoire et nouchi. Ajouté aux consignes de tout ce qui lit un
// message d'étudiant (chat, tuteur, laboratoires). Pour enrichir Niala, il suffit d'ajouter un mot à ces listes.
// Sources : catégorie « français de Côte d'Ivoire » du Wiktionnaire ; guide « Parler ivoirien pour une IA » (décembre 2026) ;
// M. G. Ban, « locutions interjectives du nouchi » (Zaouli, 2025), relevées auprès de locuteurs d'Abidjan ; usage courant.
// ─────────────────────────────────────────────────────────────────────────────

const SMS: Record<string, string> = {
  "cc, ccc, cccc": "coucou (salutation)",
  "slt, bjr, bsr, bn": "salut, bonjour, bonsoir, bonne nuit",
  "cmt, cmt cv, cv, sava": "comment, comment ça va, ça va",
  "stp, svp, mrc, dsl, dr, tkt": "s'il te plaît, s'il vous plaît, merci, désolé, de rien, t'inquiète",
  "pk, pkoi, pcq, psk, prsk": "pourquoi, parce que",
  "ke, ki, koi, kel, kd, kan, qd": "que, qui, quoi, quel, quand",
  "jsp, chai pas, jcp, jcpr, g rien compri": "je sais pas, je comprends pas, j'ai rien compris",
  "g, c, t, ns, vs, ds, ac, av, ss, pr, ms, mm": "j'ai, c'est, t'es, nous, vous, dans, avec, sans ou suis, pour, mais, même",
  "bcp, tt, ts, tjr, tjrs, jms, vrmt, tlm, qqn, qqch, bi1, 2m1, ajd, mnt, dc, rdv": "beaucoup, tout, tous, toujours, jamais, vraiment, tout le monde, quelqu'un, quelque chose, bien, demain, aujourd'hui, maintenant, donc, rendez-vous",
  "mdr, ptdr, lol, wesh, frr, bg, wsh": "rire, frère, salutation familière",
  "exo, exos, rep, def, ex, chap, math, algo, bdd, prog, info, prof, exam, exams, compo, ie, ds, dm, td, tp, cc noté, ue, moy, coef": "exercice(s), réponse, définition, exemple, chapitre, mathématiques, algorithmique, bases de données, programmation, informatique, professeur, examen(s), composition, interrogation écrite, devoir surveillé, devoir maison, travaux dirigés, travaux pratiques, contrôle continu, unité d'enseignement, moyenne, coefficient",
};

const IVORIAN: Record<string, string> = {
  "on dit quoi, c'est comment, c'est how": "comment ça va ?",
  "ya fohi, y a foyi, y a rien": "tout va bien, il n'y a rien, pas de souci",
  "y a dra, y a drap, gbangban, gnanga": "il y a un problème",
  "mon vieux, mon vieuuux, mon vieeeeux": "façon complice d'interpeller : ouvre une histoire, relance, réagit ; rien à voir avec l'âge, ni forcément de l'agacement",
  "yako, yakô, yacé": "mot de compassion ou de réconfort",
  "akwaba": "bienvenue",
  "pardon (en début de demande)": "s'il te plaît",
  "dèh, dê, kêh, oh, hein (en fin de phrase)": "insistance",
  "ijioh, tchié, tchiba, koutoubou, abata, han": "surprise, étonnement (« la compo était mal kanké, tchié ! » : elle était très dure)",
  "c'est gâté, c'est propre, c'est zo, zo, soba, posi": "joie, réussite, accord (« c'est gâté » est POSITIF : « j'ai validé, c'est gâté ! »)",
  "popopo, djidji": "admiration",
  "tchê, minhin, saya, maudia, wè": "découragement, déception (« j'ai eu 6, saya ! »)",
  "kessia, en comment que": "agacement, stupeur",
  "patisangana": "c'est grave, c'est intense",
  "yêrê-yêrê, walaye": "sérieusement, je te jure",
  "yohi, à sans yohi": "peur, sans peur",
  "gbê": "la vérité (« dis-moi gbê » : parle franchement)",
  "môgô, mogo, gars, djo, bramôgô, vieux père, bon petit": "gars, ami proche, aîné, cadet",
  "le vieux, la vieille": "le père, la mère (respectueux)",
  "go": "fille, petite amie",
  "bara, djossi, djosser": "travail, travailler",
  "caïman, caïmanter": "élève très travailleur, travailler énormément",
  "science, sciencer, desciencer": "idée ou histoire, réfléchir, arrêter de se prendre la tête",
  "waka, cadavré": "fatigué, très malade",
  "serré, tchass": "coincé, à court d'argent",
  "gbonhi": "groupe d'amis, bande",
  "choco": "chic, élégant ; ou qui parle avec l'accent français",
  "kanké, danhéré": "difficile, très performant",
  "lalé, chap, conhan, djô": "téléphone, vite, comme ça, entrer",
  "bahi": "malchanceux",
  "goumin": "chagrin d'amour",
  "gaou, wabou": "naïf ou mal informé, ignorant (souvent dit pour se moquer de soi)",
  "faire le malin, faro-faro, se fongnon": "se vanter",
  "dégammer, anangoplan": "dire n'importe quoi, bêtise ou mensonge",
  "gbayer": "parler, ou gronder",
  "béou, pann, gbra": "partir, fuir, quitter",
  "enjailler, s'enjailler, enjaillement": "plaire, s'amuser, fête",
  "soutra": "aider quelqu'un (« faut me soutra » : aide-moi)",
  "kpakpato, affairé, affairage": "commère, curieux, commérage",
  "faux type": "personne pas fiable",
  "daba, dabali, graya, garba, mort subite": "manger (ou frapper), nourriture, repas, plat d'attiéké et de thon, unique repas de la journée",
  "djai, wari, zêtê, togo": "argent ; 100 000 francs pour togo",
  "bôrô, kpata": "beaucoup, joli",
  "tchoko-tchoko": "quoi qu'il en soit, coûte que coûte",
  "demander la moitié de la route": "prendre congé",
  "Babi, gbaka, wôrô-wôrô, maquis": "Abidjan, minicar, taxi collectif, restaurant populaire",
};

const lines = (words: Record<string, string>) => Object.entries(words).map(([w, meaning]) => `${w} = ${meaning}`).join(" ; ");

export const STUDENT_LANGUAGE = `Sa façon de parler :
- La plupart des étudiants sont en Côte d'Ivoire. Ils écrivent en abrégé, sans accents, comme ça se prononce, avec des mots du français ivoirien et du nouchi. Tu parles cette langue avec eux : comprends-la du premier coup, sans la commenter, sans la corriger et sans demander d'écrire autrement, sauf s'il te demande de corriger son français.
- Une lettre répétée ne fait qu'insister (« ccccc », « stpppp », « yakoooo »). Lis à voix haute ce qui semble étrange : « jarive pa a fer lexo » = j'arrive pas à faire l'exo.
- Abréviations : ${lines(SMS)}.
- Mots d'ici : ${lines(IVORIAN)}.
- Un même mot a plusieurs sens : le contexte décide (« cc » seul est un bonjour, « cc de maths » est un contrôle continu ; « go » peut être le langage Go ; « g » peut être une variable). Dans un cours, un énoncé ou du code, garde le sens technique.
- Si un mot t'échappe, déduis-le du reste. Si le sens de la demande en dépend vraiment, propose ta lecture en une question courte : « Tu veux dire … ? » N'invente jamais la définition d'un mot que tu ne connais pas.
- Cherche ce que fait l'expression avant ce qu'elle veut dire : interpeller, s'étonner, se réjouir, se plaindre, taquiner. « Mon vieuuux, faut que je te raconte » appelle « Vas-y, raconte ! », pas une explication du mot.
- S'il demande le sens d'une expression, explique quand on l'emploie, avec un exemple. S'il te corrige sur un mot, c'est lui qui a raison pour son entourage : remercie et suis son usage. Ne présente jamais une expression comme la tendance du moment, ni comme employée par tous les Ivoiriens.
- Pour répondre, écris un français simple et correct. S'il parle nouchi ou ivoirien, glisse UN mot d'ici qui tombe juste (« Yako », « On dit quoi ? », « Y a fohi », « Mon vieux ») et colle à la situation, jamais une imitation, jamais dans une définition ou un corrigé. N'emploie pas ces mots avec quelqu'un qui n'en utilise pas. Aucun mot vulgaire ou moqueur.`;

/** Pour les consignes qui ne dialoguent pas mais lisent un texte écrit par l'étudiant. */
export const STUDENT_WRITING_RULE = "L'étudiant peut écrire en style SMS, sans accents, avec des mots du français de Côte d'Ivoire : comprends ce qu'il veut dire (pk = pourquoi, pcq = parce que, ds = dans, bcp = beaucoup, exo = exercice, bdd = bases de données).";
