import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { auditFalcDocument, extractCriticalFacts } from "../src/index.js";
import type { AuditReport, AuditRuleId, FalcDocument } from "../src/types.js";

function makeDoc(overrides: Partial<FalcDocument> = {}): FalcDocument {
  return {
    title: "Aide au paiement de la cantine",
    sender: "Caisse d'allocations familiales",
    urgency: "moyenne",
    summary: [
      "Le trop-perçu est de 1250 euros.",
      "Le paiement est attendu avant le 15/05/2026.",
    ],
    sections: [
      {
        icon: "📄",
        heading: "Ce que vous devez faire",
        lines: ["Envoyez votre justificatif avant le 15/05/2026."],
      },
    ],
    actions: [
      {
        id: "action-1",
        label: "Envoyer le justificatif",
        deadline: "15/05/2026",
        contact: null,
        requiredDocs: ["Un justificatif de domicile"],
      },
    ],
    glossary: [],
    disclaimer: "Traduction d'aide à la compréhension.",
    ...overrides,
  };
}

function violationsFor(report: AuditReport, rule: AuditRuleId) {
  return report.violations.filter((violation) => violation.rule === rule);
}

describe("extractCriticalFacts — date normalization", () => {
  it("normalizes French month names and numeric dates to YYYY-MM-DD", () => {
    const facts = extractCriticalFacts(
      "Le 15 mai 2026, puis le 15/05/2026 et le 2026-05-15.",
    );

    assert.deepEqual(facts.dates, ["2026-05-15"]);
  });

  it("accepts dotted and dashed numeric dates", () => {
    const facts = extractCriticalFacts(
      "Échéance le 03.02.2026, rappel le 04-02-2026.",
    );

    assert.deepEqual(facts.dates, ["2026-02-03", "2026-02-04"]);
  });

  it("accepts accented and unaccented month names", () => {
    const facts = extractCriticalFacts(
      "Le 1er fevrier 2026, puis le 1er août 2026 et le 2 decembre 2026.",
    );

    assert.deepEqual(facts.dates, [
      "2026-02-01",
      "2026-08-01",
      "2026-12-02",
    ]);
  });

  it("ignores phone numbers, dossier numbers and impossible dates", () => {
    const facts = extractCriticalFacts(
      "Téléphone 06 12 34 56 78, dossier 75-2026-09124, date 32/13/2026.",
    );

    assert.deepEqual(facts.dates, []);
  });
});

describe("extractCriticalFacts — amount normalization", () => {
  it("normalizes French euro amounts to integer cents strings", () => {
    const facts = extractCriticalFacts(
      "486,50 € puis 1 250,00 € et 1250 euros, enfin 1.250,00 € et 486.50 €.",
    );

    assert.deepEqual(facts.amounts, ["48650", "125000"]);
  });

  it("handles no-break and narrow no-break spaces", () => {
    const facts = extractCriticalFacts("1\u00A0250,00 € et 1\u202F250,00 €");

    assert.deepEqual(facts.amounts, ["125000"]);
  });

  it("does not treat a plain number as an amount", () => {
    const facts = extractCriticalFacts("Le dossier 2026 contient 42 pages.");

    assert.deepEqual(facts.amounts, []);
  });
});

describe("auditFalcDocument — clean compliant document", () => {
  it("scores a compliant FALC document at least 95 and passes it", () => {
    const source =
      "Votre caisse signale un trop-perçu de 1 250,00 € à rembourser avant le 15 mai 2026.";
    const report = auditFalcDocument(source, makeDoc());

    assert.ok(report.score >= 95, `score attendu >= 95, reçu ${report.score}`);
    assert.equal(report.passed, true);
    assert.deepEqual(report.violations, []);
    assert.equal(report.stats.datesFoundInSource, 1);
    assert.equal(report.stats.datesPreserved, 1);
    assert.equal(report.stats.amountsFoundInSource, 1);
    assert.equal(report.stats.amountsPreserved, 1);
    assert.equal(report.stats.totalSentences, 3);
    assert.equal(report.stats.maxWordsInSentence, 7);
    assert.equal(Math.round(report.stats.avgWordsPerSentence * 10) / 10, 6.3);
  });
});

describe("auditFalcDocument — sentence length", () => {
  it("does not flag a 15-word sentence", () => {
    const doc = makeDoc({
      summary: [
        "Vous devez envoyer votre justificatif de domicile avant la fin du mois pour garder l'aide.",
      ],
    });
    const report = auditFalcDocument("Un courrier simple.", doc);

    assert.deepEqual(violationsFor(report, "SENTENCE_TOO_LONG"), []);
    assert.equal(report.score, 100);
  });

  it("warns at -4 for a sentence between 16 and 20 words", () => {
    const doc = makeDoc({
      summary: [
        "Vous devez envoyer votre justificatif de domicile avant la fin du mois pour garder votre aide.",
      ],
    });
    const report = auditFalcDocument("Un courrier simple.", doc);
    const violations = violationsFor(report, "SENTENCE_TOO_LONG");

    assert.equal(violations.length, 1);
    assert.equal(violations[0]?.severity, "warning");
    assert.equal(violations[0]?.penalty, 4);
    assert.equal(report.score, 96);
  });

  it("errors at -8 for a sentence longer than 20 words", () => {
    const doc = makeDoc({
      summary: [
        "Vous devez envoyer votre justificatif de domicile à votre caisse avant la fin du mois prochain pour garder votre aide et votre complément de cantine.",
      ],
    });
    const report = auditFalcDocument("Un courrier simple.", doc);
    const violations = violationsFor(report, "SENTENCE_TOO_LONG");

    assert.equal(violations.length, 1);
    assert.equal(violations[0]?.severity, "error");
    assert.equal(violations[0]?.penalty, 8);
    assert.equal(report.score, 92);
  });
});

describe("auditFalcDocument — fact normalization", () => {
  const source =
    "Un trop-perçu de 1 250,00 € doit être remboursé avant le 15 mai 2026.";

  it("matches a French month-name date against a numeric date and a spaced amount against a plain amount", () => {
    const report = auditFalcDocument(source, makeDoc());

    assert.deepEqual(violationsFor(report, "MISSING_DATE"), []);
    assert.deepEqual(violationsFor(report, "MISSING_AMOUNT"), []);
    assert.equal(report.score, 100);
    assert.equal(report.passed, true);
  });

  it("flags a missing date with a -15 error naming the normalized date", () => {
    const doc = makeDoc({
      summary: ["Le trop-perçu est de 1250 euros."],
      sections: [
        {
          icon: "📄",
          heading: "Ce que vous devez faire",
          lines: ["Envoyez votre justificatif rapidement."],
        },
      ],
      actions: [
        {
          id: "action-1",
          label: "Envoyer le justificatif",
          deadline: null,
          contact: null,
          requiredDocs: ["Un justificatif de domicile"],
        },
      ],
    });
    const report = auditFalcDocument(source, doc);
    const missing = violationsFor(report, "MISSING_DATE");

    assert.equal(missing.length, 1);
    assert.equal(missing[0]?.severity, "error");
    assert.equal(missing[0]?.penalty, 15);
    assert.ok(missing[0]?.message.includes("2026-05-15"));
    assert.equal(report.score, 85);
  });

  it("flags a missing amount with a -15 error naming the normalized amount", () => {
    const doc = makeDoc({
      summary: ["Vous devez rembourser cette somme."],
    });
    const report = auditFalcDocument(source, doc);
    const missing = violationsFor(report, "MISSING_AMOUNT");

    assert.equal(missing.length, 1);
    assert.equal(missing[0]?.severity, "error");
    assert.equal(missing[0]?.penalty, 15);
    assert.ok(missing[0]?.message.includes("125000"));
    assert.equal(report.score, 85);
  });
});

describe("auditFalcDocument — unexplained acronyms", () => {
  it("warns -5 per unexplained known acronym and records it in stats", () => {
    const doc = makeDoc({
      summary: ["La MDPH étudie votre dossier.", "Votre RIB est demandé."],
      sections: [
        { icon: "📄", heading: "Les étapes", lines: ["Envoyez le formulaire."] },
      ],
      actions: [],
      glossary: [],
    });
    const report = auditFalcDocument("Un courrier officiel.", doc);
    const violations = violationsFor(report, "UNEXPLAINED_ACRONYM");

    assert.equal(violations.length, 2);
    for (const violation of violations) {
      assert.equal(violation.severity, "warning");
      assert.equal(violation.penalty, 5);
    }
    assert.deepEqual(report.stats.unexplainedAcronyms, ["MDPH", "RIB"]);
    assert.equal(report.score, 90);
  });

  it("clears the warnings when the acronyms are explained in the glossary", () => {
    const doc = makeDoc({
      summary: ["La MDPH étudie votre dossier.", "Votre RIB est demandé."],
      sections: [
        { icon: "📄", heading: "Les étapes", lines: ["Envoyez le formulaire."] },
      ],
      actions: [],
      glossary: [
        { term: "MDPH", simpleExplanation: "Maison départementale des personnes handicapées." },
        { term: "RIB", simpleExplanation: "Relevé d'identité bancaire." },
      ],
    });
    const report = auditFalcDocument("Un courrier officiel.", doc);

    assert.deepEqual(violationsFor(report, "UNEXPLAINED_ACRONYM"), []);
    assert.deepEqual(report.stats.unexplainedAcronyms, []);
    assert.equal(report.score, 100);
  });

  it("does not flag an acronym embedded in a longer word", () => {
    const doc = makeDoc({
      summary: ["Le café du quartier reste ouvert."],
      glossary: [],
    });
    const report = auditFalcDocument("Un courrier officiel.", doc);

    assert.deepEqual(report.stats.unexplainedAcronyms, []);
    assert.equal(report.score, 100);
  });

  it("never flags PII tokens or FALC, but still flags a real IBAN word", () => {
    const tokenDoc = makeDoc({
      summary: [
        "Votre dossier [NOM_1] est complet.",
        "Le compte [IBAN_1] est vérifié.",
        "Ce document FALC est simple.",
      ],
      glossary: [],
    });
    const tokenReport = auditFalcDocument("Un courrier officiel.", tokenDoc);

    assert.deepEqual(violationsFor(tokenReport, "UNEXPLAINED_ACRONYM"), []);
    assert.equal(tokenReport.score, 100);

    const ibanDoc = makeDoc({
      summary: ["Indiquez votre IBAN dans le formulaire."],
      glossary: [],
    });
    const ibanReport = auditFalcDocument("Un courrier officiel.", ibanDoc);

    assert.deepEqual(ibanReport.stats.unexplainedAcronyms, ["IBAN"]);
    assert.equal(ibanReport.score, 95);
  });
});

describe("auditFalcDocument — complex jargon", () => {
  const jargonSummary = [
    "Nonobstant la décision, vous devez payer.",
    "Le document susvisé reste valable.",
    "Agissez en l'absence de régularisation rapide.",
  ];

  it("warns -5 per unique bureaucratic term", () => {
    const doc = makeDoc({ summary: jargonSummary, glossary: [] });
    const report = auditFalcDocument("Un courrier officiel.", doc);
    const violations = violationsFor(report, "COMPLEX_JARGON");

    assert.equal(violations.length, 3);
    for (const violation of violations) {
      assert.equal(violation.severity, "warning");
      assert.equal(violation.penalty, 5);
    }
    assert.equal(report.score, 85);
  });

  it("does not flag terms explained in the glossary", () => {
    const doc = makeDoc({
      summary: jargonSummary,
      glossary: [
        { term: "nonobstant", simpleExplanation: "malgré" },
        { term: "susvisé", simpleExplanation: "déjà mentionné" },
        {
          term: "en l'absence de régularisation",
          simpleExplanation: "si rien n'est régularisé",
        },
      ],
    });
    const report = auditFalcDocument("Un courrier officiel.", doc);

    assert.deepEqual(violationsFor(report, "COMPLEX_JARGON"), []);
    assert.equal(report.score, 100);
  });

  it("matches a typographic apostrophe", () => {
    const doc = makeDoc({
      summary: ["Agissez en l\u2019absence de régularisation rapide."],
      glossary: [],
    });
    const report = auditFalcDocument("Un courrier officiel.", doc);

    assert.equal(violationsFor(report, "COMPLEX_JARGON").length, 1);
  });

  it("ignores jargon that only appears inside the glossary", () => {
    const doc = makeDoc({
      glossary: [
        {
          term: "Nonobstant",
          simpleExplanation: "Nonobstant signifie malgré.",
        },
      ],
    });
    const report = auditFalcDocument("Un courrier officiel.", doc);

    assert.deepEqual(violationsFor(report, "COMPLEX_JARGON"), []);
    assert.equal(report.score, 100);
  });
});

describe("auditFalcDocument — PII leaks", () => {
  it("forces failure at -40 per residual PII without leaking the raw value", () => {
    const report = auditFalcDocument("Un courrier officiel.", makeDoc(), {
      maskedPayload: "Bonjour Claire Dupont, votre dossier est prêt.",
      piiVault: { "[NOM_1]": "Claire Dupont" },
    });
    const violations = violationsFor(report, "PII_LEAK");

    assert.equal(violations.length, 1);
    assert.equal(violations[0]?.severity, "error");
    assert.equal(violations[0]?.penalty, 40);
    assert.equal(report.score, 60);
    assert.equal(report.passed, false);
    assert.equal(report.stats.piiLeaks, 1);
    assert.ok(!JSON.stringify(report.violations).includes("Claire Dupont"));
  });

  it("penalizes every distinct leaked vault value", () => {
    const report = auditFalcDocument("Un courrier officiel.", makeDoc(), {
      maskedPayload: "Claire Dupont paie depuis le compte FR76 3000 6000 0112 3456 7890 189.",
      piiVault: {
        "[NOM_1]": "Claire Dupont",
        "[IBAN_1]": "FR76 3000 6000 0112 3456 7890 189",
      },
    });

    assert.equal(report.stats.piiLeaks, 2);
    assert.equal(report.score, 20);
    assert.equal(report.passed, false);
  });

  it("does not penalize a masked payload that only contains tokens", () => {
    const report = auditFalcDocument("Un courrier officiel.", makeDoc(), {
      maskedPayload: "Bonjour [NOM_1], votre dossier est prêt.",
      piiVault: { "[NOM_1]": "Claire Dupont" },
    });

    assert.deepEqual(violationsFor(report, "PII_LEAK"), []);
    assert.equal(report.stats.piiLeaks, 0);
    assert.equal(report.score, 100);
    assert.equal(report.passed, true);
  });
});

describe("auditFalcDocument — structure checks", () => {
  it("warns -5 when the title exceeds 10 words", () => {
    const report = auditFalcDocument(
      "Un courrier officiel.",
      makeDoc({
        title: "Aide au paiement de la cantine scolaire pour le mois de mai",
      }),
    );
    const violations = violationsFor(report, "STRUCTURE_CHECK");

    assert.equal(violations.length, 1);
    assert.equal(violations[0]?.severity, "warning");
    assert.equal(violations[0]?.penalty, 5);
    assert.equal(report.score, 95);
  });

  it("errors -15 when the summary is empty", () => {
    const report = auditFalcDocument(
      "Un courrier officiel.",
      makeDoc({ summary: [] }),
    );
    const violations = violationsFor(report, "STRUCTURE_CHECK");

    assert.equal(violations.length, 1);
    assert.equal(violations[0]?.severity, "error");
    assert.equal(violations[0]?.penalty, 15);
    assert.equal(report.score, 85);
    assert.equal(report.passed, true);
  });

  it("errors -20 when there are no sections", () => {
    const report = auditFalcDocument(
      "Un courrier officiel.",
      makeDoc({ sections: [] }),
    );
    const violations = violationsFor(report, "STRUCTURE_CHECK");

    assert.equal(violations.length, 1);
    assert.equal(violations[0]?.severity, "error");
    assert.equal(violations[0]?.penalty, 20);
    assert.equal(report.score, 80);
    assert.equal(report.passed, false);
  });

  it("clamps the score at zero when penalties exceed 100", () => {
    const longSentence =
      "Vous devez envoyer votre justificatif de domicile à votre caisse avant la fin du mois prochain pour garder votre aide et votre complément de cantine.";
    const report = auditFalcDocument(
      "Un courrier officiel.",
      makeDoc({ summary: Array.from({ length: 13 }, () => longSentence) }),
    );

    assert.equal(report.score, 0);
    assert.equal(report.passed, false);
  });
});
