---
sidebar_position: 9
title: "Eksport dowodów"
description: "Obsługiwane formaty eksportu, odrzucanie zewnętrznych celów dowodowych, ścieżki wyjściowe, pliki poboczne proweniencji oraz wymagania przyjmowania dla verum export."
locale: "pl"
canonicalId: "verification/proof-export"
canonicalSha256: "681cae3cb141cef7"
slug: "/pl/docs/verification/proof-export"
---

# Eksport dowodów {#proof-export}

`verum export` (oraz jego alias `verum export-proofs`) udostępnia dwa
włączone cele eksportu — **wersjonowane typowane IR** (`typed-ir`) oraz
**składnię funkcjonalną OWL 2** (`owl2-fs`) — natomiast **odrzuca**
zewnętrzne cele dowodowe (`lean`, `coq`, `dedukti`, `agda` i `metamath`)
w trybie fail-closed przed odnalezieniem lub utworzeniem jakichkolwiek
plików wyjściowych.

:::warning{title="Zewnętrzne cele dowodowe są odrzucane przed operacjami I/O na plikach"}
Eksporter projektu nie zachowuje jeszcze dokładnego typowanego
twierdzenia źródłowego aż po zewnętrzne renderery asystentów dowodzenia.
Wypisanie `axiom name : Prop`, `sorry`, `Admitted`, `postulate` lub
`$= ? $.` nie ustanowiłoby twierdzenia źródłowego, a cytat źródła ani
plik poboczny proweniencji nie są w stanie naprawić brakującego tłumaczenia.
Zażądanie `lean`, `coq`, `dedukti`, `agda` lub `metamath` kończy działanie
kodem wyjścia `106` (`FeatureNotImplemented`) i pozostawia dowolne
istniejące wyjście wybrane przez użytkownika nietknięte.
:::

## Szybki start {#quick-start}

Zweryfikuj lokalnie proste twierdzenie arytmetyczne przed wyeksportowaniem jego typowanego IR dowodowego za pomocą `verum export --to typed-ir` (lub aliasu `verum export-proofs`):

```verum
/// Clean arithmetic theorem whose typed IR exports via `verum export --to typed-ir`.
theorem shift_preserves_order(x: Int, y: Int, k: Int)
    requires x <= y && x >= -10000 && y <= 10000 && k >= -10000 && k <= 10000
    ensures x + k <= y + k
{
    proof by auto
}

fn main() {
    let x = 10;
    let y = 25;
    let k = 7;
    assert(x + k <= y + k);
    print(f"proof-export verified: {x + k} <= {y + k}");
}
```

## Składnia polecenia {#command-synopsis}

Zarówno `verum export`, jak i `verum export-proofs` kierują wywołanie do
tej samej implementacji w `crates/verum_cli/src/commands/export.rs`:

```bash
verum export --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
verum export-proofs --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
```

| Flaga / Argument | Wymagany | Zachowanie |
|---|---|---|
| `--to <FORMAT>` | Tak | Wybiera format docelowy (zobacz tabelę celów poniżej). |
| `[FILE]` | Tylko dla `typed-ir` | Pojedynczy plik źródłowy `.vr` do sprawdzenia typów i eksportu. Nieużywany przez `owl2-fs`, który przechodzi projekt zakorzeniony w `Verum.toml`. |
| `-o`, `--output <PATH>` | Nie | Ścieżka pliku docelowego. Domyślnie `<source>.vtir` dla `typed-ir` oraz `certificates/owl2-fs/export.ofn` dla `owl2-fs`. Katalogi nadrzędne są tworzone automatycznie. |
| `--with-provenance` | Nie | Dla `owl2-fs` zapisuje plik poboczny atrybucji w `<output>.provenance.json`. Ignorowany przez `typed-ir`. Nie odblokowuje odrzuconych zewnętrznych celów dowodowych i nie niesie autorytetu dowodowego. |

## Formaty docelowe {#target-formats}

| Cel (`--to`) | Akceptowane aliasy | Rozszerzenie | Status | Domyślna ścieżka wyjściowa | Zachowanie wyjścia |
|---|---|---|---|---|---|
| `typed-ir` | `typed_ir`, `vtir` | `.vtir` | Włączony | `<source>.vtir` | `0` po sprawdzonym eksporcie; niezerowy kod, jeśli sprawdzanie typów zawiedzie lub pominięto `<FILE>` |
| `owl2-fs` | `owl2_fs`, `ofn` | `.ofn` | Włączony | `certificates/owl2-fs/export.ofn` | `0` po eksporcie; niezerowy kod, jeśli nie znaleziono manifestu lub operacja I/O na plikach zawiedzie |
| `lean` | `lean4` | `.lean` | Odrzucany | Brak zapisu | `106` (`FeatureNotImplemented`) |
| `coq` | `v` | `.v` | Odrzucany | Brak zapisu | `106` (`FeatureNotImplemented`) |
| `dedukti` | `dk` | `.dk` | Odrzucany | Brak zapisu | `106` (`FeatureNotImplemented`) |
| `agda` | — | `.agda` | Odrzucany | Brak zapisu | `106` (`FeatureNotImplemented`) |
| `metamath` | `mm` | `.mm` | Odrzucany | Brak zapisu | `106` (`FeatureNotImplemented`) |

Każda nierozpoznana nazwa formatu (na przykład `isabelle`) jest
odrzucana podczas parsowania argumentów z diagnostyką nieprawidłowego
argumentu i kodem wyjścia `1`.

## Eksportowanie typowanego IR (`--to typed-ir`) {#exporting-typed-ir-to-typed-ir}

`typed-ir` emituje kanoniczną, wersjonowaną, samoopisującą serializację
JSON pojedynczego sprawdzonego modułu Verum (`verum_compiler::typed_export`,
schemat `verum-typed-ir` w wersji `2.0.0`) po sprawdzaniu typów w
front-endzie i przed obniżeniem do bajtkodu lub kodu natywnego.

```bash
# Domyślne wyjście: src/main.vtir
verum export --to typed-ir src/main.vr

# Jawna ścieżka wyjściowa
verum export --to typed-ir src/main.vr -o build/main.vtir
```

### Kontrakt i kanoniczne bajty {#contract-and-canonical-bytes}

1. **Sprawdzenie przed eksportem.** Front-end uruchamia pełne parsowanie,
   rejestrację oraz wnioskowanie o typach (`check_only`) przed
   zbudowaniem artefaktu. Plik z jakimkolwiek błędem typu jest odrzucany
   i nie zapisuje żadnego pliku `.vtir`.
2. **Jawna granica schematu.** Typy przewodowe są konwertowane jawnie,
   zamiast być serializowane bezpośrednio z wewnętrznych struktur AST.
3. **Determinizm bajtowy.** Mapy używają posortowanych kluczy, deklaracje
   są sortowane po nazwie, zagnieżdżone elementy zachowują kolejność
   źródłową, a wyjście to sformatowany JSON z końcowym znakiem nowej
   linii. Do pliku nie trafiają żadne znaczniki czasu, bezwzględne ścieżki
   systemu plików ani wartości środowiska.
4. **Ustrukturyzowane wyrażenia z bezstratnym awaryjnym zapisem.**
   Kontrakty (`requires`, `ensures`, `decreases`), atrybuty i ciała są
   emitowane strukturalnie tam, gdzie są objęte, a dla nieobjętych form
   przechodzą na jawny węzeł `Opaque { source }` wyrenderowany przez
   kanoniczny pretty printer.
5. **Dosłowne atrybuty.** Atrybuty są zachowywane wraz z ich nazwami i
   argumentami wyrenderowanymi ze źródła, aby zewnętrzne backendy mogły
   na nich bazować.

Reprezentatywna koperta najwyższego poziomu:

```json
{
  "schema": "verum-typed-ir",
  "version": "2.0.0",
  "module": {
    "name": "app.billing",
    "types": [],
    "functions": []
  }
}
```

## Eksportowanie ontologii OWL 2 (`--to owl2-fs`) {#exporting-owl-2-ontologies-to-owl2-fs}

`owl2-fs` przechodzi wszystkie pliki `.vr` w katalogu bieżącego manifestu
projektu (pomijając ukryte katalogi, `target/` i `node_modules/`), buduje
kanoniczny `Owl2Graph` współdzielony z `verum audit --owl2-classify` i
zapisuje dokument W3C OWL 2 Functional-Style Syntax `.ofn` posortowany
pod kątem deterministycznych różnic w CI.

```bash
# Domyślne wyjście: certificates/owl2-fs/export.ofn
verum export --to owl2-fs

# Własna ścieżka wyjściowa wraz z plikiem pobocznym proweniencji (build/domain.ofn.provenance.json)
verum export --to owl2-fs -o build/domain.ofn --with-provenance
```

Zobacz [Integrację z OWL 2](./owl2.md#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs),
aby poznać dokładne mapowanie atrybutów na aksjomaty, reguły bazowego IRI
oraz dwukierunkowy przepływ pracy z `verum import --from owl2-fs`.

### Plik poboczny proweniencji (`--with-provenance`) {#provenance-sidecar-with-provenance}

Gdy `--with-provenance` zostanie przekazane razem z `--to owl2-fs`,
Verum zapisuje `<output>.provenance.json` obok pliku `.ofn`.
Każdy wpis rejestruje atrybucję deklaracji
odkrytą podczas przejścia po projekcie:

```json
{
  "schema_version": 1,
  "target_format": "owl2-fs",
  "declaration_count": 1,
  "declarations": [
    {
      "name": "person_is_animal",
      "kind": "theorem",
      "source_file": "src/ontology.vr",
      "framework_name": "owl2_fs",
      "framework_citation": "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf",
      "discharge_strategy": "statement_only",
      "obligation_hash": null,
      "proof_term": null
    }
  ]
}
```

Plik towarzyszący obejmuje aksjomaty, twierdzenia, lematy i wnioski zadeklarowane na najwyższym poziomie w znalezionych plikach źródłowych. Przy włączonej opcji `--with-provenance` błąd przeglądania plików lub analizy składniowej, niepoprawny format znacznika `@framework` w którejkolwiek z tych deklaracji albo niejednoznaczny zakres kodu źródłowego przerywa eksport przed zapisaniem któregokolwiek z dwóch plików wyjściowych.

| Pole pliku pobocznego | Znaczenie |
|---|---|
| `schema_version` | Jeśli choć jedna deklaracja ma kilka znaczników `@framework`, cały plik ma wersję `2`. W przeciwnym razie ma wersję `1`. |
| `target_format` | Kanoniczny napis celu (`"owl2-fs"`). |
| `declaration_count` | Liczba zebranych deklaracji `axiom`, `theorem`, `lemma` i `corollary`. |
| `declarations[].name`, `kind`, `source_file` | Zadeklarowany identyfikator, rodzaj słowa kluczowego oraz ścieżka względna wobec manifestu. |
| `declarations[].framework_name`, `framework_citation` | Oba pola opisują pojedynczy znacznik. Gdy znaczników jest więcej lub nie ma żadnego, oba pola mają wartość `null`. |
| `declarations[].frameworks` | Tylko w wersji `2`. Każda deklaracja zawiera pary `{name, citation}` w kolejności występowania w kodzie, także powtórzenia i nieznane nazwy. Bez znaczników lista jest pusta (`[]`). |
| `declarations[].discharge_strategy` | Zawsze `"statement_only"` — wskazuje metadane atrybucji bez obniżonego termu dowodowego. |
| `declarations[].obligation_hash`, `proof_term` | Pola zarezerwowane (`null`); proweniencja nie certyfikuje ani nie odtwarza dowodów. |

## Odrzucanie zewnętrznych celów dowodowych {#refusal-of-foreign-proof-targets}

Wywołanie `verum export` lub `verum export-proofs` z `lean`, `coq`,
`dedukti`, `agda` lub `metamath` kończy się natychmiastowym błędem przed
skanowaniem plików projektu lub modyfikacją systemu plików:

```bash
$ verum export --to lean -o existing.lean
'source-faithful lean proof certificate export' is not yet implemented (planned for unassigned)
  workaround: The legacy renderer does not preserve the exact source statement. No output was written. Use the explicit verum-source-pi-id/1 source replay profile for supported native judgments.
$ echo $?
106
```

Powtórzenie polecenia nigdy nie nadpisuje istniejącego artefaktu i nigdy
nie zastępuje go przyjętym szkieletem. Wszelkie historyczne szkielety
przechowywane gdzie indziej pozostają niezweryfikowanymi danymi
migracyjnymi, a nie certyfikatami dowodowymi.

## Odrębne artefakty {#distinct-artifacts}

| Artefakt | Znaczenie |
|---|---|
| Osąd `verum-native/1` | Dokładne natywne zdanie i certyfikat odtwarzane przez przenośny weryfikator |
| Osąd `verum-native-funext/1` | Natywne odtwarzanie przy jawnie wybranej ekstensjonalności funkcji zależnych |
| Nośnik `verum-source-pi-id/1` | Rzeczywiste źródło wraz z wybraną deklaracją, opracowane w jawnym profilu logicznym |
| Nośnik `verum-source-finite/1` | Rzeczywiste ciało skończonej funkcji i kontrakty, opracowane do natywnego osądu dla wszystkich wejść |
| `.vproof` | Minimalny domknięty certyfikat akceptowany przez `verum check-proof` na mocy własnego kontraktu wejściowego |
| `SmtCertificate` | Niezaufana koperta solvera przenosząca nieprzejrzyste bajty śladu i skrót zobowiązania; odrzucana przez `replay_smt_cert` z `UnsupportedSmtCertificate` |
| Typed IR (`.vtir`) | Kanoniczna reprezentacja sprawdzonego programu (`verum-typed-ir` v`2.0.0`), nie dowód twierdzenia w zewnętrznym systemie |
| Wyjście OWL 2 (`.ofn`) | Reprezentacja ontologii wyemitowana z atrybutów `@owl2_*`, nie dowód kontraktów źródłowych |
| Plik poboczny proweniencji (`.provenance.json`) | Metadane atrybucji źródła i `@framework(...)`, nie certyfikat twierdzenia |

## Zachowane zewnętrzne renderery a włączone ścieżki przyjmowania {#retained-foreign-renderers-vs-enabled-admission-paths}

Zachowane w bazie kodu wewnętrzne renderery zewnętrzne są komponentami
implementacyjnymi sprawdzanymi przez kontrole regresyjne renderowania, a
nie włączonymi ścieżkami przyjmowania dowodów w projekcie. Obsługiwane
aplikacje zachowują każdy jawny argument, a renderery odrzucają pośrednie
zdania, wiązania zakresowe lub instancjacje generyczne, których nie
potrafią wiernie przetłumaczyć, zamiast pomijać te kroki, by dowieść
jedynie końcowej konkluzji.

Same sprawdzenia formatowania nie ustanawiają akceptacji przez
weryfikator docelowy. Ukierunkowana niezależna kontrola w Leanie sprawdza
faktycznie wyrenderowaną aplikację i odrzuca tę samą aplikację ze
zmienionym argumentem, bez roszczenia ogólnej poprawności tłumaczenia.

Do sprawdzania źródłowego i natywnego używaj
[profilu systemu wiedzy](./knowledge-systems.md) lub jawnego
[profilu skończonych funkcji źródłowych](../tooling/native-proof-replay.md#finite-source-function-contracts).

## Warunki włączenia celu dowodowego {#conditions-for-enabling-a-proof-target}

Włączenie zewnętrznego celu dowodowego jako eksportera certyfikatów
projektu wymaga spełnienia wszystkich poniższych warunków:

1. **Pełne zachowanie twierdzenia.** Wiązania, poziomy uniwersów, typy
   zależne, przesłanki, definicje oraz dopuszczone aksjomaty muszą
   tłumaczyć się wiernie bez spłaszczania zdań do gołych symboli
   zastępczych `Prop`.
2. **Zamieszkane termy dowodowe.** Term dowodowy musi zamieszkiwać swoje
   przetłumaczone zdanie; samo zdanie nie jest własnym dowodem.
3. **Odtwarzanie w weryfikatorze docelowym.** Weryfikator docelowy musi
   odtworzyć wyemitowany term bez żadnego nieujawnionego założenia ani
   dopuszczonej luki.
4. **Zachowana proweniencja i wyniki.** Tożsamości źródła, tożsamości
   celu oraz wyniki weryfikatora muszą zostać zapisane obok certyfikatu.

Zachowanie dowodu jest własnością słabszą niż konserwatywność, wierność
czy równoważność podstaw. Każda silniejsza własność metateoretyczna
wymaga własnego dowodu; etykieta ramy nie może ustanowić żadnej z nich.

## Implementacja i powiązana dokumentacja {#implementation-and-related-documentation}

- Bramka przyjmowania eksportu projektu:
  [`crates/verum_cli/src/commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs)
- Serializator Typed-IR:
  [`crates/verum_compiler/src/typed_export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/typed_export.rs)
- Niezależny elaborator źródłowy:
  [`crates/verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof)
- [Przebieg pracy weryfikacji CLI](./cli-workflow.md): kody wyjścia
  (`101`, `105`, `106`) i kontrakty poleceń.
- [Profil systemów wiedzy](./knowledge-systems.md): odtwarzalne
  odtwarzanie natywne i powiązane ze źródłem.
- [Integracja z OWL 2](./owl2.md): przepływ pracy eksportu i importu
  Functional-Style Syntax.
