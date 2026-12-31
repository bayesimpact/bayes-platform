import {
  LEAKED_BARE_CALL,
  LEAKED_FUNCTION_CALL,
  LEAKED_NAME_ONLY_CALL,
  LEAKED_PSEUDO_CALL,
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
    it("releases complete leading words before the tail fills and keeps the separator", () => {
      const stream = sanitizer.stream()
      expect(stream.feed("Pr")).toBe("")
      expect(stream.feed("éparez votre do")).toBe("Préparez votre")
      expect(stream.feed("ssier.")).toBe("")
      expect(stream.flush()).toBe(" dossier.")
    })

    it.each([
      "analysis",
      "Thought",
      "REASONING",
      "final",
      "finalize",
      "commentary",
    ])("holds a possible standalone %s line until its newline arrives", (channel) => {
      const stream = sanitizer.stream()
      expect(stream.feed(channel + "  ")).toBe("")
      expect(stream.feed("\nBonjour !") + stream.flush()).toBe("Bonjour !")
    })

    it.each([
      LEAKED_NAME_ONLY_CALL,
      LEAKED_BARE_CALL,
      LEAKED_FUNCTION_CALL,
      LEAKED_PSEUDO_CALL,
      "[concludeHandoff]",
    ])("protects a split call at the start or after the first words (%#)", (marker) => {
      for (const prefix of ["", "Voici la réponse "]) {
        for (let split = 0; split <= marker.length; split++) {
          const stream = sanitizer.stream()
          const first = stream.feed(prefix + marker.slice(0, split))
          expect(prefix.startsWith(first)).toBe(true)
          expect(first + stream.feed(marker.slice(split) + "OK") + stream.flush()).toBe(
            prefix + "OK",
          )
        }
      }
    })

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
