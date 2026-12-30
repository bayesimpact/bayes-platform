import {
  LEAKED_BARE_CALL,
  LEAKED_FUNCTION_CALL,
  LEAKED_NAME_ONLY_CALL,
  LEAKED_PSEUDO_CALL,
  LONG_LOOKALIKE_BUDGET_MS,
  LONG_LOOKALIKES,
} from "./leaked-tool-call.fixtures"
import { OutputSanitizer } from "./output-sanitizer"

describe("OutputSanitizer", () => {
  const sanitizer = new OutputSanitizer()

  describe("sanitize", () => {
    describe("hallucinated tool-call XML", () => {
      it("removes a pseudo-call tag from a complete text", () => {
        const text = `C'est noté, tu habites en France !\n\n${LEAKED_PSEUDO_CALL}`
        const cleaned = sanitizer.sanitize(text)

        expect(cleaned).not.toContain("default_api")
        expect(cleaned).not.toContain("<call:")
        expect(cleaned).toContain("C'est noté, tu habites en France !")
      })

      it("removes variants of the default_api family", () => {
        const cleaned = sanitizer.sanitize(
          'a <default_api:mandatory_tool args="x"/> b </default_api:call> c',
        )
        expect(cleaned).toBe("a  b  c")
      })

      it("removes the brace-terminated <function:> variant that has no closing angle bracket", () => {
        const text = `Je vous invite à contacter votre conseiller.\n\n${LEAKED_FUNCTION_CALL}`
        const cleaned = sanitizer.sanitize(text)

        expect(cleaned).not.toContain("default_api")
        expect(cleaned).not.toContain("<function")
        expect(cleaned).toContain("Je vous invite à contacter votre conseiller.")
      })

      it("removes the brace-terminated variant for the whole opener family", () => {
        const cleaned = sanitizer.sanitize(
          "a <call:default_api:notify_operator{severity:high} b <default_api:mandatory_tool{x:1} c",
        )
        expect(cleaned).toBe("a  b  c")
      })

      it("removes the bare variant with no angle bracket and a garbled prefix", () => {
        const text = `Bonjour ! Comment puis-je vous aider aujourd'hui ? ${LEAKED_BARE_CALL}`
        const cleaned = sanitizer.sanitize(text)

        expect(cleaned).not.toContain("default_api")
        expect(cleaned).not.toContain("Lie:")
        expect(cleaned).toBe("Bonjour ! Comment puis-je vous aider aujourd'hui ? ")
      })

      it("removes the name-only variant, whatever the tool name", () => {
        const text = `Les horaires sont affichés à l'entrée.\n\n${LEAKED_NAME_ONLY_CALL}`
        expect(sanitizer.sanitize(text)).toBe("Les horaires sont affichés à l'entrée.\n\n")
        // A hallucinated tool name must be hidden too.
        expect(sanitizer.sanitize("Réponse. some_made_up_tool{a:1,b:[x]}")).toBe("Réponse. ")
      })

      it("removes a call with very long arguments, in both variants", () => {
        const long = "mot ".repeat(5_000)
        expect(sanitizer.sanitize(`a <call:default_api:notify text:${long}/> b`)).toBe("a  b")
        expect(sanitizer.sanitize(`a <call:default_api:notify{text:${long}}/> b`)).toBe("a  b")
      })

      it("removes a tag that opens inside another one", () => {
        expect(sanitizer.sanitize("a <call:<default_api:notify{x:1}/> b")).toBe("a  b")
        expect(sanitizer.sanitize("a <function:<call:default_api:notify x:1/> b")).toBe("a  b")
      })

      it("removes up to 4 openers that share one closer", () => {
        expect(sanitizer.sanitize("a <call:b <call:c <call:d <call:e x:1/> f")).toBe("a  f")
        expect(sanitizer.sanitize("a <call:b <call:c <call:d <call:e <call:f x:1/> g")).toBe(
          "a <call:b  g",
        )
      })

      it("removes a call whose namespace comes twice", () => {
        expect(sanitizer.sanitize("a default_api:notifydefault_api:notify{x:1} b")).toBe("a  b")
      })

      it("removes the garbled prefix of a call glued to the end of another one", () => {
        expect(sanitizer.sanitize("a notify{x:1}/Lie:default_api:notify{x:2} b")).toBe("a  b")
      })

      it("keeps prose with braces that do not form a key:value argument object", () => {
        const text =
          "L'outil mandatory_tool est appelé à chaque tour, function foo() {} reste, et {a, b} aussi."
        expect(sanitizer.sanitize(text)).toBe(text)
      })

      it("keeps legitimate text mentioning the function keyword", () => {
        const text = "En JS, une fonction s'écrit function foo() {} et on vérifie que 2 < 3."
        expect(sanitizer.sanitize(text)).toBe(text)
      })

      it("keeps legitimate text with angle brackets and comparisons", () => {
        const text = "En maths, 2 < 3 et 5 > 4. Le tag <b>gras</b> reste, tout comme a < b."
        expect(sanitizer.sanitize(text)).toBe(text)
      })
    })

    describe("bracketed tool name", () => {
      it("removes the tool name a model writes in square brackets instead of calling it", () => {
        expect(sanitizer.sanitize("Merci, tout est transmis.\n\n[concludeHandoff]")).toBe(
          "Merci, tout est transmis.\n\n",
        )
      })

      it("keeps markdown links, citations and plain bracketed words", () => {
        const text = "Voir [la fiche](https://example.org) et [1], puis [TODO] et [note]."
        expect(sanitizer.sanitize(text)).toBe(text)
      })
    })

    describe("reasoning channels", () => {
      it("removes each paired channel and keeps the text around them", () => {
        expect(
          sanitizer.sanitize(
            "a <|channel>thought<channel|>un<channel|> b <|channel>final deux<channel|> c",
          ),
        ).toBe("a un b  c")
      })

      it("keeps the text of a channel that never closes", () => {
        expect(sanitizer.sanitize("a <|channel>final un<channel|> b <|channel>final deux")).toBe(
          "a  b final deux",
        )
      })
    })

    describe("long texts", () => {
      it.each([
        ...LONG_LOOKALIKES,
        { shape: "channel openers that never close", text: "<|channel>final".repeat(20_000) },
      ])("cleans $shape in linear time", ({ text }) => {
        const startedAt = performance.now()
        sanitizer.sanitize(text)
        expect(performance.now() - startedAt).toBeLessThan(LONG_LOOKALIKE_BUDGET_MS)
      })
    })

    describe("wrappers around a removed call", () => {
      it("drops the <code> wrapper a model put around a verbalized call", () => {
        expect(
          sanitizer.sanitize("Je vous transfère.\n<code>DHI{reason:test}</code>\nÀ bientôt."),
        ).toBe("Je vous transfère.\n\nÀ bientôt.")
      })

      it("drops a fenced block left empty by the removal", () => {
        expect(sanitizer.sanitize("Voilà.\n```\nNVI{reason:x}\n```")).toBe("Voilà.\n")
      })

      it("keeps a code block with real content", () => {
        expect(sanitizer.sanitize("<code>const a = 1</code>")).toBe("<code>const a = 1</code>")
      })
    })
  })

  describe("stream", () => {
    it("strips the pseudo-call even when split across many stream deltas", () => {
      const stripper = sanitizer.stream()
      const full = `Voici ma réponse complète pour toi, avec assez de texte pour dépasser la retenue du stripper.\n\n${LEAKED_PSEUDO_CALL}`
      let out = ""
      // 7-char deltas: the tag is split mid-emission many times over.
      for (let i = 0; i < full.length; i += 7) {
        out += stripper.feed(full.slice(i, i + 7))
      }
      out += stripper.flush()

      expect(out).not.toContain("default_api")
      expect(out).not.toContain("<call:")
      expect(out).toContain("Voici ma réponse complète")
    })

    it("strips the brace-terminated <function:> variant even when split across stream deltas", () => {
      const stripper = sanitizer.stream()
      const full = `Voici ma réponse complète pour toi, avec assez de texte pour dépasser la retenue du stripper.\n\n${LEAKED_FUNCTION_CALL}`
      let out = ""
      for (let i = 0; i < full.length; i += 7) {
        out += stripper.feed(full.slice(i, i + 7))
      }
      out += stripper.flush()

      expect(out).not.toContain("default_api")
      expect(out).not.toContain("<function")
      expect(out).toContain("Voici ma réponse complète")
    })

    it("strips the bare variant even when split across stream deltas", () => {
      const stripper = sanitizer.stream()
      const full = `Voici ma réponse complète pour toi, avec assez de texte pour dépasser la retenue du stripper.\n\n${LEAKED_BARE_CALL}`
      let out = ""
      for (let i = 0; i < full.length; i += 7) {
        out += stripper.feed(full.slice(i, i + 7))
      }
      out += stripper.flush()

      expect(out).not.toContain("default_api")
      expect(out).not.toContain("Lie:")
      expect(out).toContain("Voici ma réponse complète")
    })

    it("strips the name-only variant even when split across stream deltas", () => {
      const stripper = sanitizer.stream()
      const full = `Voici ma réponse complète pour toi, avec assez de texte pour dépasser la retenue du stripper.\n\n${LEAKED_NAME_ONLY_CALL}`
      let out = ""
      for (let i = 0; i < full.length; i += 7) {
        out += stripper.feed(full.slice(i, i + 7))
      }
      out += stripper.flush()

      expect(out).not.toContain("mandatory_tool")
      expect(out).not.toContain("suggestedTitle")
      expect(out).toContain("Voici ma réponse complète")
    })

    it("strips a long tag with no namespace even when split across stream deltas", () => {
      const stream = sanitizer.stream()
      const text = `Voici ma réponse. <call:notify text:${"mot ".repeat(100)}/> Merci.`
      let out = ""
      for (let start = 0; start < text.length; start += 7) {
        out += stream.feed(text.slice(start, start + 7))
      }
      expect(out + stream.flush()).toBe("Voici ma réponse.  Merci.")
    })

    it("does not stall the stream on a never-closed lookalike", () => {
      const stripper = sanitizer.stream()
      const full = `Début. <call:jamais fermé ${"x".repeat(700)} fin du texte.`
      let out = ""
      for (let i = 0; i < full.length; i += 20) {
        out += stripper.feed(full.slice(i, i + 20))
      }
      out += stripper.flush()

      // The giant lookalike is not a real tag (never closed): the stream must
      // still deliver the surrounding text once the hold-back cap is passed.
      expect(out).toContain("Début.")
      expect(out).toContain("fin du texte.")
    })

    it.each(LONG_LOOKALIKES)("cleans $shape in linear time, in one delta", ({ text }) => {
      const stream = sanitizer.stream()
      const startedAt = performance.now()
      expect(stream.feed(text) + stream.flush()).toBe(text)
      expect(performance.now() - startedAt).toBeLessThan(LONG_LOOKALIKE_BUDGET_MS)
    })

    it("cleans a repeated namespace in linear time, in many deltas", () => {
      const stream = sanitizer.stream()
      const text = "Lie:default_api:".repeat(100)
      const startedAt = performance.now()
      let out = ""
      for (let start = 0; start < text.length; start += 4) {
        out += stream.feed(text.slice(start, start + 4))
      }
      expect(out + stream.flush()).toBe(text)
      expect(performance.now() - startedAt).toBeLessThan(LONG_LOOKALIKE_BUDGET_MS)
    })

    it("strips the bracketed name even when split across stream deltas", () => {
      const stream = sanitizer.stream()
      const deltas = [
        "Merci, tout est transmis à l'équipe médicale pour la suite.",
        " [conclude",
        "Handoff]",
      ]
      let out = ""
      for (const delta of deltas) out += stream.feed(delta)
      out += stream.flush()
      expect(out).toBe("Merci, tout est transmis à l'équipe médicale pour la suite. ")
    })
  })
})
