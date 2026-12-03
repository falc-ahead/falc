import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  detectResidualPii,
  maskPii,
  unmaskFalcDocument,
  unmaskPii,
} from "../src/index.js";
import type { FalcDocument, PiiEntityType, PiiMaskResult } from "../src/types.js";

const NIR = "1 85 07 75 114 231 42";
const IBAN = "FR76 3000 6000 0112 3456 7890 189";
const EMAIL = "claire.dupont@example.fr";
const PHONE = "06 12 34 56 78";
const DOSSIER_ID = "75-2026-09124";
const PERSON = "Claire Dupont";
const ADDRESS = "14 rue des Lilas, 69003 Lyon";

function typesOf(result: PiiMaskResult): Set<PiiEntityType> {
  return new Set(result.matches.map((match) => match.type));
}

function tokenValues(result: PiiMaskResult): string[] {
  return Object.keys(result.vault);
}

describe("maskPii — French PII patterns", () => {
  it("masks a spaced NIR as [NIR_1]", () => {
    const text = `Numéro de sécurité sociale : ${NIR}.`;
    const result = maskPii(text);

    assert.match(result.maskedText, /\[NIR_1\]/);
    assert.ok(!result.maskedText.includes(NIR));
    assert.equal(result.vault["[NIR_1]"], NIR);
    assert.equal(result.countsByType.NIR, 1);
    assert.deepEqual(typesOf(result), new Set<PiiEntityType>(["NIR"]));
  });

  it("masks a compact NIR", () => {
    const compact = "185077511423142";
    const result = maskPii(`Sécurité sociale ${compact}.`);

    assert.ok(!result.maskedText.includes(compact));
    assert.equal(result.vault["[NIR_1]"], compact);
  });

  it("masks a Corsican NIR containing 2A", () => {
    const nir = "2 85 07 2A 114 231 42";
    const result = maskPii(`NIR ${nir}.`);

    assert.ok(!result.maskedText.includes(nir));
    assert.equal(result.vault["[NIR_1]"], nir);
  });

  it("does not match a NIR embedded in a longer digit run", () => {
    const text = "Code 1850775114231429.";

    const result = maskPii(text);

    assert.equal(result.maskedText, text);
    assert.deepEqual(result.vault, {});
    assert.deepEqual(result.matches, []);
  });

  it("masks a French IBAN as [IBAN_1] without leaving raw digits", () => {
    const text = `Virement vers ${IBAN}.`;
    const result = maskPii(text);

    assert.match(result.maskedText, /\[IBAN_1\]/);
    assert.ok(!result.maskedText.includes("FR76"));
    assert.ok(!result.maskedText.includes("3000 6000"));
    assert.equal(result.vault["[IBAN_1]"], IBAN);
    assert.equal(result.countsByType.IBAN, 1);
  });

  it("masks a lowercase French IBAN and restores its exact case", () => {
    const lowercase = "fr76 3000 6000 0112 3456 7890 189";
    const result = maskPii(`IBAN ${lowercase}.`);

    assert.ok(!result.maskedText.toLowerCase().includes("fr76"));
    assert.equal(result.vault["[IBAN_1]"], lowercase);
    assert.equal(unmaskPii(result.maskedText, result.vault), `IBAN ${lowercase}.`);
  });

  it("masks email addresses as [EMAIL_1]", () => {
    const result = maskPii(`Écrire à ${EMAIL} pour répondre.`);

    assert.match(result.maskedText, /\[EMAIL_1\]/);
    assert.ok(!result.maskedText.includes(EMAIL));
    assert.equal(result.vault["[EMAIL_1]"], EMAIL);
    assert.equal(result.countsByType.EMAIL, 1);
  });

  it("masks French phone numbers in several formats as [TEL_n]", () => {
    const text =
      "Téléphone : 06 12 34 56 78, mobile : 06.12.34.56.78, fixe : +33 1 42 68 53 00, autre : 0033 6 12 34 56 78.";
    const result = maskPii(text);

    assert.equal(result.countsByType.PHONE, 4);
    assert.deepEqual(
      tokenValues(result).filter((token) => token.startsWith("[TEL_")),
      ["[TEL_1]", "[TEL_2]", "[TEL_3]", "[TEL_4]"],
    );
    assert.deepEqual(result.vault, {
      "[TEL_1]": "06 12 34 56 78",
      "[TEL_2]": "06.12.34.56.78",
      "[TEL_3]": "+33 1 42 68 53 00",
      "[TEL_4]": "0033 6 12 34 56 78",
    });
    for (const value of Object.values(result.vault)) {
      assert.ok(!result.maskedText.includes(value));
    }
  });

  it("masks labelled dossier identifiers while keeping the label readable", () => {
    const text = "Allocataire n° 4829104";
    const result = maskPii(text);

    assert.ok(!result.maskedText.includes("4829104"));
    assert.match(result.maskedText, /\[DOSSIER_1\]/);
    assert.equal(result.vault["[DOSSIER_1]"], "4829104");
    assert.equal(result.countsByType.DOSSIER, 1);
  });

  it("masks a Dossier MDPH identifier containing hyphens", () => {
    const text = `Dossier MDPH : ${DOSSIER_ID}`;
    const result = maskPii(text);

    assert.ok(!result.maskedText.includes(DOSSIER_ID));
    assert.match(result.maskedText, /\[DOSSIER_1\]/);
    assert.equal(result.vault["[DOSSIER_1]"], DOSSIER_ID);
  });

  it("does not swallow sentence punctuation into a dossier token", () => {
    const text = `Dossier MDPH : ${DOSSIER_ID}.`;
    const result = maskPii(text);

    assert.match(result.maskedText, /Dossier MDPH : \[DOSSIER_1\]\./);
    assert.equal(result.vault["[DOSSIER_1]"], DOSSIER_ID);
    assert.equal(unmaskPii(result.maskedText, result.vault), text);
  });

  it("masks all supported dossier label variants", () => {
    const cases: Array<[string, string]> = [
      ["Contrat n° 12345678", "12345678"],
      ["Référence : ABC-12345", "ABC-12345"],
      ["n° fiscal 9876543210987", "9876543210987"],
      ["Numéro client 987654", "987654"],
      ["Identifiant # ab-1234", "ab-1234"],
      ["Adhérent n° 445566", "445566"],
    ];

    for (const [text, identifier] of cases) {
      const result = maskPii(text);

      assert.ok(!result.maskedText.includes(identifier), text);
      assert.equal(result.vault["[DOSSIER_1]"], identifier, text);
      assert.equal(result.countsByType.DOSSIER, 1, text);
    }
  });

  it("never masks a euro amount labelled as a dossier", () => {
    for (const text of [
      "Dossier : 1 250 €",
      "Dossier : 486,50 €",
      "Dossier : 1250 euros",
      "Dossier CAF : 1 250 €",
    ]) {
      const result = maskPii(text);

      assert.equal(result.maskedText, text, text);
      assert.deepEqual(result.vault, {}, text);
      assert.deepEqual(result.matches, [], text);
    }
  });

  it("never masks euro amounts spaced with French NBSP or narrow NBSP", () => {
    for (const text of [
      "Dossier : 1\u00a0250 €",
      "Dossier : 1\u202f250\u202f€",
      "Dossier : 1 250\u202f€",
    ]) {
      const result = maskPii(text);

      assert.equal(result.maskedText, text, text);
      assert.deepEqual(result.vault, {}, text);
      assert.deepEqual(result.matches, [], text);
    }
  });

  it("never masks a date labelled as a dossier", () => {
    for (const text of [
      "Dossier MDPH : 15/05/2026",
      "Dossier : 15-05-2026",
      "Dossier : 15.05.2026",
      "Dossier : 2026-05-15",
    ]) {
      const result = maskPii(text);

      assert.equal(result.maskedText, text, text);
      assert.deepEqual(result.vault, {}, text);
      assert.deepEqual(result.matches, [], text);
    }
  });

  it("keeps masking dossier identifiers that are not dates or amounts", () => {
    const cases: Array<[string, string]> = [
      ["Allocataire n° 4829104", "4829104"],
      ["Dossier MDPH : 75-2026-09124", "75-2026-09124"],
    ];

    for (const [text, identifier] of cases) {
      const result = maskPii(text);

      assert.ok(!result.maskedText.includes(identifier), text);
      assert.equal(result.vault["[DOSSIER_1]"], identifier, text);
      assert.equal(result.countsByType.DOSSIER, 1, text);
    }
  });

  it("masks a grouped dossier identifier containing spaces", () => {
    const text = "Allocataire n° 01 234 567";
    const result = maskPii(text);

    assert.ok(!result.maskedText.includes("01 234 567"));
    assert.equal(result.vault["[DOSSIER_1]"], "01 234 567");
    assert.deepEqual(typesOf(result), new Set<PiiEntityType>(["DOSSIER"]));
  });

  it("does not treat an unlabelled number sequence as a dossier", () => {
    const text = "Votre dossier est en cours de traitement depuis 01 234 567 jours.";

    const result = maskPii(text);

    assert.equal(result.maskedText, text);
    assert.deepEqual(result.vault, {});
  });

  it("masks people introduced by a civility as [NOM_n]", () => {
    const text =
      "Mme Claire Dupont, Monsieur Jean-Luc Martin, Dr Élodie Lefèvre et M. Paul Durand sont convoqués.";
    const result = maskPii(text);

    assert.equal(result.countsByType.PERSON, 4);
    assert.deepEqual(
      tokenValues(result).filter((token) => token.startsWith("[NOM_")),
      ["[NOM_1]", "[NOM_2]", "[NOM_3]", "[NOM_4]"],
    );
    assert.deepEqual(result.vault, {
      "[NOM_1]": "Claire Dupont",
      "[NOM_2]": "Jean-Luc Martin",
      "[NOM_3]": "Élodie Lefèvre",
      "[NOM_4]": "Paul Durand",
    });
    for (const value of Object.values(result.vault)) {
      assert.ok(!result.maskedText.includes(value));
    }
  });

  it("masks a civility followed by a single surname", () => {
    const result = maskPii("Madame Martin vous informe.");

    assert.equal(result.vault["[NOM_1]"], "Martin");
    assert.match(result.maskedText, /Madame \[NOM_1\] vous informe\./);
  });

  it("never swallows a capitalized word on the next line into a person", () => {
    const text = "Mme Claire Dupont\nMerci de votre compréhension.";
    const result = maskPii(text);

    assert.match(result.maskedText, /Mme \[NOM_1\]\nMerci de votre compréhension\./);
    assert.equal(result.vault["[NOM_1]"], PERSON);
  });

  it("stops a person at punctuation", () => {
    const result = maskPii("Mme Claire Dupont, directrice du service.");

    assert.match(result.maskedText, /Mme \[NOM_1\], directrice du service\./);
    assert.equal(result.vault["[NOM_1]"], PERSON);
  });

  it("does not mask a civility with no capitalized name", () => {
    const text = "M. le Maire et Madame la Directrice sont absents.";

    const result = maskPii(text);

    assert.equal(result.maskedText, text);
    assert.deepEqual(result.vault, {});
  });

  it("masks a compound surname with a lowercase particle", () => {
    const text = "Mme Marie de la Tour est convoquée.";
    const result = maskPii(text);

    assert.match(result.maskedText, /^Mme \[NOM_1\] est convoquée\.$/);
    assert.equal(result.vault["[NOM_1]"], "Marie de la Tour");
    assert.equal(unmaskPii(result.maskedText, result.vault), text);
  });

  it("does not swallow sentence punctuation into an address token", () => {
    const text = `Adresse : ${ADDRESS}.`;
    const result = maskPii(text);

    assert.match(result.maskedText, /Adresse : \[ADRESSE_1\]\./);
    assert.equal(result.vault["[ADRESSE_1]"], ADDRESS);
    assert.equal(unmaskPii(result.maskedText, result.vault), text);
  });

  it("masks an ALL-CAPS French address as [ADRESSE_1]", () => {
    const text = "Adresse : 14 RUE DES LILAS, 69003 LYON.";
    const result = maskPii(text);

    assert.match(result.maskedText, /Adresse : \[ADRESSE_1\]\./);
    assert.equal(result.vault["[ADRESSE_1]"], "14 RUE DES LILAS, 69003 LYON");
    assert.equal(result.countsByType.ADDRESS, 1);
    assert.equal(unmaskPii(result.maskedText, result.vault), text);
  });

  it("masks an ALL-CAPS address with an uppercase BIS prefix", () => {
    const text = "Adresse : 14 BIS RUE DES LILAS, 69003 LYON.";
    const result = maskPii(text);

    assert.match(result.maskedText, /Adresse : \[ADRESSE_1\]\./);
    assert.equal(result.vault["[ADRESSE_1]"], "14 BIS RUE DES LILAS, 69003 LYON");
    assert.equal(result.countsByType.ADDRESS, 1);
    assert.equal(unmaskPii(result.maskedText, result.vault), text);
  });

  it("masks a surname that starts with a lowercase particle", () => {
    const text = "Mme de la Tour est convoquée.";
    const result = maskPii(text);

    assert.match(result.maskedText, /^Mme \[NOM_1\] est convoquée\.$/);
    assert.equal(result.vault["[NOM_1]"], "de la Tour");
    assert.equal(result.countsByType.PERSON, 1);
    assert.equal(unmaskPii(result.maskedText, result.vault), text);
  });

  it("masks a person with a four-word name as [NOM_1]", () => {
    const text = "Mme Marie Claire Dupont Martin est convoquée.";
    const result = maskPii(text);

    assert.match(result.maskedText, /^Mme \[NOM_1\] est convoquée\.$/);
    assert.equal(result.vault["[NOM_1]"], "Marie Claire Dupont Martin");
    assert.equal(result.countsByType.PERSON, 1);
    assert.equal(unmaskPii(result.maskedText, result.vault), text);
  });

  it("masks a person with a five-word name as [NOM_1]", () => {
    const text = "Mme Anne Marie Claire Dupont Martin est convoquée.";
    const result = maskPii(text);

    assert.match(result.maskedText, /^Mme \[NOM_1\] est convoquée\.$/);
    assert.equal(result.vault["[NOM_1]"], "Anne Marie Claire Dupont Martin");
    assert.equal(result.countsByType.PERSON, 1);
    assert.equal(unmaskPii(result.maskedText, result.vault), text);
  });

  it("masks French street addresses as [ADRESSE_n]", () => {
    const addresses = [
      ADDRESS,
      "2 bis avenue de la République, 75011 Paris",
      "7 place du Capitole 31000 Toulouse",
      "25 chemin des Vignes\n94230 Cachan",
      "25 chemin des Vignes\r\n94230 Cachan",
      "8 résidence des Tilleuls, 76600 Le Havre",
    ];

    const result = maskPii(addresses.join(" / "));

    assert.equal(result.countsByType.ADDRESS, addresses.length);
    for (const address of addresses) {
      assert.ok(!result.maskedText.includes(address), address);
    }
    assert.deepEqual(Object.values(result.vault), addresses);
  });
});

describe("maskPii — non-PII guard", () => {
  it("never masks dates or euro amounts", () => {
    const text =
      "Le 15/05/2026, la date limite est aussi écrite 2026-05-15 ou 15 mai 2026. " +
      "Montant : 486,50 € puis 1 250 € ou 1250 euros. Code interne 01 234 567.";

    const result = maskPii(text);

    assert.equal(result.maskedText, text);
    assert.deepEqual(result.vault, {});
    assert.deepEqual(result.matches, []);
    assert.deepEqual(result.countsByType, {});
  });

  it("never masks phone-like fragments of dates or amounts", () => {
    const text =
      "Dates : 01/02/2026, 02.03.2026, 03-04-2026. Sommes : 486,50 €, 1 250,00 €, 0,99 €.";

    const result = maskPii(text);

    assert.equal(result.maskedText, text);
    assert.deepEqual(result.vault, {});
  });

  it("never masks a phone-shaped number adjacent to a digit or slash", () => {
    for (const text of [
      "/06 12 34 56 78/",
      "106 12 34 56 78",
      "06 12 34 56 789",
    ]) {
      const result = maskPii(text);

      assert.equal(result.maskedText, text);
      assert.deepEqual(result.vault, {});
    }
  });

  it("does not mask a 10-digit run that is not phone-shaped", () => {
    const text = "Code technique 1234567890 et montant 1 234 567 890.";

    const result = maskPii(text);

    assert.equal(result.maskedText, text);
    assert.deepEqual(result.vault, {});
  });
});

describe("maskPii — overlap resolution and token reuse", () => {
  it("prefers DOSSIER over PHONE when both match the same dossier identifier", () => {
    const text = "Allocataire n° 06 12 34 56 78";
    const result = maskPii(text);

    assert.deepEqual(typesOf(result), new Set<PiiEntityType>(["DOSSIER"]));
    assert.equal(result.vault["[DOSSIER_1]"], "06 12 34 56 78");
    assert.ok(!result.maskedText.includes("[TEL_1]"));
    assert.equal(result.matches.length, 1);
  });

  it("reuses the exact same token for repeated identical values", () => {
    const text =
      "Mme Claire Dupont arrive. Mme Claire Dupont repart. Écrire à claire.dupont@example.fr puis à claire.dupont@example.fr.";
    const result = maskPii(text);

    assert.equal(result.countsByType.PERSON, 1);
    assert.equal(result.countsByType.EMAIL, 1);
    assert.equal(result.matches.filter((m) => m.type === "PERSON").length, 2);
    assert.equal(result.matches.filter((m) => m.type === "EMAIL").length, 2);
    assert.equal(result.maskedText.match(/\[NOM_1\]/g)?.length, 2);
    assert.equal(result.maskedText.match(/\[EMAIL_1\]/g)?.length, 2);
    assert.deepEqual(Object.keys(result.vault), ["[NOM_1]", "[EMAIL_1]"]);
  });

  it("assigns independent per-prefix counters to distinct values", () => {
    const text =
      "Mme Claire Dupont et Monsieur Jean-Luc Martin. Emails : claire.dupont@example.fr et jean-luc.martin@example.fr.";
    const result = maskPii(text);

    assert.equal(result.countsByType.PERSON, 2);
    assert.equal(result.countsByType.EMAIL, 2);
    assert.deepEqual(Object.keys(result.vault), [
      "[NOM_1]",
      "[NOM_2]",
      "[EMAIL_1]",
      "[EMAIL_2]",
    ]);
    assert.equal(result.vault["[NOM_1]"], "Claire Dupont");
    assert.equal(result.vault["[NOM_2]"], "Jean-Luc Martin");
  });

  it("produces matches whose spans point at the original values", () => {
    const text = `Mme ${PERSON} habite au ${ADDRESS}. Son NIR est ${NIR}.`;
    const result = maskPii(text);

    assert.deepEqual(
      result.matches.map((match) => match.start),
      [...result.matches.map((match) => match.start)].sort((a, b) => a - b),
    );
    for (const match of result.matches) {
      assert.equal(text.slice(match.start, match.end), match.original);
      assert.equal(result.vault[match.token], match.original);
    }
  });
});

describe("maskPii — result shape", () => {
  it("returns an empty result for empty text", () => {
    assert.deepEqual(maskPii(""), {
      maskedText: "",
      vault: {},
      matches: [],
      countsByType: {},
    });
  });

  it("returns the original text untouched when there is no PII", () => {
    const text = "Votre demande a bien été enregistrée. Merci de votre patience.";
    const result = maskPii(text);

    assert.equal(result.maskedText, text);
    assert.deepEqual(result.vault, {});
    assert.deepEqual(result.matches, []);
    assert.deepEqual(result.countsByType, {});
  });
});

describe("unmaskPii", () => {
  it("round-trips a rich text containing every supported PII type", () => {
    const text =
      `Le 15/05/2026, Mme ${PERSON} (${EMAIL}, ${PHONE}) habite au ${ADDRESS}. ` +
      `NIR : ${NIR}. IBAN : ${IBAN}. Dossier MDPH : ${DOSSIER_ID}. Montant : 486,50 €.`;

    const result = maskPii(text);

    assert.notEqual(result.maskedText, text);
    assert.ok(!result.maskedText.includes(PERSON));
    assert.ok(!result.maskedText.includes(EMAIL));
    assert.ok(!result.maskedText.includes(PHONE));
    assert.ok(!result.maskedText.includes(ADDRESS));
    assert.ok(!result.maskedText.includes(NIR));
    assert.ok(!result.maskedText.includes(IBAN));
    assert.ok(!result.maskedText.includes(DOSSIER_ID));
    assert.equal(unmaskPii(result.maskedText, result.vault), text);
  });

  it("unmasks [NOM_1] without corrupting [NOM_10] in a single pass", () => {
    const vault = {
      "[NOM_1]": "Alice Durand",
      "[NOM_10]": "Bob Martin",
    };

    assert.equal(
      unmaskPii("[NOM_1] puis [NOM_10]", vault),
      "Alice Durand puis Bob Martin",
    );
  });

  it("handles ten generated name tokens and restores the exact text", () => {
    const people = [
      "Alice Durand",
      "Bernard Leroy",
      "Chloé Moreau",
      "David Simon",
      "Émilie Laurent",
      "François Michel",
      "Gaëlle Garcia",
      "Henri Roux",
      "Inès Fournier",
      "Julien Girard",
    ];
    const text = people.map((person) => `Mme ${person}`).join(", ");
    const result = maskPii(text);

    assert.match(result.maskedText, /\[NOM_10\]/);
    for (const person of people) {
      assert.ok(!result.maskedText.includes(person));
    }
    assert.equal(unmaskPii(result.maskedText, result.vault), text);
  });

  it("leaves unknown or missing tokens untouched", () => {
    assert.equal(
      unmaskPii("[NOM_3] et [EMAIL_9]", { "[NOM_1]": "Alice" }),
      "[NOM_3] et [EMAIL_9]",
    );
  });

  it("replaces every occurrence of a known token", () => {
    assert.equal(
      unmaskPii("[TEL_1] / [TEL_1]", { "[TEL_1]": "06 12 34 56 78" }),
      "06 12 34 56 78 / 06 12 34 56 78",
    );
  });
});

describe("unmaskFalcDocument", () => {
  const vault: Record<string, string> = {
    "[NOM_1]": "Claire Dupont",
    "[ADRESSE_1]": "14 rue des Lilas, 69003 Lyon",
    "[EMAIL_1]": "claire.dupont@example.fr",
    "[TEL_1]": "06 12 34 56 78",
    "[IBAN_1]": IBAN,
    "[NIR_1]": NIR,
    "[DOSSIER_1]": DOSSIER_ID,
  };

  function buildDocument(): FalcDocument {
    return {
      title: "Courrier pour [NOM_1]",
      sender: "CAF de [ADRESSE_1]",
      urgency: "haute",
      summary: ["[NOM_1] doit répondre.", "Contact : [EMAIL_1]"],
      sections: [
        {
          icon: "📬",
          heading: "Situation de [NOM_1]",
          lines: ["IBAN : [IBAN_1]", "Téléphone : [TEL_1]"],
        },
      ],
      actions: [
        {
          id: "action-1",
          label: "Rappeler [NOM_1]",
          deadline: "[NIR_1]",
          contact: "[TEL_1]",
          requiredDocs: ["Pièce pour [NOM_1]", "[DOSSIER_1]"],
        },
        {
          id: "action-2",
          label: "Envoyer un email",
          deadline: null,
          contact: null,
          requiredDocs: [],
        },
      ],
      glossary: [
        {
          term: "[NOM_1]",
          simpleExplanation: "Personne concernée : [NOM_1].",
        },
      ],
      disclaimer: "Document pour [NOM_1].",
    };
  }

  it("restores tokens in every FalcDocument field", () => {
    const document = buildDocument();
    const restored = unmaskFalcDocument(document, vault);

    assert.equal(restored.title, "Courrier pour Claire Dupont");
    assert.equal(restored.sender, "CAF de 14 rue des Lilas, 69003 Lyon");
    assert.deepEqual(restored.summary, [
      "Claire Dupont doit répondre.",
      "Contact : claire.dupont@example.fr",
    ]);
    assert.equal(restored.sections[0]?.heading, "Situation de Claire Dupont");
    assert.deepEqual(restored.sections[0]?.lines, [
      `IBAN : ${IBAN}`,
      "Téléphone : 06 12 34 56 78",
    ]);
    assert.equal(restored.actions[0]?.label, "Rappeler Claire Dupont");
    assert.equal(restored.actions[0]?.deadline, NIR);
    assert.equal(restored.actions[0]?.contact, "06 12 34 56 78");
    assert.deepEqual(restored.actions[0]?.requiredDocs, [
      "Pièce pour Claire Dupont",
      DOSSIER_ID,
    ]);
    assert.equal(restored.actions[1]?.deadline, null);
    assert.equal(restored.actions[1]?.contact, null);
    assert.equal(restored.glossary[0]?.term, "Claire Dupont");
    assert.equal(
      restored.glossary[0]?.simpleExplanation,
      "Personne concernée : Claire Dupont.",
    );
    assert.equal(restored.disclaimer, "Document pour Claire Dupont.");
    assert.equal(restored.urgency, "haute");
    assert.equal(restored.sections[0]?.icon, "📬");
    assert.equal(restored.actions[0]?.id, "action-1");
  });

  it("does not mutate the input document", () => {
    const document = buildDocument();
    const snapshot = structuredClone(document);
    const restored = unmaskFalcDocument(document, vault);

    assert.deepEqual(document, snapshot);
    assert.notEqual(restored, document);
    assert.notEqual(restored.sections, document.sections);
    assert.notEqual(restored.sections[0], document.sections[0]);
    assert.notEqual(restored.actions, document.actions);
    assert.notEqual(restored.glossary, document.glossary);
  });
});

describe("detectResidualPii", () => {
  it("returns [] for properly masked text", () => {
    const text = `Mme ${PERSON}, ${EMAIL}, ${PHONE}, ${ADDRESS}, NIR ${NIR}, IBAN ${IBAN}.`;
    const result = maskPii(text);

    assert.deepEqual(detectResidualPii(result.maskedText, result.vault), []);
  });

  it("returns [] for unrelated text", () => {
    const result = maskPii(`Mme ${PERSON} et ${EMAIL}.`);

    assert.deepEqual(
      detectResidualPii("Rien de sensible dans cette phrase.", result.vault),
      [],
    );
  });

  it("detects an exact leaked value and returns it once even if repeated", () => {
    const result = maskPii(`Mme ${PERSON} et ${EMAIL}.`);

    const leaks = detectResidualPii(
      `Claire Dupont apparaît ici. Claire Dupont apparaît encore.`,
      result.vault,
    );

    assert.deepEqual(leaks, [PERSON]);
  });

  it("detects several leaked values in vault order", () => {
    const result = maskPii(`Mme ${PERSON} et écrit à ${EMAIL}.`);

    const leaks = detectResidualPii(
      `${PERSON} puis ${EMAIL} puis ${PERSON}.`,
      result.vault,
    );

    assert.deepEqual(leaks, [PERSON, EMAIL]);
  });

  it("detects a whitespace-normalized IBAN, NIR or phone leak", () => {
    const result = maskPii(
      `IBAN ${IBAN}. NIR ${NIR}. Téléphone ${PHONE}.`,
    );

    const leaks = detectResidualPii(
      "FR7630006000011234567890189 / 185077511423142 / 0612345678",
      result.vault,
    );

    assert.deepEqual(leaks.sort(), [IBAN, NIR, PHONE].sort());
  });

  it("detects a leak embedded in surrounding text", () => {
    const result = maskPii(`Téléphone : ${PHONE}.`);

    assert.deepEqual(
      detectResidualPii("Rappeler au 06 12 34 56 78 avant midi.", result.vault),
      [PHONE],
    );
  });

  it("returns [] for an empty vault", () => {
    assert.deepEqual(detectResidualPii("Claire Dupont", {}), []);
  });
});
