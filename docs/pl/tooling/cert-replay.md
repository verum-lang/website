---
sidebar_position: 20
title: "Inspekcja certyfikatów SMT"
description: "Dokumentacja Verum: Inspekcja certyfikatów SMT — formaty, potok odtwarzania strukturalnego, backendy, schemat JSON oraz granice autorytetu."
locale: "pl"
canonicalId: "tooling/cert-replay"
canonicalSha256: "0fb3e89e3555fa2e"
slug: "/pl/docs/tooling/cert-replay"
---

# `verum cert-replay` — Inspekcja certyfikatów SMT {#verum-cert-replay-smt-certificate-inspection}

`verum cert-replay` przeprowadza inspekcję kopert certyfikatów SMT (`SmtCertificate`),
uruchamia wbudowany w Verum strukturalny sprawdzacz (`kernel_only`) oraz zbiera
werdykty odtwarzania dla poszczególnych rozpoznanych gniazd weryfikatorów.

Adapter `kernel_only` sprawdza integralność zawartości (skrót BLAKE3 `body_hash`),
przynależność do teorii SMT-LIB, dekompozycję kroków specyficzną dla formatu oraz
przynależność nazw reguł do kanonicznego rejestru reguł. **Nie** weryfikuje natomiast
poprawności logicznej każdego kroku wnioskowania od przesłanek do konkluzji.
Jego pomyślnym wynikiem jest więc `StructuralOnly`, nigdy `Accepted`.

Certyfikat może zawierać fałszywą konkluzję zestawioną ze świeżo obliczonym,
pasującym skrótem BLAKE3. Podobnie rozpoznanie nazwy reguły, takiej jak `refl`,
nie dowodzi, że oba termy w konkluzji tego kroku są sobie równe. Sprawdzenie
integralności oraz pokrycia nazw reguł stanowi przydatną diagnostykę do
wykrywania uszkodzonych lub źle sformułowanych wyjść solvera, lecz żadne z
nich nie usuwa solvera SMT z zaufanej bazy obliczeniowej.

W przypadku natywnych termów dowodowych sprawdzanych pod kątem dokładnych
twierdzeń przez zaufane natywne narzędzia sprawdzające Verum należy użyć
[odtwarzania dowodów natywnych](./native-proof-replay.md).

## Szybki start {#quick-start}

Zamodeluj werdykt koperty `StructuralOnly` względem `Rejected` zwracany przez `verum cert-replay` przed wywołaniem zewnętrznych backendów odtwarzania:

```verum
type ReplayStatus is StructuralOnly | Accepted | Rejected(Text);

type CertificateEnvelope is {
    format: Text,
    theory: Text,
    conclusion: Text,
    body_hash_hex: Text,
};

fn inspect_structural(env: &CertificateEnvelope) -> ReplayStatus {
    if env.body_hash_hex.len() != 64 {
        return ReplayStatus.Rejected("invalid BLAKE3 hex digest length");
    }
    if env.conclusion.is_empty() {
        return ReplayStatus.Rejected("empty conclusion");
    }
    ReplayStatus.StructuralOnly
}

fn main() {
    let env = CertificateEnvelope {
        format: "alethe",
        theory: "QF_LIA",
        conclusion: "(= (+ x 0) x)",
        body_hash_hex: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    };
    let status = inspect_structural(&env);
    assert(status is ReplayStatus.StructuralOnly);
    print(f"cert-replay format={env.format} theory={env.theory} status=StructuralOnly");
}
```

## Dokumentacja podpoleceń {#subcommand-reference}

```bash
verum cert-replay replay      --backend <BACKEND> \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--output plain|json|markdown]

verum cert-replay cross-check [--backend <BACKEND>]... \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--require-consensus] \
                              [--output plain|json|markdown]

verum cert-replay formats     [--output plain|json|markdown]
verum cert-replay backends    [--output plain|json|markdown]
```

### Tryby wejścia (`--cert` kontra flagi wbudowane) {#input-modes-cert-vs-inline-flags}

Zarówno `replay`, jak i `cross-check` przyjmują certyfikat na jeden z dwóch
wzajemnie wykluczających się sposobów:

- **Wejście z pliku (`--cert <FILE>`)**: odczytuje z dysku zserializowany w JSON
  obiekt `SmtCertificate` i porównuje zapisane pole `body_hash` ze skrótem
  BLAKE3 pola `body`. Preferowane dla utrwalonych certyfikatów i wykrywania
  manipulacji.
- **Wejście w wierszu poleceń (`--format`, `--theory`, `--conclusion`, `--body`)**:
  konstruuje `SmtCertificate` w pamięci i automatycznie oblicza `body_hash` z
  `--body`. Każda z flag `--format`, `--theory`, `--conclusion` oraz `--body`
  musi zostać podana i niepusta.

Gdy przekazano `--cert`, flagi w wierszu poleceń są ignorowane.

### Opcje wspólne {#common-options}

| Flaga | Domyślnie | Znaczenie |
| --- | --- | --- |
| `--backend <BACKEND>` | *(wymagana w `replay`; opcjonalna i powtarzalna w `cross-check`)* | Gniazdo backendu do wywołania. W `cross-check` pominięcie `--backend` uruchamia wszystkie zewnętrzne gniazda backendów obok zawsze aktywnego punktu bazowego `kernel_only`. |
| `--cert <FILE>` | — | Ścieżka do pliku JSON `SmtCertificate` (na przykład `proof.cert.json`). |
| `--format <FMT>` | `""` | Znacznik formatu certyfikatu w wierszu poleceń (wymagany przy pominięciu `--cert`). |
| `--theory <TH>` | `""` | Nazwa teorii SMT-LIB w wierszu poleceń (wymagana przy pominięciu `--cert`). |
| `--conclusion <C>` | `""` | Ciąg konkluzji w kształcie twierdzenia w wierszu poleceń (wymagany przy pominięciu `--cert`). |
| `--body <BODY>` | `""` | Surowy tekst ciała certyfikatu w wierszu poleceń (wymagany przy pominięciu `--cert`). |
| `--require-consensus` | `false` | W `cross-check` dodatkowo wymaga, aby każdy backend o statusie innym niż `ToolMissing` zwrócił `Accepted`. |
| `--output <FMT>` | `plain` | Format raportu: `plain`, `json` lub `markdown`. |

## Schemat JSON certyfikatu (`proof.cert.json`) {#certificate-json-schema-proof-cert-json}

Pliki przekazywane do `--cert` deserializują się bezpośrednio do
`verum_verification::cert_replay::SmtCertificate`:

| Pole | Typ | Wymagane | Opis |
| --- | --- | --- | --- |
| `format` | string | tak | Kanoniczny identyfikator formatu `snake_case` (zob. `verum cert-replay formats`). |
| `theory` | string | tak | Zadeklarowany znacznik teorii SMT-LIB (walidowany względem 20-elementowej białej listy `KNOWN_THEORIES`). |
| `conclusion` | string | tak | Konkluzja w kształcie twierdzenia deklarowana przez certyfikat (musi być niepusta). |
| `body` | string | tak | Surowy ładunek śladu dowodu specyficzny dla formatu (musi być niepusty). |
| `body_hash` | string | tak | 64-znakowy szesnastkowy (małe litery) skrót BLAKE3 pola `body`. Sprawdzany przez `kernel_only` w celu wykrycia modyfikacji po emisji. |
| `source_solver` | string \| `null` | nie | Opcjonalny dowolny ciąg pochodzenia identyfikujący źródłową kompilację weryfikatora. |

Przykładowy `proof.cert.json` używający niezależnego od backendu formatu
`verum_canonical`:

```json
{
  "format": "verum_canonical",
  "theory": "QF_LIA",
  "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
  "body": "step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)",
  "body_hash": "<64-hex-char blake3 digest of body>",
  "source_solver": "verum-smt"
}
```

## Obsługiwane formaty certyfikatów (`verum cert-replay formats`) {#supported-certificate-formats-verum-cert-replay-formats}

`verum cert-replay formats` wylicza **6** formatów certyfikatów rozpoznawanych
przez dekompozytor strukturalny: cztery formaty śladów neutralne względem
backendu lub między-solverowe oraz dwa natywne formaty dowodów dla głównego i
drugorzędnego backendu SMT.

| Format / alias | Składnia śladu parsowana przez `decompose_cert` | Składnia komentarzy |
| --- | --- | --- |
| `verum_canonical` (aliasy: `canonical`, `verum`) | Zorientowana wierszowo: `step <id> <rule> [<premise>...] : <conclusion>` | `;` do końca wiersza |
| `alethe` | Formy w nawiasach: `(assume <id> <expr>)`, `(step <id> (cl <conclusion>) :rule <rule> :premises (<p>*))`, `(anchor ...)` | `;` do końca wiersza |
| `lfsc_pattern` (alias: `lfsc`) | Zagnieżdżone S-wyrażenia, których atomy głowy listy rozwiązują się w kanonicznym rejestrze reguł | `;` do końca wiersza |
| `open_smt` (aliasy: `opensmt`, `opensmt2`) | Zorientowana wierszowo: `<id> := <rule> [<premise>...] : <conclusion>` | `;` do końca wiersza |
| `mathsat` (alias: `mathsat5`) | Zorientowana wierszowo: `<rule>(<id>; <p1>, <p2>, ...) -> <conclusion>` | `#` do końca wiersza |
| Natywny format dowodów głównego solvera | Zagnieżdżone drzewo S-wyrażeń `(rule_name <subproof>* <conclusion>)` przechodzone w głąb (depth-first) | `;` do końca wiersza |

Uruchom `verum cert-replay formats --output json`, aby sprawdzić dokładnych 6
identyfikatorów formatów zarejestrowanych w Twojej kompilacji łańcucha narzędzi:

```json
{
  "schema_version": 1,
  "count": 6,
  "formats": ["verum_canonical", "..."]
}
```

Wylistowanie formatu oznacza, że dekompozytor strukturalny potrafi sparsować
składnię jego kroków i sprawdzić nazwy jego reguł — **nie** oznacza to
semantycznego odtwarzania wnioskowań.

## Rozpoznawane backendy odtwarzania (`verum cert-replay backends`) {#recognized-replay-backends-verum-cert-replay-backends}

`verum cert-replay backends` wylicza **6** rozpoznawanych gniazd backendów:

- **`kernel_only`** (alias: `kernel`, `is_intrinsic: true`): wbudowany punkt
  bazowy inspekcji strukturalnej Verum. Uruchamiany zawsze jako pierwszy zarówno
  dla `replay`, jak i `cross-check`. Zwraca `StructuralOnly` lub `Rejected`
  (nigdy `Accepted`).
- **Zewnętrzne gniazda adapterów** (`is_intrinsic: false`): `verit`, `open_smt`
  (aliasy: `opensmt`, `opensmt2`), `mathsat` (alias: `mathsat5`) oraz główne i
  drugorzędne gniazdo solvera SMT wypisywane przez `verum cert-replay backends`.

:::warning{title="Zewnętrzne adaptery odtwarzania wnioskowań nie są zaimplementowane"}
Wybranie dowolnego zewnętrznego backendu daje wynik `ReplayVerdict::Error` z
komunikatem `certificate inference replay adapter for <backend> is not implemented`.
Zainstalowanie pliku wykonywalnego solvera w zmiennej `PATH` **nie** implementuje
adaptera. Zaślepki testowe (`MockReplayEngine`) istnieją wyłącznie w testach
jednostkowych krate i nie można ich wybrać przez CLI.
:::

Przykładowy kształt wyjścia `verum cert-replay backends --output json`:

```json
{
  "schema_version": 1,
  "count": 6,
  "backends": [
    { "name": "kernel_only", "is_intrinsic": true },
    { "name": "<external-slot>", "is_intrinsic": false }
  ]
}
```

## Etapy inspekcji strukturalnej i diagnostyka `Rejected` {#structural-inspection-stages-and-rejected-diagnostics}

Każde uruchomienie `replay` i `cross-check` wykonuje najpierw
`KernelOnlyReplayEngine` przez sześć sekwencyjnych sprawdzeń. Niepowodzenie
dowolnego sprawdzenia zwraca `ReplayVerdict::Rejected` z polem `reason`
wskazującym dany etap:

| Etap | Wykonywane sprawdzenie | Przyczyna odrzucenia (`reason`) |
| --- | --- | --- |
| 1. Obecność ciała | `body` jest niepuste | `empty body` |
| 2. Obecność konkluzji | `conclusion` jest niepuste | `empty conclusion` |
| 3. Biała lista teorii | `theory` należy do `KNOWN_THEORIES` (20 logik SMT-LIB: `QF_BV`, `QF_LIA`, `QF_LRA`, `QF_NIA`, `QF_NRA`, `QF_UF`, `QF_UFLIA`, `QF_UFLRA`, `QF_UFNIA`, `QF_UFNRA`, `LIA`, `LRA`, `NIA`, `NRA`, `UF`, `UFLIA`, `UFLRA`, `UFNIA`, `UFNRA`, `ALL`) | `unknown theory '<T>'; expected one of QF_LIA / LRA / UF / NIA / NRA / ALL etc.` |
| 4. Integralność BLAKE3 | Ponownie obliczony szesnastkowy skrót BLAKE3 pola `body` jest równy `body_hash` | `body_hash mismatch — cert was modified after its hash was computed` |
| 5. Dekompozycja kroków | `decompose_cert` parsuje `body` dla `format` na jeden lub więcej rekordów `InferenceStep` | `cert body malformed (line N): <detail>` lub `cert body decomposed to zero steps` |
| 6. Rejestr nazw reguł | Pole `rule` każdego kroku odwzorowuje się na wpis w `KERNEL_RULE_REGISTRY` (reguły rachunku zdań/rezolucji, De Morgana/ITE/XOR, równości, modus ponens/założenia, kwantyfikatory/wiązania, arytmetyka liniowa/nieliniowa, tablice, przepisywania, definicje oraz znaczniki zamykające) | `rules not in canonical kernel-rule registry: <sorted list>` |

Gdy wszystkie sześć sprawdzeń przejdzie pomyślnie, `kernel_only` emituje
`StructuralOnly` z polem `detail`:

```text
structural OK: format=<fmt>, theory=<theory>, steps=<N>, all rules registered
```

## Przykłady praktyczne {#worked-examples}

### Inspekcja strukturalna w wierszu poleceń (zwykły tekst) {#inline-structural-inspection-plain-text}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "(>= x 0) -> (>= (+ x 1) 1)" \
    --body $'step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)'
Certificate replay
  format       : verum_canonical
  theory       : QF_LIA
  conclusion   : (>= x 0) -> (>= (+ x 1) 1)
  body_hash    : <64-hex-char blake3 digest>

Kernel-only check (always runs):
  — structural inspection only; inference validity not checked
```

Polecenie wypisuje pełny raport i kończy działanie z niezerowym kodem wyjścia,
ponieważ sama inspekcja strukturalna nie ustanawia autorytetu dowodowego.

### Raport JSON (`--output json`) {#json-report-output-json}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "x == x" \
    --body "step s1 refl : x == x" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": {
    "format": "verum_canonical",
    "theory": "QF_LIA",
    "conclusion": "x == x",
    "body": "step s1 refl : x == x",
    "body_hash": "<64-hex-char blake3 digest>",
    "source_solver": null
  },
  "kernel_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  },
  "backend_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  }
}
```

### Raport Markdown (`--output markdown`) {#markdown-report-output-markdown}

```markdown
# Certificate replay

- **format** — `verum_canonical`
- **theory** — `QF_LIA`
- **conclusion** — `x == x`
- **body_hash** — `<64-hex-char blake3 digest>`

## Kernel-only check

— structural inspection only; inference validity not checked
```

### Odrzucony certyfikat (niezarejestrowana reguła) {#rejected-certificate-unregistered-rule}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "false" \
    --body "step s1 invented_rule : false" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": { "...": "..." },
  "kernel_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  },
  "backend_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  }
}
```

### Raport krzyżowy (`verum cert-replay cross-check`) {#cross-check-report-verum-cert-replay-cross-check}

```bash
$ verum cert-replay cross-check \
    --backend verit \
    --backend open_smt \
    --cert proof.cert.json \
    --output json
```

```json
{
  "schema_version": 1,
  "verdict": {
    "cert_format": "verum_canonical",
    "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
    "per_backend": [
      {
        "kind": "StructuralOnly",
        "backend": "kernel_only",
        "elapsed_ms": 0,
        "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=2, all rules registered"
      },
      {
        "kind": "Error",
        "backend": "verit",
        "message": "certificate inference replay adapter for verit is not implemented"
      },
      {
        "kind": "Error",
        "backend": "open_smt",
        "message": "certificate inference replay adapter for open_smt is not implemented"
      }
    ]
  },
  "accept_count": 0,
  "reject_count": 0,
  "missing_count": 0,
  "all_available_accept": false
}
```

## Autorytet wyników i status wyjścia {#result-authority-and-exit-status}

| Wynik | Znaczenie | Czy ustanawia autorytet dowodowy? |
| --- | --- | --- |
| `StructuralOnly` | Sprawdzono integralność, teorię, składnię i nazwy reguł; nie sprawdzono poprawności logicznej wnioskowań. | Nie |
| `Accepted` | Wybrany adapter ponownie sprawdził kroki dowodu i zaakceptował certyfikat (wymaga zaimplementowanego adaptera odtwarzania wnioskowań z jawną granicą zaufania). | Zależnie od adaptera |
| `Rejected` | Inspekcja lub odtwarzanie odrzuciło artefakt; sprawdź `reason`, aby poznać zawodzący etap. | Nie |
| `ToolMissing` | Żądany zewnętrzny plik wykonywalny odtwarzania nie był dostępny w `PATH`. | Nie |
| `Error` | Adapter odtwarzania jest niezaimplementowany lub zawiódł z powodu błędu wewnętrznego albo transportowego. | Nie |

### Kontrakt kodów wyjścia {#exit-code-contract}

- `verum cert-replay formats` i `verum cert-replay backends` kończą się kodem `0`,
  gdy flaga `--output` jest poprawna.
- `verum cert-replay replay` i `verum cert-replay cross-check` zawsze wypisują
  swój raport (`plain`, `json` lub `markdown`) przed zwróceniem statusu. Oba
  zwracają **niezerowy** kod wyjścia zawsze wtedy, gdy brakuje autorytetu
  dowodowego — w tym gdy `kernel_only` zwraca `StructuralOnly`, gdy zewnętrzny
  backend zwraca `Error` lub `ToolMissing`, albo gdy `cross-check` jest
  uruchamiane bez `--require-consensus`. Usunięcie `--require-consensus` nigdy
  nie zamienia inspekcji strukturalnej ani brakujących adapterów w sukces.

Natywna certyfikacja twierdzeń wymaga dobrze uformowanego twierdzenia, termu
dowodowego sprawdzonego względem niego, jawnych założeń oraz wiernej elaboracji
ze źródła. Certyfikacja międzyformatowa wymaga dodatkowo translacji zachowującej
twierdzenie oraz sprawdzenia przez system docelowy. Ani nazwa pliku certyfikatu,
ani pomyślne przejście inspekcji strukturalnej nie wypełniają tych zobowiązań.

## Kontrakt walidacji {#validation-contract}

| Reguła | Błąd |
| --- | --- |
| `--output` inne niż `plain` / `json` / `markdown` | `--output must be 'plain', 'json', or 'markdown', got '...'` |
| Nieznane `--format` | Błąd nieprawidłowego argumentu z listą rozpoznawanych nazw i aliasów formatów |
| Nieznane `--backend` | Błąd nieprawidłowego argumentu z listą rozpoznawanych nazw backendów |
| Puste `--theory`, `--conclusion` lub `--body` w wierszu poleceń | `--theory must be non-empty` / `--conclusion must be non-empty` / `--body must be non-empty` |
| Plik `--cert` nieczytelny lub niepoprawny JSON | Błąd I/O lub `cert file <path> must be valid SmtCertificate JSON: ...` |

## Zobacz także {#see-also}

- **[Odtwarzanie dowodów natywnych](./native-proof-replay.md)** — sądy natywne
  sprawdzane przez jądro (`verum-native/1`) oraz nośniki dowodów źródłowych.
- **[Weryfikacja → eksport dowodów](../verification/proof-export.md)** — tabela
  rozróżnień artefaktów oraz bieżące granice eksportu.
- **[Weryfikacja → zaufane jądro](../verification/trusted-kernel.md)** —
  przenośny natywny `proof_checker` oraz zaufana baza obliczeniowa.
- **[Dokumentacja CLI](./cli.md#smt-certificate-replay)** — podsumowanie CLI
  najwyższego poziomu.
