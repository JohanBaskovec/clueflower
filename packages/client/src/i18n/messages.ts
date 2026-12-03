import type { CardKind, Language } from "@clueflower/shared";

/** How to refer to someone: as a subject ("Claude"), at the start of a sentence, and as an owner. */
export interface Name {
  name: string;
  Name: string;
  /** en: "Claude's" (as in "Claude's side"); fr: "de Claude" (as in "le côté de Claude"). */
  of: string;
}

/**
 * Every interface text, in one shape per language. Adding a field here makes
 * the compiler ask for it in every language.
 */
export interface Messages {
  languageSwitch: string;
  names: { claude: Name; practice: Name; partner: Name; you: Name };
  /** A Gardener's nickname as a Name. */
  nickname: (nickname: string) => Name;
  kinds: Record<CardKind, string>;
  home: {
    title: string;
    lead: string;
    playClaude: string;
    playFriend: string;
    howTo: string;
    rules: string[];
  };
  lobby: {
    title: string;
    invite: string;
    copy: string;
    copied: string;
    code: string;
    gardeners: string;
    host: string;
    you: string;
    ready: string;
    notReady: string;
    away: string;
    emptySeat: string;
    noNickname: string;
    setup: string;
    words: string;
    wordsHint: string;
    wordsChosen: (language: string) => string;
    nickname: string;
    nicknamePlaceholder: string;
    readyButton: string;
    notReadyButton: string;
    start: string;
    waitJoin: string;
    waitReady: (partner: Name) => string;
    waitHost: (host: Name) => string;
    youAreReady: string;
    needNickname: string;
  };
  room: { opening: string; back: string; reconnecting: string };
  status: {
    day: string;
    of: string;
    bloomed: string;
    yourSideLeft: (n: number) => string;
    with: (partner: Name) => string;
    away: string;
    suddenDeath: string;
    hitPoints: (n: number) => string;
    words: (language: string) => string;
  };
  board: {
    legend: (partner: Name) => string;
    bloomed: string;
    onYourSide: (kind: string) => string;
    weedOnYourSide: string;
    weedOnTheirSide: (partner: Name) => string;
    onTheirSide: (kind: string, partner: Name) => string;
    maybe: string;
    target: string;
    pick: (word: string) => string;
    linked: (clues: string) => string;
  };
  clueForm: {
    clue: string;
    placeholder: string;
    for: string;
    give: string;
    tapFlowers: string;
    targets: (words: string, n: number) => string;
  };
  turn: {
    won: (daysLeft: number) => string;
    lostAmanita: string;
    lostSuddenDeath: string;
    lostOutOfDays: string;
    bothSidesShown: (partner: Name) => string;
    playAgain: string;
    suddenDeathTitle: string;
    suddenDeathRules: string;
    suddenDeathStakes: string;
    findPartnerFlowers: (n: number, partner: Name) => string;
    foundAllPartnerFlowers: (partner: Name) => string;
    partnerMustFind: (n: number, partner: Name) => string;
    allYoursBloomed: string;
    choosing: (partner: Name) => string;
    firstClueTitle: string;
    clueHint: string;
    or: string;
    letStart: (partner: Name) => string;
    yourClueTitle: string;
    partnerDone: (partner: Name) => string;
    pickOn: (partner: Name) => string;
    keepGoing: string;
    picksLeft: (n: number) => string;
    stop: string;
    tapToMark: string;
    thinking: (partner: Name) => string;
    picking: (partner: Name, word: string, count: number) => string;
  };
  log: {
    title: string;
    day: string;
    /** `targets`: the words the clue was meant for, shown once the game is over. */
    clue: (by: Name, clue: string, targets: string | null) => string;
    bloomed: (word: string) => string;
    weed: (word: string, side: Name) => string;
    amanita: (word: string, side: Name) => string;
    stopped: (by: Name) => string;
    passed: (by: Name, to: Name) => string;
    suddenDeath: string;
    won: string;
    lostAmanita: string;
    lostSuddenDeath: string;
    lostOutOfDays: string;
  };
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
/** Non-breaking space, used before French ":", "!", "?" and ";". */
const nb = " ";

const en: Messages = {
  languageSwitch: "Interface language",
  names: {
    claude: { name: "Claude", Name: "Claude", of: "Claude's" },
    practice: { name: "the practice bot", Name: "The practice bot", of: "the practice bot's" },
    partner: { name: "your partner", Name: "Your partner", of: "your partner's" },
    you: { name: "you", Name: "You", of: "your" },
  },
  nickname: (n) => ({ name: n, Name: n, of: /s$/i.test(n) ? `${n}'` : `${n}'s` }),
  kinds: { flower: "flower", weed: "weed", amanita: "Amanita" },
  home: {
    title: "Grow a garden with one-word clues",
    lead:
      "You and your partner each see a different side of the garden key. Take turns giving one-word clues that lead the other to your flowers. Find all 15 flowers in 9 days, and never pick an Amanita.",
    playClaude: "Play with Claude",
    playFriend: "Play with a friend",
    howTo: "How to play",
    rules: [
      "Each Gardener sees 25 words and their own side of the key: 9 🌸 flowers, 13 🌿 weeds and 3 🍄 Amanitas.",
      "The two sides overlap: 3 flowers are flowers for both of you, and one Amanita is deadly for both. A flower on your side can be an Amanita on your partner's.",
      "Whoever has a good clue first starts. A clue is one word, like “petal”: type it, then tap the flowers on your side it is for. The number of flowers is shown with the clue.",
      "Your partner picks cards one at a time, judged by your side (tap a card to mark it ✓, then 👆 to pick it). A flower lets them keep going, a weed ends the day, an Amanita loses the game.",
      "Then it's their turn to give a clue. Find all 15 flowers before the 9 days are over.",
      "🌙 Flowers left after day 9? Sudden death: no more clues, each of you picks the other's last flowers, and any miss loses.",
    ],
  },
  lobby: {
    title: "Getting the garden ready",
    invite: "Send this link to your fellow Gardener:",
    copy: "Copy link",
    copied: "Copied",
    code: "Garden code",
    gardeners: "Gardeners",
    host: "host",
    you: "you",
    ready: "ready",
    notReady: "not ready yet",
    away: "away",
    emptySeat: "Waiting for someone to join…",
    noNickname: "choosing a nickname…",
    setup: "Game setup",
    words: "Words",
    wordsHint: "The language of the cards and clues.",
    wordsChosen: (language) => `Words: ${language}`,
    nickname: "Your nickname",
    nicknamePlaceholder: "e.g. Rosa",
    readyButton: "I'm ready",
    notReadyButton: "Not ready",
    start: "Start the game",
    waitJoin: "Waiting for your fellow Gardener to join.",
    waitReady: (p) => `Waiting for ${p.name} to be ready.`,
    waitHost: (p) => `Waiting for ${p.name} to start the game.`,
    youAreReady: "You're ready.",
    needNickname: "Choose a nickname first.",
  },
  room: { opening: "Opening the garden gate…", back: "Back to the gate", reconnecting: "Reconnecting…" },
  status: {
    day: "Day",
    of: "of",
    bloomed: "bloomed",
    yourSideLeft: (n) => `Your side: ${n} left`,
    with: (p) => `With ${p.name}`,
    away: " (away)",
    suddenDeath: "🌙 Sudden death",
    hitPoints: (n) => `${n} hit ${plural(n, "point", "points")}`,
    words: (language) => `Words: ${language}`,
  },
  board: {
    legend: (p) =>
      `Colours show your side of the key: green for the flowers ${p.name} should find from your clues, light brown for weeds, black for Amanitas. A brown dot bottom left: picked as a weed on your side · bottom right: on ${p.of} side.`,
    bloomed: "bloomed",
    onYourSide: (kind) => `${kind} on your side`,
    weedOnYourSide: "picked as a weed on your side",
    weedOnTheirSide: (p) => `picked as a weed on ${p.of} side`,
    onTheirSide: (kind, p) => `${kind} on ${p.of} side`,
    maybe: "marked as maybe",
    target: "chosen for your clue",
    pick: (word) => `Pick ${word}`,
    linked: (clues) => `your clue: ${clues}`,
  },
  clueForm: {
    clue: "Clue",
    placeholder: "one word",
    for: "For",
    give: "Give clue",
    tapFlowers: "Tap the green cards (your flowers) that your clue is for.",
    targets: (words, n) => `${words} (${n})`,
  },
  turn: {
    won: (d) => `The garden is in full bloom! ${d} ${plural(d, "day", "days")} to spare.`,
    lostAmanita: "An Amanita poisoned the garden. 🍄",
    lostSuddenDeath: "A weed choked the garden in sudden death. 🌿",
    lostOutOfDays: "The season ended before every flower bloomed.",
    bothSidesShown: (p) => `Both sides of the key are now shown: the dot in the top right corner is ${p.of} side.`,
    playAgain: "Play again",
    suddenDeathTitle: "🌙 Sudden death",
    suddenDeathRules:
      "The days are over and no more clues can be given. Each of you picks the flowers you think are on the other's side.",
    suddenDeathStakes: "Any weed or Amanita loses the game.",
    findPartnerFlowers: (n, p) => `Find ${p.of} last ${n} ${plural(n, "flower", "flowers")}.`,
    foundAllPartnerFlowers: (p) => `You've found all of ${p.of} flowers.`,
    partnerMustFind: (n, p) => `${p.Name} must find your last ${n}.`,
    allYoursBloomed: "All of your flowers have bloomed.",
    choosing: (p) => `${p.Name} is choosing…`,
    firstClueTitle: "Who has a good clue?",
    clueHint: "Link as many of your green flowers as you safely can, and stay far from your black Amanitas.",
    or: "or",
    letStart: (p) => `Let ${p.name} start`,
    yourClueTitle: "Your clue",
    partnerDone: (p) => `All of ${p.of} flowers have bloomed, so you give every clue from now on.`,
    pickOn: (p) => `Pick the cards you think are 🌸 flowers on ${p.of} side.`,
    keepGoing: "Keep going while you find flowers; a weed ends the day.",
    picksLeft: (n) => `You may pick ${n} more today.`,
    stop: "Stop for today",
    tapToMark: "Tap a card to mark it ✓ as a maybe, then press 👆 on it to pick it.",
    thinking: (p) => `${p.Name} is thinking of a clue…`,
    picking: (p, word, count) => `${p.Name} is picking cards for “${word}” ${count}…`,
  },
  log: {
    title: "Garden journal",
    day: "Day",
    clue: (by, clue, targets) => `${by.Name}: ${clue}${targets ? ` for ${targets}` : ""}`,
    bloomed: (word) => `🌸 ${word} bloomed`,
    weed: (word, side) => `🌿 ${word} was a weed on ${side.of} side`,
    amanita: (word, side) => `🍄 ${word} was an Amanita on ${side.of} side!`,
    stopped: (by) => `${by.Name} stopped for the day`,
    passed: (by, to) => `${by.Name} let ${to.name} give the first clue`,
    suddenDeath: "🌙 Sudden death: no more clues, any miss loses",
    won: "🌼 Every flower bloomed",
    lostAmanita: "The garden was poisoned",
    lostSuddenDeath: "A weed in sudden death",
    lostOutOfDays: "The season ended",
  },
};

const fr: Messages = {
  languageSwitch: "Langue de l'interface",
  names: {
    claude: { name: "Claude", Name: "Claude", of: "de Claude" },
    practice: { name: "le robot d'entraînement", Name: "Le robot d'entraînement", of: "du robot d'entraînement" },
    partner: { name: "ton partenaire", Name: "Ton partenaire", of: "de ton partenaire" },
    you: { name: "toi", Name: "Toi", of: "de toi" },
  },
  nickname: (n) => ({ name: n, Name: n, of: /^[aeiouyhàâäéèêëîïôöùûü]/i.test(n) ? `d'${n}` : `de ${n}` }),
  kinds: { flower: "fleur", weed: "mauvaise herbe", amanita: "amanite" },
  home: {
    title: "Faites pousser un jardin avec des indices d'un mot",
    lead:
      "Ton partenaire et toi voyez chacun un côté différent de la clé du jardin. Donnez-vous à tour de rôle des indices d'un seul mot pour guider l'autre vers vos fleurs. Trouvez les 15 fleurs en 9 jours, sans jamais choisir une amanite.",
    playClaude: "Jouer avec Claude",
    playFriend: "Jouer avec un ami",
    howTo: "Comment jouer",
    rules: [
      `Chaque jardinier voit 25 mots et son propre côté de la clé${nb}: 9 🌸 fleurs, 13 🌿 mauvaises herbes et 3 🍄 amanites.`,
      `Les deux côtés se recoupent${nb}: 3 fleurs sont des fleurs pour vous deux, et une amanite est mortelle pour les deux. Une fleur de ton côté peut être une amanite du côté de ton partenaire.`,
      `Le premier qui a un bon indice commence. Un indice, c'est un seul mot, comme «${nb}pétale${nb}»${nb}: tape-le, puis touche les fleurs de ton côté qu'il désigne. Le nombre de fleurs s'affiche avec l'indice.`,
      "Ton partenaire choisit les cartes une par une, jugées selon ton côté (touche une carte pour la marquer ✓, puis 👆 pour la choisir). Une fleur lui permet de continuer, une mauvaise herbe termine la journée, une amanite fait perdre la partie.",
      "Ensuite, c'est à son tour de donner un indice. Trouvez les 15 fleurs avant la fin des 9 jours.",
      `🌙 Il reste des fleurs après le jour 9${nb}? Mort subite${nb}: plus d'indices, chacun choisit les dernières fleurs de l'autre, et la moindre erreur fait perdre.`,
    ],
  },
  lobby: {
    title: "Préparation du jardin",
    invite: `Envoie ce lien à ton partenaire jardinier${nb}:`,
    copy: "Copier le lien",
    copied: "Copié",
    code: "Code du jardin",
    gardeners: "Jardiniers",
    host: "hôte",
    you: "toi",
    ready: "prêt",
    notReady: "pas encore prêt",
    away: "absent",
    emptySeat: "En attente d'un jardinier…",
    noNickname: "choisit un pseudo…",
    setup: "Réglages de la partie",
    words: "Mots",
    wordsHint: "La langue des cartes et des indices.",
    wordsChosen: (language) => `Mots${nb}: ${language.toLowerCase()}`,
    nickname: "Ton pseudo",
    nicknamePlaceholder: "ex. Rosa",
    readyButton: "Je suis prêt",
    notReadyButton: "Pas prêt",
    start: "Lancer la partie",
    waitJoin: "En attente de ton partenaire jardinier.",
    waitReady: (p) => `En attente que ${p.name} soit prêt.`,
    waitHost: (p) => `En attente que ${p.name} lance la partie.`,
    youAreReady: "Tu es prêt.",
    needNickname: "Choisis d'abord un pseudo.",
  },
  room: { opening: "Ouverture du portail du jardin…", back: "Retour au portail", reconnecting: "Reconnexion…" },
  status: {
    day: "Jour",
    of: "sur",
    bloomed: "écloses",
    yourSideLeft: (n) => `Ton côté${nb}: ${n} ${plural(n, "restante", "restantes")}`,
    with: (p) => `Avec ${p.name}`,
    away: " (absent)",
    suddenDeath: "🌙 Mort subite",
    hitPoints: (n) => `${n} ${plural(n, "point de vie", "points de vie")}`,
    words: (language) => `Mots${nb}: ${language.toLowerCase()}`,
  },
  board: {
    legend: (p) =>
      `Les couleurs montrent ton côté de la clé${nb}: en vert les fleurs que ${p.name} doit trouver grâce à tes indices, en brun clair les mauvaises herbes, en noir les amanites. Point brun en bas à gauche${nb}: choisie comme mauvaise herbe de ton côté · en bas à droite${nb}: du côté ${p.of}.`,
    bloomed: "éclose",
    onYourSide: (kind) => `${kind} de ton côté`,
    weedOnYourSide: "choisie comme mauvaise herbe de ton côté",
    weedOnTheirSide: (p) => `choisie comme mauvaise herbe du côté ${p.of}`,
    onTheirSide: (kind, p) => `${kind} du côté ${p.of}`,
    maybe: "marquée comme possible",
    target: "choisie pour ton indice",
    pick: (word) => `Choisir ${word}`,
    linked: (clues) => `ton indice${nb}: ${clues}`,
  },
  clueForm: {
    clue: "Indice",
    placeholder: "un mot",
    for: "Pour",
    give: "Donner l'indice",
    tapFlowers: "Touche les cartes vertes (tes fleurs) que ton indice désigne.",
    targets: (words, n) => `${words} (${n})`,
  },
  turn: {
    won: (d) => `Le jardin est en pleine floraison${nb}! ${d} ${plural(d, "jour", "jours")} d'avance.`,
    lostAmanita: "Une amanite a empoisonné le jardin. 🍄",
    lostSuddenDeath: "Une mauvaise herbe a étouffé le jardin pendant la mort subite. 🌿",
    lostOutOfDays: "La saison s'est terminée avant que toutes les fleurs aient éclos.",
    bothSidesShown: (p) =>
      `Les deux côtés de la clé sont maintenant visibles${nb}: le point en haut à droite montre le côté ${p.of}.`,
    playAgain: "Rejouer",
    suddenDeathTitle: "🌙 Mort subite",
    suddenDeathRules:
      "Les jours sont écoulés et plus aucun indice ne peut être donné. Chacun choisit les fleurs qu'il pense être du côté de l'autre.",
    suddenDeathStakes: "La moindre mauvaise herbe ou amanite fait perdre la partie.",
    findPartnerFlowers: (n, p) =>
      n === 1 ? `Trouve la dernière fleur ${p.of}.` : `Trouve les ${n} dernières fleurs ${p.of}.`,
    foundAllPartnerFlowers: (p) => `Tu as trouvé toutes les fleurs ${p.of}.`,
    partnerMustFind: (n, p) =>
      n === 1 ? `${p.Name} doit trouver ta dernière fleur.` : `${p.Name} doit trouver tes ${n} dernières fleurs.`,
    allYoursBloomed: "Toutes tes fleurs ont éclos.",
    choosing: (p) => `${p.Name} choisit…`,
    firstClueTitle: `Qui a un bon indice${nb}?`,
    clueHint: "Relie autant de tes fleurs vertes que possible sans risque, et reste loin de tes amanites noires.",
    or: "ou",
    letStart: (p) => `Laisser ${p.name} commencer`,
    yourClueTitle: "Ton indice",
    partnerDone: (p) => `Toutes les fleurs ${p.of} ont éclos, donc tu donnes tous les indices à partir de maintenant.`,
    pickOn: (p) => `Choisis les cartes qui sont selon toi des 🌸 fleurs du côté ${p.of}.`,
    keepGoing: `Continue tant que tu trouves des fleurs${nb}; une mauvaise herbe termine la journée.`,
    picksLeft: (n) => `Tu peux encore choisir ${n} ${plural(n, "carte", "cartes")} aujourd'hui.`,
    stop: "S'arrêter pour aujourd'hui",
    tapToMark: "Touche une carte pour la marquer ✓ comme possible, puis appuie sur 👆 pour la choisir.",
    thinking: (p) => `${p.Name} réfléchit à un indice…`,
    picking: (p, word, count) => `${p.Name} choisit des cartes pour «${nb}${word}${nb}» ${count}…`,
  },
  log: {
    title: "Journal du jardin",
    day: "Jour",
    clue: (by, clue, targets) => `${by.Name}${nb}: ${clue}${targets ? ` pour ${targets}` : ""}`,
    bloomed: (word) => `🌸 ${word} a éclos`,
    weed: (word, side) => `🌿 ${word} était une mauvaise herbe du côté ${side.of}`,
    amanita: (word, side) => `🍄 ${word} était une amanite du côté ${side.of}${nb}!`,
    stopped: (by) => `${by.Name} a mis fin à la journée`,
    passed: (by, to) => `${by.Name} a laissé ${to.name} donner le premier indice`,
    suddenDeath: `🌙 Mort subite${nb}: plus d'indices, la moindre erreur fait perdre`,
    won: "🌼 Toutes les fleurs ont éclos",
    lostAmanita: "Le jardin a été empoisonné",
    lostSuddenDeath: "Une mauvaise herbe pendant la mort subite",
    lostOutOfDays: "La saison est terminée",
  },
};

export const MESSAGES: Record<Language, Messages> = { en, fr };
