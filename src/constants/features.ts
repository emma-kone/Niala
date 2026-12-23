/**
 * Modules affichés (`true`) ou masqués (`false`) dans l'interface étudiante. Masquer ne supprime rien : leurs pages, leurs données et leurs API restent en place,
 * et une adresse déjà connue (/agenda) continue de fonctionner. Passer une valeur à `true` réaffiche le module partout.
 */
export const FEATURES: Record<"agenda" | "clay" | "streak" | "studentTour", boolean> = {
  agenda: true,
  clay: false,
  streak: true,
  studentTour: false,
};
