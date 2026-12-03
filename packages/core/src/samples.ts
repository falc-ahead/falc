import type { SampleLetter } from "./types.js";
import { DEFAULT_FALC_DISCLAIMER } from "./validate.js";

/**
 * Four realistic French administrative letters used by the offline demo mode.
 *
 * The source letters contain realistic French PII (names, NIR, IBAN, emails,
 * phones, addresses) so the local PII airlock is genuinely exercised. The demo
 * documents are already FALC and are audited by the deterministic auditor at
 * runtime before being returned. Nothing here is persisted.
 */

const CAF_SOURCE = `Caisse d'allocations familiales du Rhône
Service recouvrement
14 rue des Lilas, 69003 Lyon

Madame Claire Dupont
Numéro allocataire : 75-2026-09124
NIR : 2 85 07 69 114 231 42
Courriel : claire.dupont@example.fr
Téléphone : 06 12 34 56 78

Lyon, le 12 mars 2026

Objet : notification de trop-perçu — aide au logement

Madame,

À la suite du contrôle de votre dossier, nous constatons un trop-perçu de 1 250,00 € au titre de l'aide personnalisée au logement (APL) pour la période du 1er janvier 2026 au 31 mars 2026. Nonobstant vos observations, ce montant reste dû.

Vous devez rembourser cette somme avant le 30 avril 2026. À défaut, une retenue de 50,00 € sera effectuée chaque mois sur votre allocation. En l'absence de régularisation dans le délai susvisé, le dossier sera transmis au service recouvrement.

Pour toute question, contactez le 04 72 00 12 34 ou écrivez à caf-trop-percu@example.fr.

Veuillez agréer, Madame, l'expression de nos salutations distinguées.`;

const MDPH_SOURCE = `Maison départementale des personnes handicapées du Rhône
Service instruction des dossiers
32 avenue de Saxe, 69006 Lyon

Monsieur Karim Benali
Dossier MDPH : 69-2025-44871
NIR : 1 92 11 69 448 712 09
Courriel : karim.benali@example.fr
Téléphone : 07 45 12 89 36

Lyon, le 5 février 2026

Objet : dossier MDPH incomplet — demande de pièces complémentaires

Monsieur,

Nous avons reçu votre demande de prestation de compensation du handicap (PCH) le 20 janvier 2026. Votre dossier est incomplet : il manque un justificatif de domicile de moins de 3 mois, la copie de votre carte d'invalidité et le formulaire CERFA n° 15692*01 signé.

Sans ces pièces, l'instruction de votre dossier ne pourra pas aboutir. Vous disposez d'un délai de 2 mois, soit jusqu'au 5 avril 2026, pour nous les transmettre. Passé ce délai, votre demande sera classée sans suite, conformément à l'article R. 146-XX du code de l'action sociale et des familles.

Vous pouvez déposer les pièces sur place ou nous les envoyer par courrier à l'adresse ci-dessus. Pour toute question, appelez le 04 72 00 12 34 ou écrivez à mdph-pieces@example.fr.`;

const MUTUELLE_SOURCE = `Mutuelle Santé Plus
Service relations adhérents
27 boulevard Voltaire, 75011 Paris

Madame Sophie Martin
Numéro d'adhérent : 92-2026-77415
NIR : 2 78 05 75 112 448 63
IBAN : FR76 3000 6000 0112 3456 7890 189
Courriel : sophie.martin@example.fr
Téléphone : 01 44 55 66 77

Paris, le 18 juin 2026

Objet : refus de prise en charge — soins dentaires

Madame,

Nous avons examiné votre demande de remboursement de 486,50 € pour des soins dentaires réalisés le 3 juin 2026. Après avis du médecin-conseil, nous refusons la prise en charge de la couronne posée sur la dent 36, au motif que le devis transmis ne respecte pas le tarif conventionnel.

Cette décision prend effet à compter du 18 juin 2026. Vous pouvez contester cette décision devant la commission de recours amiable dans un délai de 2 mois, soit avant le 18 août 2026, par courrier recommandé avec accusé de réception (LRAR).

Le montant total de votre demande reste à votre charge, soit 486,50 €. Votre contrat prévoit toutefois une prise en charge partielle de 120,00 € pour les soins conservateurs, qui sera versée sur votre compte IBAN sous 15 jours.

Pour toute question, contactez notre service au 01 44 55 66 77 ou par courriel à service.adherents@mutuelle-sante-plus.example.`;

const HOPITAL_SOURCE = `Centre hospitalier Lyon-Sud
Service de chirurgie orthopédique
165 chemin du Grand Revoyet, 69310 Pierre-Bénite

Monsieur Thomas Leroy
Dossier : 2026-88741
NIR : 1 88 03 69 201 554 78
Courriel : thomas.leroy@example.fr
Téléphone : 06 78 90 12 34

Pierre-Bénite, le 22 septembre 2026

Objet : convocation à une consultation de suivi

Monsieur,

À la suite de votre opération du genou réalisée le 8 septembre 2026, nous vous convoquons à une consultation de suivi le 6 octobre 2026 à 14 h 30, au service de chirurgie orthopédique, bâtiment B, 2e étage.

Lors de cette consultation, le chirurgien vérifiera la cicatrisation et retirera les fils. Il est impératif d'apporter votre ordonnance d'antalgiques, votre carnet de santé et les radiographies réalisées le 9 septembre 2026.

Si vous ne pouvez pas venir, prévenez le secrétariat au moins 48 heures à l'avance au 04 78 86 12 34. En cas d'absence non justifiée, un nouveau rendez-vous pourrait être facturé 35,00 €.

Nous vous rappelons que le port de l'attelle reste obligatoire jusqu'au 6 octobre 2026.`;

export const SAMPLE_LETTERS: SampleLetter[] = [
  {
    id: "caf-trop-percu",
    label: "Trop-perçu CAF",
    sender: "Caisse d'allocations familiales du Rhône",
    category: "logement",
    description:
      "La CAF demande le remboursement d'un trop-perçu d'aide au logement.",
    sourceText: CAF_SOURCE,
    demoDocument: {
      title: "Rembourser un trop-perçu de 1 250,00 €",
      sender: "CAF du Rhône",
      urgency: "haute",
      summary: [
        "Bonjour Madame Claire Dupont.",
        "La CAF vous demande de rembourser 1 250,00 €.",
        "Vous avez reçu trop d'aide au logement (APL).",
        "Vous devez payer avant le 30 avril 2026.",
      ],
      sections: [
        {
          icon: "📅",
          heading: "Ce qui s'est passé",
          lines: [
            "La CAF a vérifié votre dossier le 12 mars 2026.",
            "Elle a versé trop d'aide du 1er janvier 2026 au 31 mars 2026.",
            "La somme à rembourser est de 1 250,00 €.",
          ],
        },
        {
          icon: "📋",
          heading: "Ce que vous devez faire",
          lines: [
            "Remboursez 1 250,00 € avant le 30 avril 2026.",
            "Sinon, la CAF prendra 50,00 € par mois sur votre aide.",
            "Vous pouvez demander un délai de paiement.",
            "Téléphonez au 04 72 00 12 34 pour en parler.",
            "Écrivez à caf-trop-percu@example.fr pour poser une question.",
          ],
        },
      ],
      actions: [
        {
          id: "action-1",
          label: "Rembourser le trop-perçu",
          deadline: "30/04/2026",
          contact: "04 72 00 12 34",
          requiredDocs: [
            "Votre avis d'imposition",
            "Un justificatif de paiement",
          ],
        },
        {
          id: "action-2",
          label: "Demander un délai de paiement",
          deadline: null,
          contact: "caf-trop-percu@example.fr",
          requiredDocs: ["Une lettre expliquant votre situation"],
        },
      ],
      glossary: [
        {
          term: "CAF",
          simpleExplanation: "Caisse d'allocations familiales.",
        },
        {
          term: "APL",
          simpleExplanation: "Aide personnalisée au logement.",
        },
        {
          term: "Trop-perçu",
          simpleExplanation: "Somme d'argent versée en trop.",
        },
      ],
      disclaimer: DEFAULT_FALC_DISCLAIMER,
    },
  },
  {
    id: "mdph-pieces",
    label: "Pièces manquantes MDPH",
    sender: "Maison départementale des personnes handicapées du Rhône",
    category: "handicap",
    description:
      "La MDPH réclame trois documents pour compléter une demande de PCH.",
    sourceText: MDPH_SOURCE,
    demoDocument: {
      title: "Votre dossier MDPH est incomplet",
      sender: "MDPH du Rhône",
      urgency: "haute",
      summary: [
        "La MDPH a reçu votre demande de PCH le 20 janvier 2026.",
        "Il manque trois documents pour étudier votre dossier.",
        "Vous avez jusqu'au 5 avril 2026 pour les envoyer.",
      ],
      sections: [
        {
          icon: "📎",
          heading: "Les documents à envoyer",
          lines: [
            "Un justificatif de domicile de moins de 3 mois.",
            "La copie de votre carte d'invalidité.",
            "Le formulaire CERFA n° 15692*01, signé.",
          ],
        },
        {
          icon: "📅",
          heading: "Ce qui se passe si vous ne répondez pas",
          lines: [
            "Sans ces documents, la MDPH ne peut pas étudier votre demande.",
            "Après le 5 avril 2026, votre dossier sera fermé.",
            "Vous pouvez appeler la MDPH pour poser vos questions.",
          ],
        },
        {
          icon: "✉️",
          heading: "Le courrier de la MDPH",
          lines: ["La MDPH vous a écrit le 5 février 2026."],
        },
      ],
      actions: [
        {
          id: "action-1",
          label: "Envoyer les trois documents",
          deadline: "05/04/2026",
          contact: "04 72 00 12 34",
          requiredDocs: [
            "Un justificatif de domicile",
            "Votre carte d'invalidité",
            "Le formulaire CERFA signé",
          ],
        },
        {
          id: "action-2",
          label: "Téléphoner à la MDPH",
          deadline: null,
          contact: "mdph-pieces@example.fr",
          requiredDocs: [],
        },
      ],
      glossary: [
        {
          term: "MDPH",
          simpleExplanation: "Maison départementale des personnes handicapées.",
        },
        {
          term: "PCH",
          simpleExplanation: "Prestation de compensation du handicap.",
        },
        {
          term: "CERFA",
          simpleExplanation: "Formulaire officiel de l'administration.",
        },
      ],
      disclaimer: DEFAULT_FALC_DISCLAIMER,
    },
  },
  {
    id: "mutuelle-dentaire",
    label: "Refus de remboursement dentaire",
    sender: "Mutuelle Santé Plus",
    category: "santé",
    description:
      "La mutuelle refuse de rembourser une couronne dentaire et explique comment contester.",
    sourceText: MUTUELLE_SOURCE,
    demoDocument: {
      title: "Votre demande de remboursement est refusée",
      sender: "Mutuelle Santé Plus",
      urgency: "haute",
      summary: [
        "La mutuelle refuse de rembourser votre couronne dentaire.",
        "Vous aviez demandé 486,50 €.",
        "Vous avez jusqu'au 18 août 2026 pour contester.",
      ],
      sections: [
        {
          icon: "📅",
          heading: "Ce qui s'est passé",
          lines: [
            "Vous avez eu des soins dentaires le 3 juin 2026.",
            "Le médecin-conseil a refusé la couronne de la dent 36.",
            "La mutuelle a écrit cette décision le 18 juin 2026.",
          ],
        },
        {
          icon: "💶",
          heading: "Ce que la mutuelle paie",
          lines: [
            "La mutuelle paie 120,00 € pour les soins conservateurs.",
            "Cette somme sera versée sous 15 jours.",
            "Le reste, soit 486,50 €, est à votre charge.",
          ],
        },
        {
          icon: "✉️",
          heading: "Comment contester",
          lines: [
            "Écrivez à la commission de recours amiable avant le 18 août 2026.",
            "Envoyez votre lettre en recommandé avec accusé de réception.",
            "Téléphonez au 01 44 55 66 77 pour être aidé.",
          ],
        },
      ],
      actions: [
        {
          id: "action-1",
          label: "Contester la décision",
          deadline: "18/08/2026",
          contact: "01 44 55 66 77",
          requiredDocs: [
            "Votre courrier de contestation",
            "La copie de la décision",
          ],
        },
        {
          id: "action-2",
          label: "Demander une explication",
          deadline: null,
          contact: "service.adherents@mutuelle-sante-plus.example",
          requiredDocs: [],
        },
      ],
      glossary: [
        {
          term: "Médecin-conseil",
          simpleExplanation: "Médecin qui donne un avis à la mutuelle.",
        },
        {
          term: "Soins conservateurs",
          simpleExplanation: "Soins qui gardent la dent.",
        },
        {
          term: "Commission de recours amiable",
          simpleExplanation: "Groupe qui relit les décisions contestées.",
        },
      ],
      disclaimer: DEFAULT_FALC_DISCLAIMER,
    },
  },
  {
    id: "hopital-suivi",
    label: "Convocation à une consultation",
    sender: "Centre hospitalier Lyon-Sud",
    category: "santé",
    description:
      "L'hôpital convoque un patient à une consultation de suivi après une opération du genou.",
    sourceText: HOPITAL_SOURCE,
    demoDocument: {
      title: "Votre consultation de suivi",
      sender: "Hôpital Lyon-Sud",
      urgency: "moyenne",
      summary: [
        "Vous avez été opéré du genou le 8 septembre 2026.",
        "Votre consultation de suivi est le 6 octobre 2026.",
        "Apportez vos radiographies et votre carnet de santé.",
      ],
      sections: [
        {
          icon: "📅",
          heading: "Le rendez-vous",
          lines: [
            "La consultation a lieu le 6 octobre 2026 à 14 h 30.",
            "Le rendez-vous est au bâtiment B, au 2e étage.",
            "Le service est la chirurgie orthopédique.",
            "L'hôpital vous a écrit le 22 septembre 2026.",
          ],
        },
        {
          icon: "🩺",
          heading: "Ce que le médecin va faire",
          lines: [
            "Il va vérifier la cicatrisation de votre genou.",
            "Il va retirer les fils.",
            "Il va regarder vos radiographies du 9 septembre 2026.",
          ],
        },
        {
          icon: "📎",
          heading: "Ce que vous devez apporter",
          lines: [
            "Votre ordonnance d'antalgiques.",
            "Votre carnet de santé.",
            "Les radiographies faites le 9 septembre 2026.",
          ],
        },
        {
          icon: "☎️",
          heading: "Si vous ne pouvez pas venir",
          lines: [
            "Prévenez le secrétariat au moins 48 heures avant.",
            "Téléphonez au 04 78 86 12 34.",
            "Si vous ne prévenez pas, l'hôpital peut facturer 35,00 €.",
            "Gardez votre attelle jusqu'au 6 octobre 2026.",
          ],
        },
      ],
      actions: [
        {
          id: "action-1",
          label: "Venir à la consultation",
          deadline: "06/10/2026",
          contact: "04 78 86 12 34",
          requiredDocs: [
            "Votre ordonnance",
            "Votre carnet de santé",
            "Vos radiographies",
          ],
        },
        {
          id: "action-2",
          label: "Prévenir en cas d'absence",
          deadline: null,
          contact: "04 78 86 12 34",
          requiredDocs: [],
        },
      ],
      glossary: [
        {
          term: "Chirurgie orthopédique",
          simpleExplanation: "Service qui soigne les os et les articulations.",
        },
        {
          term: "Cicatrisation",
          simpleExplanation: "Guérison de la peau après une opération.",
        },
        {
          term: "Attelle",
          simpleExplanation: "Objet qui maintient le genou.",
        },
      ],
      disclaimer: DEFAULT_FALC_DISCLAIMER,
    },
  },
];

/** Returns the demo sample with the given id, if it exists. */
export function getSampleById(id: string): SampleLetter | undefined {
  return SAMPLE_LETTERS.find((sample) => sample.id === id);
}
