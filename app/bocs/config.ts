export const SL = [
  "Cadrage",
  "Préparation",
  "Opérationnalisation",
  "Formation",
  "Suivi opérationnel",
  "Évaluation",
  "Go Live",
];

export const MINS = ["MEN", "MASAE", "MINCOM", "MEP", "MI"];
export const PRIS = ["Haute", "Moyenne", "Basse"];
export const MBRS = ["PATE", "PCS", "PSII", "Ministère concerné"];

export const STATUTS: Record<string, string> = {
  todo: "À faire",
  doing: "En cours",
  blocked: "Bloqué",
  done: "Fait",
};

export type RubriqueItem = {
  l: string | null;
  name: string;
  resp: string;
  task: string | null;
};

export type Step = {
  label: string;
  items: RubriqueItem[];
};

export const STEPS: Step[] = [
  { label: "Cadrage", items: [] },
  {
    label: "Préparation",
    items: [
      { l: "A", name: "Planning", resp: "PATE", task: "Élaborer le calendrier de déploiement" },
      { l: "B", name: "Cartographie des projets", resp: "Ministère concerné", task: "Stabiliser la liste des projets à intégrer" },
      { l: "C", name: "Organisation & routines", resp: "PATE", task: "Définir les routines de suivi" },
      { l: "D", name: "Gouvernance", resp: "PATE", task: "Stabiliser le schéma organisationnel et désigner les points focaux" },
      { l: "E", name: "Plateforme & accès", resp: "PSII", task: "Identifier les utilisateurs et leurs niveaux d'accès" },
      { l: "F", name: "KPI de suivi", resp: "PATE", task: "Élaborer les KPI de déploiement" },
    ],
  },
  {
    label: "Opérationnalisation",
    items: [
      { l: null, name: "Intégration des données", resp: "PCS", task: "Préparer et intégrer les données projets" },
      { l: null, name: "Configuration du module", resp: "PSII", task: "Configurer le module ministériel" },
      { l: null, name: "Création des comptes", resp: "PSII", task: "Créer les comptes utilisateurs" },
      { l: null, name: "Contrôle qualité", resp: "PCS", task: "Mettre en place un contrôle qualité des données" },
    ],
  },
  {
    label: "Formation",
    items: [
      { l: "01", name: "Planning de formation", resp: "PATE", task: "Élaborer le planning de formation des acteurs ministériels" },
      { l: "02", name: "Formation des formateurs", resp: "PATE", task: "Former les formateurs" },
      { l: "03", name: "Formation des utilisateurs", resp: "PATE", task: "Former les utilisateurs sur la plateforme" },
      { l: "04", name: "Guides utilisateurs", resp: "PCS", task: "Mettre à disposition les guides utilisateurs" },
      { l: "05", name: "Sessions d'assistance", resp: "PATE", task: "Organiser les sessions d assistance et d accompagnement" },
    ],
  },
  {
    label: "Suivi opérationnel",
    items: [
      { l: null, name: "Animation des routines", resp: "PATE", task: "Animer les routines de suivi" },
      { l: null, name: "Participation au CoProj", resp: "PATE", task: "Participer aux réunions CoProj" },
      { l: null, name: "Suivi des KPI", resp: "PATE", task: "Suivre les KPI de déploiement" },
      { l: null, name: "Gestion des incidents", resp: "PSII", task: "Gérer les incidents techniques" },
    ],
  },
  {
    label: "Évaluation",
    items: [
      { l: null, name: "Analyse des KPI", resp: "PATE", task: "Analyser les indicateurs de performance" },
      { l: null, name: "Ajustements fonctionnels", resp: "PSII", task: "Effectuer les ajustements fonctionnels" },
      { l: null, name: "Renforcement de capacités", resp: "PATE", task: "Renforcer les capacités des équipes" },
    ],
  },
  {
    label: "Go Live — T4 2026",
    items: [
      { l: null, name: "Prise en main ministérielle", resp: "Ministère concerné", task: "Assurer la prise en main opérationnelle — Oct 2026" },
      { l: null, name: "Feedback et bilan", resp: "Ministère concerné", task: "Recueillir le feedback ministériel — Déc 2026" },
    ],
  },
];

export function sdotC(s: string) {
  return s === "done" ? "#3B6D11" : s === "doing" ? "#E67E22" : s === "blocked" ? "#C0392B" : "#e0e0e0";
}

export function isLate(d: string | null | undefined) {
  if (!d) return false;
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const n = new Date();
  n.setHours(0, 0, 0, 0);
  return x < n;
}

export function isToday(d: string | null | undefined) {
  return d ? new Date(d).toDateString() === new Date().toDateString() : false;
}

export function fmt(d: string | null | undefined) {
  if (!d) return "—";
  const [y, m, day] = d.split("-");
  return `${day}/${m}/${y}`;
}
