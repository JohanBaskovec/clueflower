import type { Language } from "./language.js";

/**
 * Everything that can go wrong and is shown to a player travels as a code
 * plus parameters, never as a sentence, so each player reads it in their
 * own interface language.
 */
export type ProblemCode =
  | "internal"
  | "invalidRequest"
  // Clues
  | "clueNotOneWord"
  | "clueOnBoard"
  | "clueTooClose"
  | "clueCount"
  | "clueEmpty"
  | "clueTarget"
  // Turns
  | "notClueTime"
  | "partnerGivesClue"
  | "noFlowersLeft"
  | "passOnlyFirst"
  | "notPickTime"
  | "ownClue"
  | "noSuchCard"
  | "alreadyBloomed"
  | "alreadyPickedForPartner"
  | "amanitaRuledOut"
  | "weedRuledOut"
  | "pickFirst"
  | "partnerFlowersDone"
  // Rooms
  | "gameNotStarted"
  | "notInRoom"
  | "noGameToReplay"
  | "gameStillRunning"
  | "roomFull"
  | "roomNotFound"
  | "missingPlayerId"
  | "roomIdTaken"
  | "noFreeCode"
  | "tooManySoloGames"
  | "tooManyRooms"
  // Lobby
  | "notHost"
  | "notInLobby"
  | "nicknameNeeded"
  | "partnerMissing"
  | "partnerNotReady"
  // The AI partner
  | "aiRoomBudget"
  | "aiDailyBudget"
  | "aiKeyRejected"
  | "aiRateLimited"
  | "aiRequestRefused"
  | "aiFailed"
  // Connection (raised by the browser itself)
  | "serverDown"
  | "notConnected"
  | "noAnswer"
  | "connectionLost";

export interface Problem {
  code: ProblemCode;
  params?: Record<string, string | number>;
}

export const problem = (code: ProblemCode, params?: Problem["params"]): Problem =>
  params ? { code, params } : { code };

type Texts = Record<ProblemCode, string>;

/** {name} is replaced by params.name. French uses non-breaking spaces before : ! ? and inside « ». */
const TEXTS: Record<Language, Texts> = {
  en: {
    internal: "Something went wrong ({detail}).",
    invalidRequest: "Invalid request.",
    clueNotOneWord: "A clue is a single word (letters, hyphens and apostrophes only).",
    clueOnBoard: '"{word}" is on the board.',
    clueTooClose: '"{word}" is too close to "{card}", which is on the board.',
    clueCount: "The number must be between 1 and {max}.",
    clueEmpty: "Type a clue first.",
    clueTarget: "A clue can only point to your own flowers that have not bloomed.",
    notClueTime: "It is not time for a clue.",
    partnerGivesClue: "Your partner gives the clue today.",
    noFlowersLeft: "All your flowers have bloomed already.",
    passOnlyFirst: "Only the first clue of the season can be handed over.",
    notPickTime: "It is not time to pick.",
    ownClue: "You gave this clue; your partner picks.",
    noSuchCard: "There is no such card.",
    alreadyBloomed: "That flower has already bloomed.",
    alreadyPickedForPartner: "That card was already picked for your partner.",
    amanitaRuledOut: "You already found the Amanita that was a flower for your partner: your other Amanitas cannot be.",
    weedRuledOut: "You already found the {count} weeds that were flowers for your partner: your other weeds cannot be.",
    pickFirst: "Pick at least one card before stopping.",
    partnerFlowersDone: "All of your partner's flowers have bloomed; they pick the rest.",
    gameNotStarted: "The game has not started yet.",
    notInRoom: "You are not a Gardener in this room.",
    noGameToReplay: "No game to replay.",
    gameStillRunning: "The current game is still running.",
    roomFull: "This garden already has two Gardeners.",
    roomNotFound: "This garden does not exist (or has been cleared).",
    missingPlayerId: "Missing player id.",
    roomIdTaken: "Room id already taken.",
    noFreeCode: "Could not find a free garden code. Try again.",
    tooManySoloGames:
      "You have started a lot of games with Claude this hour. Take a short break and try again later.",
    tooManyRooms: "Too many new gardens from your connection this hour. Try again later.",
    notHost: "Only the Gardener who opened this garden can do that.",
    notInLobby: "That can only be changed between games.",
    nicknameNeeded: "Choose a nickname first.",
    partnerMissing: "Your fellow Gardener has not joined yet.",
    partnerNotReady: "Your fellow Gardener is not ready yet.",
    aiRoomBudget:
      "This garden has used its share of Claude's help, so the practice bot is playing. Start a new game from the home page to play with Claude again.",
    aiDailyBudget: "Claude has helped as many gardens as it can today, so the practice bot is playing until tomorrow (UTC).",
    aiKeyRejected: "The Claude API key was rejected, so the practice bot stepped in.",
    aiRateLimited: "Claude is over its usage limits right now, so the practice bot stepped in.",
    aiRequestRefused:
      "The Claude API refused the request (the monthly spend limit may be reached), so the practice bot stepped in.",
    aiFailed: "Claude could not play this move, so the practice bot stepped in.",
    serverDown: "The garden server is not answering. Is it running?",
    notConnected: "Not connected to the garden. Reconnecting…",
    noAnswer: "The garden server did not answer. Try again.",
    connectionLost: "Connection lost. Try again.",
  },
  fr: {
    internal: "Une erreur est survenue ({detail}).",
    invalidRequest: "Requête invalide.",
    clueNotOneWord: "Un indice est un seul mot (lettres, traits d'union et apostrophes uniquement).",
    clueOnBoard: "« {word} » est sur le plateau.",
    clueTooClose: "« {word} » est trop proche de « {card} », qui est sur le plateau.",
    clueCount: "Le nombre doit être entre 1 et {max}.",
    clueEmpty: "Tape d'abord un indice.",
    clueTarget: "Un indice ne peut désigner que tes propres fleurs qui n'ont pas encore éclos.",
    notClueTime: "Ce n'est pas le moment de donner un indice.",
    partnerGivesClue: "C'est ton partenaire qui donne l'indice aujourd'hui.",
    noFlowersLeft: "Toutes tes fleurs ont déjà éclos.",
    passOnlyFirst: "Seul le premier indice de la saison peut être cédé.",
    notPickTime: "Ce n'est pas le moment de choisir une carte.",
    ownClue: "Tu as donné cet indice ; c'est ton partenaire qui choisit.",
    noSuchCard: "Cette carte n'existe pas.",
    alreadyBloomed: "Cette fleur a déjà éclos.",
    alreadyPickedForPartner: "Cette carte a déjà été choisie pour ton partenaire.",
    amanitaRuledOut: "Tu as déjà trouvé l'amanite qui était une fleur pour ton partenaire : tes autres amanites ne peuvent pas l'être.",
    weedRuledOut: "Tu as déjà trouvé les {count} mauvaises herbes qui étaient des fleurs pour ton partenaire : tes autres mauvaises herbes ne peuvent pas l'être.",
    pickFirst: "Choisis au moins une carte avant de t'arrêter.",
    partnerFlowersDone: "Toutes les fleurs de ton partenaire ont éclos ; il ou elle choisit les dernières.",
    gameNotStarted: "La partie n'a pas encore commencé.",
    notInRoom: "Tu n'es pas jardinier dans ce jardin.",
    noGameToReplay: "Aucune partie à rejouer.",
    gameStillRunning: "La partie en cours n'est pas terminée.",
    roomFull: "Ce jardin a déjà deux jardiniers.",
    roomNotFound: "Ce jardin n'existe pas (ou a été effacé).",
    missingPlayerId: "Identifiant de joueur manquant.",
    roomIdTaken: "Ce code de jardin est déjà pris.",
    noFreeCode: "Aucun code de jardin libre n'a été trouvé. Réessaie.",
    tooManySoloGames:
      "Tu as lancé beaucoup de parties avec Claude cette heure-ci. Fais une petite pause et réessaie plus tard.",
    tooManyRooms: "Trop de nouveaux jardins depuis ta connexion cette heure-ci. Réessaie plus tard.",
    notHost: "Seul le jardinier qui a ouvert ce jardin peut faire cela.",
    notInLobby: "Cela ne peut être changé qu'entre deux parties.",
    nicknameNeeded: "Choisis d'abord un pseudo.",
    partnerMissing: "Ton partenaire jardinier n'est pas encore arrivé.",
    partnerNotReady: "Ton partenaire jardinier n'est pas encore prêt.",
    aiRoomBudget:
      "Ce jardin a utilisé sa part de l'aide de Claude, donc le robot d'entraînement joue. Lance une nouvelle partie depuis l'accueil pour rejouer avec Claude.",
    aiDailyBudget:
      "Claude a aidé autant de jardins que possible aujourd'hui, donc le robot d'entraînement joue jusqu'à demain (UTC).",
    aiKeyRejected: "La clé d'API Claude a été refusée, donc le robot d'entraînement a pris le relais.",
    aiRateLimited: "Claude a dépassé ses limites d'utilisation pour le moment, donc le robot d'entraînement a pris le relais.",
    aiRequestRefused:
      "L'API Claude a refusé la requête (la limite de dépenses mensuelle est peut-être atteinte), donc le robot d'entraînement a pris le relais.",
    aiFailed: "Claude n'a pas pu jouer ce coup, donc le robot d'entraînement a pris le relais.",
    serverDown: "Le serveur du jardin ne répond pas. Est-il lancé ?",
    notConnected: "Pas connecté au jardin. Reconnexion…",
    noAnswer: "Le serveur du jardin n'a pas répondu. Réessaie.",
    connectionLost: "Connexion perdue. Réessaie.",
  },
};

/** The sentence for a problem in the given language. */
export function problemText(p: Problem, language: Language): string {
  const template = TEXTS[language][p.code] ?? TEXTS.en.internal;
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(p.params?.[key] ?? ""));
}
