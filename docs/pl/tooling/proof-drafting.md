---
sidebar_position: 12
title: Szkicowanie dowodów
description: "Dokumentacja Verum: Szkicowanie dowodów."
locale: "pl"
canonicalId: "tooling/proof-drafting"
canonicalSha256: "5c97ea1bd813ebdb"
slug: "/pl/docs/tooling/proof-drafting"
---

# `verum proof-draft` — Bezproblemowe szkicowanie dowodów {#verum-proof-draft-zero-friction-proof-drafting}

`verum proof-draft` to interfejs IDE / REPL / CI dla **silnika
rankingowego sugestii taktyk** w Verum. Mając nazwę twierdzenia,
opis bieżącego celu dowodowego oraz listę dostępnych lematów,
generuje uszeregowane sugestie kolejnych kroków taktycznych wraz z
uzasadnieniami, ocenami punktowymi i kategoriami — dokładnie te same
dane, które IDE wyświetla po najechaniu kursorem na otwarty cel
dowodowy.

## Szybki start {#quick-start}

Wykonywalny plik z ograniczonym lematem i twierdzeniem, których otwarte cele można przekazać bezpośrednio do `verum proof-draft`:

```verum
lemma succ_strictly_greater(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + 1 > n
{
    proof by auto
}

theorem double_nonneg(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + n >= 0
{
    proof by auto
}

fn clamp_nonneg(x: Int) -> Int {
    if x < 0 { 0 } else { x }
}

fn main() {
    let v = clamp_nonneg(7);
    assert(v + 1 > v);
    assert(v + v >= 0);
    print(f"proof-draft goal checked: v={v}");
}
```

## Model pojęciowy {#mental-model}

Skoncentrowany stan dowodu zawiera:

- **Cel** — zdanie, które próbujesz w danej chwili udowodnić.
- **Nazwę twierdzenia** — właściciela ciała dowodu, używanego do
  przypisania diagnostyki.
- Zbiór **dostępnych lematów** w zasięgu, z których każdy ma nazwę,
  sygnaturę i pochodzenie (`core` / `corpus` / lokalne dla projektu).

Silnik sugestii rzutuje ten stan na uszeregowaną listę **sugestii**.
Każda sugestia zawiera:

- `snippet` — gotowe do użycia wywołanie taktyki (np. `apply succ_pos`).
- `rationale` — jednowierszowe uzasadnienie.
- `score` — prawdopodobieństwo z przedziału `[0, 1]`.
- `category` — `lemma` / `tactic` / `navigation` / `rewrite` / `llm`.

CLI pełni rolę warstwy transportowej: edytor, skrypt budowania lub
powłoka wywołuje je jako proces zewnętrzny i odczytuje ustrukturyzowane
wyjście. Te same sugestie pojawiają się w panelach podpowiedzi IDE,
na listach akcji kodu oraz w podpowiedziach autouzupełniania.

## Podpolecenie {#subcommand}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

Flaga `--lemma` może być powtarzana i używa `:::` jako separatora
wieloskładnikowego (wybranego tak, aby uniknąć kolizji z identyfikatorami,
typami oraz typowymi metaznakami powłoki):

```text
--lemma name:::signature[:::lineage]

  name      — stabilny identyfikator (nazwa wskazywana przez `apply name`)
  signature — czytelnie sformatowana reprezentacja typu / zdania
  lineage   — znacznik pochodzenia; domyślnie "corpus", jeśli pominięty
```

Przykład:

```bash
$ verum proof-draft \
    --theorem thm \
    --goal "forall x. x > 0 -> succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core" \
    --max 5
Goal: forall x. x > 0 -> succ(x) > 0
Theorem: thm
Suggestions (5):

  1. [1.00 | lemma] apply succ_pos;
     ↪ lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0
  2. [0.60 | navigation] intro h;
     ↪ goal is a Π-type / implication — introduce the hypothesis as `h`
  3. [0.20 | tactic] apply auto;
     ↪ automated formal verification + tactic-registry search (verify=formal)
  4. [0.18 | tactic] apply lia;
     ↪ linear-integer-arithmetic decision procedure (kernel-checkable witness)
  5. [0.16 | tactic] apply decide;
     ↪ boolean-tautology truth-table decision (kernel-checkable witness)
```

`--max` skraca uszeregowaną listę (domyślnie 5). `--format json`
emituje ustrukturyzowany ładunek odpowiedni do integracji z IDE:

```json
{
  "schema_version": 1,
  "theorem": "thm",
  "goal": "forall x. x > 0 -> succ(x) > 0",
  "suggestion_count": 5,
  "suggestions": [
    { "snippet": "apply succ_pos;", "rationale": "lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0", "score": 1.0000, "category": "lemma" },
    { "snippet": "intro h;", "rationale": "goal is a Π-type / implication — introduce the hypothesis as `h`", "score": 0.6000, "category": "navigation" },
    { "snippet": "apply auto;", "rationale": "automated formal verification + tactic-registry search (verify=formal)", "score": 0.2000, "category": "tactic" },
    { "snippet": "apply lia;", "rationale": "linear-integer-arithmetic decision procedure (kernel-checkable witness)", "score": 0.1800, "category": "tactic" },
    { "snippet": "apply decide;", "rationale": "boolean-tautology truth-table decision (kernel-checkable witness)", "score": 0.1600, "category": "tactic" }
  ]
}
```

## Kontrakt rankingowy {#ranking-contract}

Domyślny silnik kieruje się trzema regułami:

1. **Bezpośrednia unifikacja wygrywa.** Lemat, którego konkluzja
   strukturalnie pasuje do celu, otrzymuje ocenę 1.0 i trafia na
   pierwsze miejsce.
2. **Cele w kształcie Π proponują `intro`.** Gdy celem jest kwantyfikator
   lub implikacja, silnik wysuwa na pierwszy plan odpowiedni krok
   nawigacyjny (`intro h`, `witness e` itd.) z oceną ≥ 0.6.
3. **Zawsze dostępne sugestie awaryjne.** Nawet gdy nie istnieje żadne
   bezpośrednie dopasowanie, silnik emituje awaryjne taktyki
   (`apply auto;` z oceną 0.20, `apply lia;` z 0.18 oraz `apply decide;`
   z 0.16), aby użytkownik nigdy nie został z pustą listą.

Sugestie o zerowej ocenie są odfiltrowywane: lematy, których sygnatury
nie dzielą z celem żadnych elementów strukturalnych, są odrzucane (brak
szumu w rodzaju `apply unrelated_lemma;`).

## Kontrakt walidacji — `verum proof-draft` {#validation-contract}

Obsługa polecenia waliduje dane wejściowe na wstępie i zwraca
praktyczne komunikaty błędów:

| Reguła | Komunikat błędu |
|---|---|
| `--theorem` pusty | `--theorem must be non-empty` |
| `--goal` pusty | `--goal must be non-empty` |
| `--max 0` | `--max must be > 0` |
| `--format` inny niż `plain` / `json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` źle sformułowany (brak `:::`) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` pusty składnik `name` | `--lemma name component must be non-empty` |
| `--lemma` pusty składnik `signature` | `--lemma signature component must be non-empty` |

Każda z tych reguł kończy działanie niezerowym kodem wyjścia, dzięki
czemu potoki CI mogą polegać na tym kontrakcie.

## Typowa integracja z IDE {#typical-ide-integration}

Prosta pętla powłoki wywoływana z zaczepu „pokaż sugestie” w dowolnym
edytorze:

```bash
verum proof-draft \
  --theorem "$THEOREM" \
  --goal "$FOCUSED_GOAL" \
  --lemma "$LEMMA1:::$SIG1:::$LINEAGE1" \
  --lemma "$LEMMA2:::$SIG2:::$LINEAGE2" \
  --format json \
| jq -r '.suggestions[] | "\(.score)\t\(.snippet)"'
```

Buforowanie po stronie IDE leży po stronie konsumenta; samo CLI jest
bezstanowe.

## Korzystanie z sugestii w dowodach {#using-suggestions-in-your-proofs}

Gdy IDE zwraca uszeregowaną listę, naturalny przepływ pracy polega na
zastosowaniu najlepszej sugestii w otwartym ciele dowodu i powtórzeniu
kroku:

```verum
@verify(formal)
theorem succ_strictly_positive(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        // sugestia #1: apply succ_pos;
        apply succ_pos
    };
```

Jeśli sugestia #1 nie zamyka celu, pamiętaj, że silnik działał na
**pierwotnym** stanie — wywołaj ponownie `verum proof-draft` dla nowego
celu wyprodukowanego przez częściowy dowód. Większość integracji z IDE
odświeża się automatycznie po każdym naciśnięciu klawisza.

## Komponowanie własnych silników sugestii {#composing-custom-suggestion-engines}

CLI `verum proof-draft` uruchamia `DefaultSuggestionEngine`. Integracje
biblioteczne i wtyczki IDE mogą implementować oraz komponować dodatkowe
backendy `verum_verification::proof_drafting::SuggestionEngine` — takie
jak adapter propozycji czy rozmyte dopasowywanie w rejestrze — łącząc
i ponownie szeregując ich listy `Suggestion` według oceny przed
przedstawieniem ich użytkownikowi.

## Odsyłacze {#cross-references}

- **[Katalog taktyk](/pl/docs/tooling/tactic-catalogue)** — bazowa
  powierzchnia kombinatorów, z której budowana jest każda sugestia.
- **[Naprawa dowodów](/pl/docs/tooling/proof-repair)** — gdy cel
  *zakończył się niepowodzeniem*, poproś silnik naprawczy o uszeregowane,
  ustrukturyzowane poprawki.
- **[Weryfikacja → DSL taktyk](/pl/docs/verification/tactic-dsl)** —
  składnia skryptów dowodowych, do której kompilują się sugestie.
- **[Weryfikacja → dowody](/pl/docs/verification/proofs)** — pełna
  gramatyka ciała dowodu oraz model wykonania.
