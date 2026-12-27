---
sidebar_position: 17
title: Protokół taktyk LLM
description: "Dokumentacja Verum: Protokół taktyk LLM."
locale: "pl"
canonicalId: "tooling/llm-tactic"
canonicalSha256: "a0f791f7cf0f8395"
slug: "/pl/docs/tooling/llm-tactic"
---

# `verum llm-tactic` — Propozytor dowodów LLM w stylu LCF z bezpiecznym domyślnym odrzucaniem (fail-closed) {#verum-llm-tactic-lcf-style-fail-closed-llm-proof-proposer}

Verum jest pierwszym asystentem dowodzenia, w którym wsparcie LLM ma
gwarantowaną poprawność *z definicji konstrukcji*. LLM może proponować
sekwencje taktyk dla dowolnego celu, ale propozycja jest **zawsze ponownie
sprawdzana przez jądro** przed jej zatwierdzeniem. Jeśli jądro odrzuci
jakikolwiek krok, propozycja jest odrzucana, a ślad audytu rejestruje
odrzucenie.

LLM nigdy nie omija jądra. Jest to uogólniona zasada LCF: każdy term jest
sprawdzany przez jądro niezależnie od tego, kto albo co go zaproponowało.

## Szybki start {#quick-start}

Zweryfikowany cel arytmetyczny, którego transkrypt dowodu można zaproponować, poddać audytowi i odtworzyć za pomocą `verum llm-tactic`:

```verum
/// A verified arithmetic goal whose proof transcript can be proposed and audited via `verum llm-tactic`.
theorem sum_nonneg_pair(a: Int, b: Int)
    requires a >= 0 && a < 1_000_000 && b >= 0 && b < 1_000_000
    ensures a + b >= 0
{
    proof by auto
}

fn combine_scores(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let total = combine_scores(42, 58);
    assert_eq(total, 100);
    print(f"llm-tactic verified score: {total}");
}
```

## Model mentalny {#mental-model}

Protokół składa się z czterech elementów:

1. **Podsumowanie celu** — typowana projekcja bieżącego stanu dowodu (nazwa
   twierdzenia + zdanie + hipotezy + lematy w zakresie + niedawna historia taktyk +
   aksjomaty frameworkowe w zakresie).
2. **Adapter LLM** — proponuje sekwencję taktyk dla celu. Zwraca identyfikator
   modelu + skrót zapytania (promptu) + skrót odpowiedzi (completion) +
   sparsowaną sekwencję taktyk.
3. **Sprawdzacz jądra (kernel checker)** — ponownie sprawdza każdy
   zaproponowany krok względem celu. Bezpieczne domyślne odrzucanie
   (fail-closed): każdy krok, którego poprawności sprawdzacz nie potrafi
   *udowodnić*, zostaje odrzucony.
4. **Ślad audytu** — dziennik zdarzeń dopisywany wyłącznie na końcu (append-only)
   indeksowany identyfikatorem modelu + skrótem promptu + skrótem odpowiedzi,
   dzięki czemu każdy dowód jest odtwarzalny na podstawie dziennika.

Polecenie `verum llm-tactic propose` orkiestruje jedną rundę protokołu od
początku do końca.

## Dokumentacja podpoleceń {#subcommand-reference}

```bash
verum llm-tactic propose --theorem <T> --goal <G> \
                         [--lemma name:::signature]… \
                         [--hyp name:type]… \
                         [--history step]… \
                         [--model <ID>] \
                         [--hint <TEXT>] \
                         [--persist] [--audit <PATH>] \
                         [--format plain|json]

verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]

verum llm-tactic models [--format plain|json]
```

### `propose` {#propose}

Uruchamia jedną rundę: prosi skonfigurowany adapter o sekwencję taktyk;
ponownie sprawdza każdy krok przez bramkę; emituje werdykt. Przekazanie
`--hint <TEXT>` uruchamia adapter `echo` (oznaczony wartością `--model`, która
domyślnie wynosi `mock`); pominięcie `--hint` uruchamia adapter `mock` z jego
domyślną sekwencją (`intro`, `auto`).

```bash
$ verum llm-tactic propose \
    --theorem succ_pos_thm \
    --goal "succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0" \
    --hint "intro
apply succ_pos
auto"
Theorem      : succ_pos_thm
Goal         : succ(x) > 0
Model        : mock
Prompt hash  : 3ac10fee5b9d4a3a699af43b61366a8119d7906ae1adc36d454807b1031794fd

Verdict      : ACCEPTED (3 step(s) kernel-checked)
```

Błędna propozycja:

```bash
$ verum llm-tactic propose --theorem t --goal P \
    --hint "completely_invalid_step"
Theorem      : t
Goal         : P
Model        : mock
Prompt hash  : 7ef935c142f7d30b8f10757742bc366df6633c2dbe63ec2ef24fe43cf2a90ea4

Verdict      : REJECTED
  failed at step #1
  reason : unrecognised tactic shape 'completely_invalid_step' — accept only `apply NAME` or canonical tactics
```

(Odrzucenie przez jądro daje niezerowy kod wyjścia; CI wyłapuje to
automatycznie.)

### `audit-trail` {#audit-trail}

Odczytuje z dysku wszystkie zarejestrowane zdarzenia:

```bash
$ verum llm-tactic audit-trail --format json
{
  "schema_version": 1,
  "path": "target/.verum_cache/llm-proofs.jsonl",
  "count": 4,
  "events": [
    { "kind": "LlmInvoked", "model_id": "mock", "theorem": "thm_0",
      "prompt_hash": "...", "completion_hash": "...",
      "tactic_count": 2, "elapsed_ms": 0, "timestamp": 1714478400 },
    { "kind": "KernelAccepted", "model_id": "mock", "theorem": "thm_0",
      ..., "steps_checked": 2, "timestamp": 1714478400 },
    ...
  ]
}
```

Każde zdarzenie zawiera pola **model_id + prompt_hash + completion_hash**,
dzięki czemu dowód jest odtwarzalny: ponowne uruchomienie adaptera z tym samym
promptem powinno dać tę samą odpowiedź, którą jądro ponownie sprawdza w
identyczny sposób.

### `models` {#models}

Wyświetla dostępne adaptery:

```bash
$ verum llm-tactic models
Available LLM tactic adapters (V0):

  mock
    Deterministic mock adapter — returns a canned tactic sequence.
    Used for tests + golden-CI shape pinning.
  echo
    Echo adapter — emits the user-supplied --hint text as the tactic
    sequence.  Useful when you have a pre-computed sequence and want
    the LCF-style kernel re-check loop without an actual model in the
    loop.

Production cloud / on-device adapters plug in via the same trait
without CLI changes.
```

## Cztery rodzaje zdarzeń {#the-four-event-kinds}

Każda runda protokołu tworzy 1–2 zdarzenia audytu:

| Zdarzenie | Kiedy |
|---|---|
| `LlmInvoked` | Adapter został odpytany i zwrócił propozycję (niezależnie od wyniku w jądrze). |
| `KernelAccepted` | Jądro pomyślnie sprawdziło ponownie każdy krok. |
| `KernelRejected` | Jądro odrzuciło co najmniej jeden krok (zawiera `failed_step_index` + `reason`). |
| `ProtocolError` | Sam adapter zgłosił błąd (transport / konfiguracja / odmowa). |

Udane rundy emitują `LlmInvoked` + `KernelAccepted`. Odrzucone rundy emitują
`LlmInvoked` + `KernelRejected`. Błędy adaptera emitują wyłącznie
`ProtocolError`.

## Kontrakt walidacji — `verum llm-tactic propose` {#validation-contract}

| Reguła | Błąd |
|---|---|
| Puste `--theorem` | `--theorem must be non-empty` |
| Puste `--goal` | `--goal must be non-empty` |
| `--format` inne niż `plain`/`json` | `--format must be 'plain' or 'json', got '<value>'` |
| Niepoprawne `--lemma` (brak `:::`) | ``--lemma must be `name:::signature`, got `<value>` `` |
| Pusta nazwa lub sygnatura `--lemma` | `--lemma name + signature must be non-empty` |
| Niepoprawne `--hyp` (brak `:`) | ``--hyp must be `name:type`, got `<value>` `` |
| Pusta nazwa lub typ `--hyp` | `--hyp name + type must be non-empty` |
| Jądro odrzuciło propozycję | niezerowy kod wyjścia, `kernel rejected the LLM proposal` |

## Trwałość zapisu {#persistence}

Domyślnie ślad audytu pozostaje w pamięci na czas trwania pojedynczego wywołania
`propose`. Przekaż `--persist`, aby zapisać zdarzenia na dysk:

```bash
verum llm-tactic propose --theorem foo --goal P \
    --persist --audit target/.verum_cache/llm-proofs.jsonl
```

Bez `--audit` domyślna ścieżka to `target/.verum_cache/llm-proofs.jsonl`
(względem katalogu manifestu projektu).

## Kontrakt fail-closed {#the-fail-closed-contract}

Definiujący niezmiennik protokołu: **werdykt jądra jest rozstrzygający**.
Niezależnie od tego, co zaproponuje LLM i co mówi ślad audytu, jedynym
sposobem na zatwierdzenie sekwencji taktyk w ciele dowodu jest zaakceptowanie
każdego kroku przez jądro.

Oznacza to, że:

- Wadliwy model LLM (halucynujący nieistniejące taktyki) zawsze produkuje
  zdarzenia `KernelRejected`. Ciało dowodu pozostaje niezmienione.
- Złośliwy adapter (próbujący wstrzyknąć `apply axiom_of_choice`, aby
  udowodnić `False`) nie może odnieść sukcesu, chyba że `axiom_of_choice` jest
  już legalnym cytowaniem frameworkowym w zakresie — w którym to momencie
  użytkownik odpowiada za to zaufanie.
- Błąd sieci (chmurowy LLM nieosiągalny) produkuje zdarzenie `ProtocolError`.
  Ciało dowodu pozostaje niezmienione; użytkownik może ponowić próbę lub
  przełączyć adapter.

W każdym trybie awarii **jądro jest źródłem prawdy**.

### Granica sprawdzania {#checking-boundary}

W CLI polecenie `verum llm-tactic propose` uruchamia `PatternKernelChecker` z
modułu `verum_verification::llm_tactic`, który waliduje nagłówek taktyki
każdego kroku względem kanonicznego wykazu taktyk i weryfikuje, czy każdy cel
`apply NAME` występuje na dostarczonej liście `--lemma`. Konsumenci
biblioteczni i kompilatorowi posiadający działający obiekt
`verum_kernel::AxiomRegistry` mogą użyć `KernelInferChecker`, aby wymusić
poświadczone przez jądro rozwiązywanie `apply NAME` względem zarejestrowanych
aksjomatów i definicji; pełne semantyczne rozstrzyganie dowodów przebiega
przez `verum verify` i `verum elaborate-proof`.

## Modele lokalne a chmurowe {#local-vs-cloud}

CLI dostarcza obecnie dwa adaptery referencyjne (`mock` do deterministycznych
przebiegów testowych oraz `echo` dla ręcznie podawanych sekwencji
przekazywanych przez `--hint`). Zewnętrzne lokalne adaptery działające na
urządzeniu lub zdalne adaptery HTTP integrują się poprzez ten sam interfejs
Rust `verum_verification::llm_tactic::LlmTacticAdapter` oraz przechodzą przez
tę samą bramkę ponownego sprawdzania `KernelGate` i zapis w formacie JSONL
`AuditTrail` (`model_id`, `prompt_hash` oraz `completion_hash`).

## Użycie w CI {#ci-usage}

Przypnij liczbę zdarzeń w śladzie audytu dla korpusu testów regresyjnych, aby
przyszła regresja propozycji ujawniła się natychmiast:

```bash
# Po nagraniu propozycji przez `verum llm-tactic propose --persist`:
EXPECTED_ACCEPTS=42
ACCEPTS=$(verum llm-tactic audit-trail --format json \
          | jq '[.events[] | select(.kind == "KernelAccepted")] | length')
[ "$ACCEPTS" -eq "$EXPECTED_ACCEPTS" ] || exit 1
```

Ślad audytu stanowi również punkt odniesienia dla **audytowania historii
dowodów**: recenzent może uruchomić `verum llm-tactic audit-trail`, aby
zobaczyć dokładnie, które kroki zostały zaproponowane przez który model, co
umożliwia podejmowanie świadomych decyzji o zaufaniu wobec dowodów wspomaganych
przez LLM w korpusie.

## Odsyłacze {#cross-references}

- **[Katalog taktyk](/pl/docs/tooling/tactic-catalogue)** — powierzchnia
  kombinatorów, której każda proponowana taktyka musi przestrzegać.
- **[Szkicowanie dowodów](/pl/docs/tooling/proof-drafting)** — ścieżka
  rankingowanych sugestii bez udziału LLM; przydatna w panelach podpowiedzi
  (hover) w IDE, gdzie nie chcesz mieć modelu w pętli.
- **[Naprawa dowodów](/pl/docs/tooling/proof-repair)** — gdy jądro odrzuci
  dowód, poproś silnik naprawczy o uszeregowane, ustrukturyzowane poprawki.
- **[Weryfikacja → kontrprzykłady](/pl/docs/verification/counterexamples)**
  — gdy SMT zwraca SAT na kroku odrzuconym przez jądro, model stanowi szczegół
  niepowodzenia.
