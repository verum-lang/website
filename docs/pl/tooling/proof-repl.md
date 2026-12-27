---
sidebar_position: 18
title: REPL dowodowy
description: "Dokumentacja Verum: REPL dowodowy."
locale: "pl"
canonicalId: "tooling/proof-repl"
canonicalSha256: "008b0170a7937cc2"
slug: "/pl/docs/tooling/proof-repl"
---

# `verum proof-repl` — Interaktywny REPL dowodowy z informacją zwrotną krok po kroku {#verum-proof-repl-live-proof-repl-with-stepwise-feedback}

`verum proof-repl` to nieinteraktywny sterownik wsadowy dla maszyny
stanów REPL-a dowodowego. Stosuj taktyki, nawiguj za pomocą cofania i
ponawiania (`undo` / `redo`), proś o podpowiedzi oraz generuj wynikowe
drzewo dowodu w formacie Graphviz DOT — wszystko z poziomu powłoki, z
pełną informacją zwrotną klasy jądra dowodzenia na każdym kroku.

Został zaprojektowany z myślą o trzech grupach odbiorców:

- **Matematykach** opracowujących dowód krok po kroku w pliku
  skryptowym i odtwarzających go deterministycznie.
- **Integracjach IDE / TUI** (naturalnych konsumentach produkcyjnych),
  które osadzają tę samą maszynę stanów i udostępniają ją jako panel.
- **Skryptach CI**, które utrwalają transkrypty dowodów jako testy
  regresyjne.

## Szybki start {#quick-start}

Mały lemat arytmetyczny i wykonywalne sprawdzenie gotowe do prześledzenia krok po kroku w `verum proof-repl`:

```verum
/// A small arithmetic lemma suitable for stepwise replay in `verum proof-repl`.
lemma add_comm_int(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}

fn sum_pair(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let lhs = sum_pair(13, 29);
    let rhs = sum_pair(29, 13);
    assert_eq(lhs, rhs);
    print(f"proof-repl lemma checked: {lhs} == {rhs}");
}
```

## Model pojęciowy {#mental-model}

Sesja REPL składa się z trzech elementów:

1. **Twierdzenia** (nazwy + bieżącego zdania do udowodnienia) oraz
   **zasięgu lematów**, z którego sprawdzacz jądra korzysta do
   walidacji kroków `apply NAME`.
2. **Stosu historii** zaakceptowanych taktyk — każde udane `apply`
   odkłada element na stos. `undo` zdejmuje wierzchołek na stos
   ponowień; nowe `apply` po `undo` czyści stos ponowień.
3. **Drzewa dowodu** — skierowanego grafu acyklicznego zaakceptowanych
   kroków, nadającego się do wizualizacji jako Graphviz DOT.

Każde polecenie zwraca typowaną odpowiedź zawierającą migawkę nowego
stanu oraz werdykt kroku (`Accepted` / `Rejected` z przyczyną / `NoOp` /
`Hints` / `Tree`). Odrzucone kroki **nie mutują stanu** — zachowany jest
kontrakt fail-closed w stylu LCF.

Wsadowa sesja CLI (`DefaultReplSession`) waliduje każdy krok taktyczny
przez `PatternKernelChecker` (sprawdzając kanoniczne kształty taktyk
oraz rozwiązując `apply NAME` względem podanego zasięgu `--lemma`).
Pełne semantyczne zamykanie dowodów wykonują `verum verify` oraz
`verum elaborate-proof`.

## Przegląd podpoleceń {#subcommand-reference}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]

verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

### `batch` {#batch}

Uruchamia sekwencję poleceń REPL nieinteraktywnie. Polecenia pochodzą z
pliku (`--commands`) i/lub z powtarzanych flag `--cmd`; oba strumienie
są łączone w kolejności podanej w CLI (najpierw plik, potem polecenia
wiersza poleceń).

#### Składnia skryptu poleceń {#command-script-syntax}

Jedno polecenie w wierszu. Puste wiersze i komentarze `#` są pomijane.

| Wiersz | Polecenie |
|---|---|
| `apply <tactic>` (lub samo `<tactic>`) | Zastosuj taktykę. |
| `undo` | Cofnij ostatni zaakceptowany krok. |
| `redo` | Zastosuj ponownie ostatnio cofnięty krok. |
| `status` | Wypisz migawkę otwartych celów. |
| `show-goals` | To samo co `status` (alias). |
| `show-context` | To samo co `status` (hipotezy + lematy w zasięgu). |
| `visualise` (lub `visualize`) | Wyrenderuj bieżące drzewo dowodu jako DOT. |
| `hint` | Do 5 uszeregowanych sugestii kolejnego kroku. |
| `hint <N>` | Do `N` sugestii. |
| `# anything` | Komentarz, pomijany. |

Gołe wiersze niepasujące do słowa kluczowego są dla wygody traktowane
jako `apply <line>` — zapisy `intro` oraz `apply intro` są równoważne.

#### Wyjście tekstowe (`plain`) {#plain-output}

```bash
$ verum proof-repl batch \
    --theorem succ_pos \
    --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --cmd "intro h" \
    --cmd "apply succ_pos_lemma" \
    --cmd "auto" \
    --cmd visualise
REPL transcript (4 command(s) executed):

  [  1] ✓ apply  intro h  (0ms)  history=1
  [  2] ✓ apply  apply succ_pos_lemma  (0ms)  history=2
  [  3] ✓ apply  auto  (0ms)  history=3
  [  4] visualise:
         digraph proof_tree { ... }

Summary:
  Accepted      3
  Tree          1

Final state:
  history_depth : 3
  redo_depth    : 0
  applied_steps : 3 step(s)
```

#### Wyjście JSON {#json-output}

Ustrukturyzowany ładunek jest przystosowany do użycia przez IDE i CI:

```json
{
  "schema_version": 1,
  "count": 4,
  "responses": [
    { "kind": "Accepted", "tactic": "intro h", "elapsed_ms": 0,
      "snapshot": { "theorem_name": "succ_pos", "goals": [...], "focused_goal_id": 0,
        "focused_proposition": "succ(x) > 0", "open_goals": ["succ(x) > 0"],
        "applied_steps": ["intro h"], "history_depth": 1, "redo_depth": 0 } },
    { "kind": "Accepted", "tactic": "apply succ_pos_lemma", "elapsed_ms": 0, ... },
    { "kind": "Accepted", "tactic": "auto", "elapsed_ms": 0, ... },
    { "kind": "Tree", "dot": "digraph proof_tree {\n  ...\n}" }
  ],
  "summary": { "Accepted": 3, "Tree": 1 },
  "final_state": { "theorem_name": "succ_pos", "goals": [], "focused_goal_id": null,
    "focused_proposition": "", "open_goals": [],
    "applied_steps": ["intro h", "apply succ_pos_lemma", "auto"],
    "history_depth": 3, "redo_depth": 0 }
}
```

#### Kod wyjścia {#exit-code}

`batch` kończy działanie niezerowym kodem wyjścia przy **dowolnym
odrzuceniu przez jądro** — jest to kontrakt przyjazny dla CI:
regresja psująca wcześniej zaakceptowany transkrypt przerywa budowanie.

### `tree` {#tree}

Stosuje sekwencję flag `--apply <STEP>` i emituje wynikowe drzewo
dowodu jako Graphviz DOT. Odpowiada w założeniu poleceniu `batch`,
gdzie wszystkie instrukcje są wywołaniami `apply`, a na końcu następuje
`visualise`, ale wypisuje wyłącznie DOT — bez transkryptu i bez
podsumowania. Przekieruj potokiem do Graphviz:

```bash
verum proof-repl tree \
    --theorem succ_pos --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --apply "intro h" \
    --apply "apply succ_pos_lemma" \
    --apply auto \
| dot -Tsvg -oproof.svg
```

Niezerowy kod wyjścia przy dowolnym odrzuceniu przez jądro.

## Kontrakt walidacji — `verum proof-repl batch` {#validation-contract}

| Reguła | Błąd |
|---|---|
| `--theorem` pusty | `--theorem must be non-empty` |
| `--goal` pusty | `--goal must be non-empty` |
| `--format` inny niż `plain`/`json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` źle sformułowany (brak `:::`) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` pusta nazwa lub sygnatura | `--lemma name + signature must be non-empty` |
| Samo `apply` bez taktyki | `line <N>: apply: tactic must be non-empty` |
| Błąd składniowy skryptu poleceń | `line <N>: <error>` |
| Dowolne odrzucenie podczas `batch` | niezerowy kod wyjścia, ``REPL rejected `<tactic>`: <reason>`` |
| Dowolne odrzucenie podczas `tree` | niezerowy kod wyjścia, ``tree: kernel rejected `<tactic>`: <reason>`` |

## Zasięg lematów {#lemma-scope}

Flaga `--lemma name:::signature[:::lineage]` odzwierciedla interfejs
**[szkicowania dowodów](/pl/docs/tooling/proof-drafting)**: każdy lemat
w zasięgu jest rozpoznawany przez sprawdzacz jądra jako prawidłowy cel
`apply NAME`. Pole `lineage` domyślnie przyjmuje wartość `repl`.

```bash
--lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core"
--lemma "add_comm:::∀ a b. a + b = b + a:::corpus"
```

## Format DOT drzewa dowodu {#the-proof-tree-dot-format}

Każdy zaakceptowany krok staje się węzłem; krawędzie łączą kolejnych
następników:

```dot
digraph proof_tree {
  rankdir=TB;
  node [shape=box, style=rounded];
  goal_root [label="goal: succ(x) > 0", style="rounded,filled", fillcolor=lightblue];
  step_1 [label="1: intro h\n(0ms)"];
  step_2 [label="2: apply succ_pos_lemma\n(0ms)"];
  step_3 [label="3: auto\n(0ms)"];
  goal_root -> step_1;
  step_1 -> step_2;
  step_2 -> step_3;
}
```

Przekieruj potokiem do `dot -Tsvg` / `dot -Tpng`, aby uzyskać
wizualizację; wyrenderowany graf można osadzić w wyjściu generatora
auto-paper (zobacz **[Generator auto-paper](/pl/docs/tooling/auto-paper)**).

## Zastosowanie w CI {#ci-usage}

Utrwal transkrypt dowodu, aby każda przyszła zmiana w korpusie ujawniła
się natychmiast:

```bash
# .github/workflows/proof-regression.yml
verum proof-repl batch \
    --theorem ring_add_comm \
    --goal "forall a b. a + b = b + a" \
    --commands proofs/ring_add_comm.repl
```

Każda regresja na poziomie jądra lub zmiana nazwy celu `apply` powoduje
niezerowy kod wyjścia i przerywa budowanie. Plik `.repl` jest czytelnym
dla człowieka skryptem dowodu — łatwym do porównywania w diffach i
przeglądu.

## Podsumowanie modelu pojęciowego {#mental-model-summary}

- Sesja REPL przeprowadza stos otwartych celów od początkowego
  twierdzenia do pustego stosu, po jednym `apply` naraz.
- Każde polecenie zwraca typowaną odpowiedź (`Accepted` / `Rejected` /
  `Undone` / `Redone` / `NoOp` / `Hints` / `Tree` / `Status` / `Error`).
- Stos historii (z obsługą `redo`) czyni interaktywną eksplorację tanią:
  cofnij błędny krok i wypróbuj inny.
- Drzewo dowodu rejestruje każdy zaakceptowany krok na potrzeby
  wizualizacji i dokumentacji.
- `batch` jest sterownikiem nieinteraktywnym; interaktywne TUI jest
  odrębnym konsumentem tej samej maszyny stanów.

## Odsyłacze {#cross-references}

- **[Katalog taktyk](/pl/docs/tooling/tactic-catalogue)** — powierzchnia
  kombinatorów, której musi przestrzegać każda taktyka.
- **[Szkicowanie dowodów](/pl/docs/tooling/proof-drafting)** — gdy
  utkniesz na celu, polecenie `hint` w REPL korzysta z tego samego
  silnika sugestii.
- **[Naprawa dowodów](/pl/docs/tooling/proof-repair)** — gdy krok
  zawiedzie, silnik naprawczy generuje uszeregowane, ustrukturyzowane
  poprawki.
- **[Protokół taktyk LLM](/pl/docs/tooling/llm-tactic)** — pętla
  fail-closed w stylu LCF pozwalająca LLM-om proponować taktyki;
  sprawdzacz jądra w REPL stanowi tę samą powierzchnię.
- **[Generator auto-paper](/pl/docs/tooling/auto-paper)** — każde
  wyrenderowane twierdzenie może osadzić swoje drzewo dowodu (DOT) w
  szkicu artykułu.
