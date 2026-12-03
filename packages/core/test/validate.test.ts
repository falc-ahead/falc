import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_FALC_DISCLAIMER,
  parseJsonFromLlm,
  validateFalcDocument,
} from "../src/index.js";
import type { FalcDocument } from "../src/types.js";

const validDocument: FalcDocument = {
  title: "Avis de passage de la CAF",
  sender: "CAF",
  urgency: "moyenne",
  summary: ["La CAF vous informe d'un changement de vos droits."],
  sections: [
    {
      icon: "📬",
      heading: "Ce qui change",
      lines: ["Votre allocation est ajustée à partir du mois prochain."],
    },
  ],
  actions: [
    {
      id: "action-1",
      label: "Envoyer votre justificatif de revenus",
      deadline: "2026-12-31",
      contact: "caf.fr",
      requiredDocs: ["Justificatif de revenus"],
    },
  ],
  glossary: [
    {
      term: "CAF",
      simpleExplanation: "Caisse d'allocations familiales.",
    },
  ],
  disclaimer: DEFAULT_FALC_DISCLAIMER,
};

describe("parseJsonFromLlm", () => {
  it("strips a ```json fence and parses the enclosed object", () => {
    const raw = '```json\n{"title":"Avis","urgency":"haute"}\n```';

    assert.deepEqual(parseJsonFromLlm(raw), {
      title: "Avis",
      urgency: "haute",
    });
  });

  it("strips a bare ``` fence and parses the enclosed object", () => {
    const raw = '  ```\n{"title":"Avis"}\n```  ';

    assert.deepEqual(parseJsonFromLlm(raw), { title: "Avis" });
  });

  it("extracts the outermost JSON object when surrounded by prose", () => {
    const raw = 'Voici le résultat :\n{"title":"Avis","sender":"CAF"}\nFin.';

    assert.deepEqual(parseJsonFromLlm(raw), {
      title: "Avis",
      sender: "CAF",
    });
  });

  it("throws a descriptive error on garbage input", () => {
    assert.throws(
      () => parseJsonFromLlm("pas du JSON du tout"),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /JSON/i);
        return true;
      },
    );
  });

  it("throws on empty input", () => {
    assert.throws(
      () => parseJsonFromLlm("   \n  "),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /vide|empty/i);
        return true;
      },
    );
  });
});

describe("validateFalcDocument", () => {
  it("accepts a valid FalcDocument and preserves its content", () => {
    const document = validateFalcDocument(validDocument);

    assert.deepEqual(document, validDocument);
  });

  it("fills the default disclaimer when it is omitted", () => {
    const { disclaimer: _omitted, ...withoutDisclaimer } = validDocument;

    const document = validateFalcDocument(withoutDisclaimer);

    assert.equal(document.disclaimer, DEFAULT_FALC_DISCLAIMER);
  });

  it("fills the default disclaimer when it is blank", () => {
    const document = validateFalcDocument({
      ...validDocument,
      disclaimer: "   ",
    });

    assert.equal(document.disclaimer, DEFAULT_FALC_DISCLAIMER);
  });

  it("defaults missing actions and glossary to empty arrays", () => {
    const { actions: _actions, glossary: _glossary, ...withoutCollections } =
      validDocument;

    const document = validateFalcDocument(withoutCollections);

    assert.deepEqual(document.actions, []);
    assert.deepEqual(document.glossary, []);
  });

  it("normalizes an invalid urgency to moyenne", () => {
    const document = validateFalcDocument({
      ...validDocument,
      urgency: "urgentissime",
    });

    assert.equal(document.urgency, "moyenne");
  });

  it("defaults a missing sender to Organisme", () => {
    const { sender: _sender, ...withoutSender } = validDocument;

    const document = validateFalcDocument(withoutSender);

    assert.equal(document.sender, "Organisme");
  });

  it("normalizes sections, summary, actions and glossary", () => {
    const document = validateFalcDocument({
      title: "  Avis de passage  ",
      sender: "  ",
      urgency: "HAUTE",
      summary: "  Une phrase résumée.  ",
      sections: [
        {
          heading: "  Ce qui change  ",
          lines: ["  Ligne utile.  ", "   ", ""],
        },
        {
          icon: 42,
          heading: "   ",
          lines: ["Ignorée"],
        },
      ],
      actions: [
        { label: "  Payer la facture  ", deadline: " 2026-12-31 ", requiredDocs: ["  Facture  ", ""] },
        { label: "   " },
      ],
      glossary: [
        { term: "  CAF  ", simpleExplanation: "  Allocations familiales.  " },
        { term: "", simpleExplanation: "Ignoré" },
      ],
    });

    assert.equal(document.title, "Avis de passage");
    assert.equal(document.sender, "Organisme");
    assert.equal(document.urgency, "moyenne");
    assert.deepEqual(document.summary, ["Une phrase résumée."]);
    assert.deepEqual(document.sections, [
      {
        icon: "📄",
        heading: "Ce qui change",
        lines: ["Ligne utile."],
      },
    ]);
    assert.deepEqual(document.actions, [
      {
        id: "action-1",
        label: "Payer la facture",
        deadline: "2026-12-31",
        contact: null,
        requiredDocs: ["Facture"],
      },
    ]);
    assert.deepEqual(document.glossary, [
      {
        term: "CAF",
        simpleExplanation: "Allocations familiales.",
      },
    ]);
  });

  it("throws a descriptive error when title is missing", () => {
    const { title: _title, ...withoutTitle } = validDocument;

    assert.throws(
      () => validateFalcDocument(withoutTitle),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /title/i);
        return true;
      },
    );
  });

  it("throws a descriptive error when title is empty", () => {
    assert.throws(
      () => validateFalcDocument({ ...validDocument, title: "   " }),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /title/i);
        return true;
      },
    );
  });

  it("throws a descriptive error when sections are missing", () => {
    const { sections: _sections, ...withoutSections } = validDocument;

    assert.throws(
      () => validateFalcDocument(withoutSections),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /sections/i);
        return true;
      },
    );
  });

  it("throws a descriptive error when sections are empty", () => {
    assert.throws(
      () => validateFalcDocument({ ...validDocument, sections: [] }),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /sections/i);
        return true;
      },
    );
  });

  it("throws when no section is valid", () => {
    assert.throws(
      () =>
        validateFalcDocument({
          ...validDocument,
          sections: [{ heading: "   ", lines: [] }],
        }),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /section/i);
        return true;
      },
    );
  });

  it("throws when the raw value is not an object", () => {
    for (const raw of [null, undefined, 42, "document", []]) {
      assert.throws(
        () => validateFalcDocument(raw),
        (error: unknown) => {
          assert.ok(error instanceof Error);
          assert.match(error.message, /objet|object/i);
          return true;
        },
      );
    }
  });
});
