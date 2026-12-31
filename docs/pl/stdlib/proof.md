---
sidebar_position: 2
title: proof
description: "Pakiety kodu przenoszącego dowody (PCC), refleksja typów uściślających, migawki stanu początkowego kontraktów, standardowa biblioteka taktyk oraz deklaracje pomostu jądra."
status: partial
status_detail: "core.proof.pcc jest stabilne, a core.proof.{reflection, contracts_old, kernel_bridge} mają częściowe pokrycie w interpreterze (refleksyjność typów uściślających, migawka stanu początkowego ContractsSnapshot oraz analiza zobowiązań ramowych, a także aliasy nośnikowe K-Refine); core.proof.tactics pozostaje niepoddane audytowi. Kontenery dowodowe czasu wykonania przechowują artefakty i same w sobie nie ustanawiają akceptacji logicznej."
locale: "pl"
canonicalId: "stdlib/proof"
canonicalSha256: "c30f54548ef13f94"
slug: "/pl/docs/stdlib/proof"
---

# `core.proof` — Infrastruktura dowodzenia {#core-proof-proof-infrastructure}

`core.proof` znajduje się w **Ring 4 (`language-services` w `core/rings.toml`)**
i udostępnia infrastrukturę dowodową biblioteki standardowej języka Verum:
pakiety Proof-Carrying Code, refleksję typów uściślających, analizę ramową
stanu początkowego kontraktów, standardową bibliotekę taktyk oraz deklaracje
pomostu do jądra.

`core.proof` deklaruje swoje pięć podmodułów bez ich reeksportowania na poziomie
korzenia, dzięki czemu konsumenci montują wyłącznie konkretną powierzchnię,
której potrzebują (na przykład `mount core.proof.pcc.*;` lub
`mount core.proof.tactics.*;`).

:::warning{title="Kontenery i pomosty nie ustanawiają akceptacji logicznej"}
Kontenery czasu wykonania w `core.proof` przechowują artefakty dowodowe i
metadane; utworzenie `ProofBundle`, dołączenie `@verify(certified)` lub
powołanie się na deklarację `kernel_bridge` **nie** stanowi akceptacji
logicznej. Przenośny mechanizm sprawdzający dowody oraz elaborator źródeł z
zakresem leksykalnym są oddzielone od tych nośników czasu wykonania; zobacz
[profil weryfikacji](/pl/docs/verification/knowledge-systems).

Model `core.verify.kernel_v0` z tej biblioteki jest również odrębny od
natywnego mechanizmu sprawdzającego i nie należy go interpretować jako
zweryfikowanej implementacji ani dowodu poprawności (soundness) produkcyjnego
jądra.
:::

## Wybór podmodułu dowodzenia {#choosing-a-proof-submodule}

| Potrzeba | Użyj | Moduł |
| --- | --- | --- |
| Pakowanie i wyszukiwanie adresowanych treścią certyfikatów dowodów SMT w modułach VBC | `ProofBundle`, `ProofCertificate`, `GoalHash`, `empty_bundle`, `bundle_add` | `core.proof.pcc` |
| Refleksja czystych funkcji Verum do deklaracji i aksjomatów definiujących SMT-LIB | `ReflectedFunction`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` | `core.proof.reflection` |
| Śledzenie migawek stanu początkowego `old(...)` kontraktów i wyznaczanie zobowiązań ramowych | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `compute_frame_obligations` | `core.proof.contracts_old` |
| Składanie standardowych taktyk dowodowych (arytmetycznych, logicznych, strukturalnych, przepisywania, meta) | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` | `core.proof.tactics` |
| Odwoływanie się do aliasów warunków wstępnych K-Refine i typów pomostu jądra `@framework` | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, deklaracje pomostu | `core.proof.kernel_bridge` |
| Konfigurowanie poziomów/certyfikatów stopniowej weryfikacji lub logik modalnych/liniowych/separacji | [`core.verify`](./verify) lub [`core.logic`](./logic) | Pokrewne moduły weryfikacji i logiki |

## Szybki start {#quick-start}

Złóż adresowany treścią pakiet `ProofBundle`, używając `core.proof.pcc` (zweryfikowane jako **stable** w interpreterze):

```verum
mount core.proof.pcc.{
    bundle_add, bundle_lookup, bundle_size, empty_bundle,
    goal_hash, proof_certificate,
};

fn main() {
    let mut bundle = empty_bundle("0.1.0", "src/math.vr");
    let key = goal_hash("sha256:sum_nonneg");
    let cert = proof_certificate(
        "(assert (>= (+ x y) 0))",
        "verum-native",
        "cHJvb2Y=",
        3,
        "2026-01-01T00:00:00Z",
    );
    bundle = bundle_add(bundle, key, cert);
    assert_eq(bundle_size(&bundle), 1);
    assert(bundle_lookup(&bundle, "sha256:sum_nonneg").is_some());
}
```

## Mapa modułu {#module-map}

| Podmoduł | Rola | Kluczowe elementy |
|---|---|---|
| `core.proof.pcc` | Pakiety dowodów w stylu Neculi adresowane treścią | `GoalHash`, `ProofCertificate`, `BundleMetadata`, `ProofBundle`, `empty_bundle`, `bundle_add`, `bundle_lookup`, `bundle_size`, `bundle_remove`, `bundle_clear` |
| `core.proof.reflection` | Refleksja funkcji czystych do deklaracji i aksjomatów SMT-LIB | `ReflectedFunction`, `ReflectabilityVerdict`, `reflected_fn`, `try_reflected_fn`, `is_smtlib_simple_symbol`, `is_smtlib_sort_safe`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` |
| `core.proof.contracts_old` | Migawki stanu początkowego `old(...)` kontraktów i analiza ramowa | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `ContractsFrame`, `FrameAnalysis`, `compute_frame_obligations`, `analysis_is_clean` |
| `core.proof.tactics` | Standardowa biblioteka taktyk (8 podmodułów reeksportowanych przez `mount core.proof.tactics.*;`) | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` |
| `core.proof.kernel_bridge` | Aliasy warunków wstępnych K-Refine i pomosty `@framework` do funkcji wbudowanych jądra | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, 9 ścisłych pomostów sparametryzowanych, 20 pomostów bezargumentowych |

---

## Kod przenoszący dowody — `pcc.vr` {#proof-carrying-code-pcc-vr}

`core.proof.pcc` reprezentuje pakiety dowodów w stylu Neculi: moduł VBC może
przenosić certyfikaty dla celów SMT rozwiązanych podczas jego kompilacji, dzięki
czemu dalsi odbiorcy mogą ponownie zweryfikować dowody w trybie offline bez
wywoływania pełnego kompilatora.

### `GoalHash` {#goalhash}

```verum
public type GoalHash is { public digest: Text };   // deterministyczny skrót celu SMT-LIB

public fn goal_hash(digest: Text) -> GoalHash;
```

### `ProofCertificate` {#proofcertificate}

```verum
public type ProofCertificate is {
    public goal_text: Text,              // wyrenderowany cel SMT-LIB
    public solver: Text,                 // np. "verum-native", "smt", "portfolio", "manual"
    public proof_object: Text,           // term dowodowy natywny dla solvera (base64)
    public duration_ms: Int{>= 0},
    public timestamp: Text,              // ISO-8601
};

public fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int{>= 0},
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` i `ProofBundle` {#bundlemetadata-and-proofbundle}

```verum
public type BundleMetadata is {
    public compiler_version: Text,
    public source_path: Text,
    public certificate_count: Int{>= 0},
    public total_duration_ms: Int{>= 0},
};

public type ProofBundle is {
    public certificates: Map<Text, ProofCertificate>,
    public metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

Certyfikaty są przechowywane w mapie `Map<Text, ProofCertificate>` kluczowanej
skrótem celu, co zapewnia wyszukiwanie w czasie **zamortyzowanym O(1)**
(`bundle_lookup`) oraz sprawdzanie rozmiaru w czasie **O(1)** (`bundle_size`).
Statystyki bieżące znajdują się w `b.metadata`:

- `empty_bundle` inicjalizuje `certificate_count` oraz `total_duration_ms`
  wartością `0`.
- `bundle_add` jest idempotentne przy kolizji skrótu celu: zastąpienie
  istniejącego skrótu aktualizuje `total_duration_ms` o różnicę czasu trwania
  bez podwójnego zliczania `certificate_count`.
- `bundle_remove` usuwa nieaktualny wpis i zmniejsza oba liczniki, jeśli skrót
  jest obecny (w przeciwnym razie zwraca pakiet bez zmian).
- `bundle_clear` usuwa wszystkie certyfikaty i zeruje oba liczniki, zachowując
  `compiler_version` oraz `source_path`.

`GoalHash` i `ProofCertificate` implementują `PartialEq`, `Eq`, `Display` oraz
`Debug`; `GoalHash` implementuje ponadto `Hash` i `Clone`. Aby scalić dwa
pakiety, należy zwinąć `bundle_add` po wpisach mapy `certificates` drugiego
pakietu.

### Przykład {#example}

```verum
mount core.proof.pcc.{
    empty_bundle, goal_hash, proof_certificate,
    bundle_add, bundle_lookup, bundle_size,
};

fn build_bundle(proof_blob: Text) {
    let mut bundle = empty_bundle("verum", "src/main.vr");

    let cert = proof_certificate(
        "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
        "verum-native",
        proof_blob,
        3,
        "2025-01-15T20:30:00Z",
    );
    bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);
    assert_eq(bundle_size(&bundle), 1);

    match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
        Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
        Maybe.None    => print("no certificate found"),
    }
}
```

### Osadzanie w VBC {#embedding-into-vbc}

`verum_vbc` serializuje `ProofBundle` do sekcji `proof_certificates` archiwum
VBC, gdy obowiązuje `@verify(certified)`. Odbiorca może zaufać certyfikatowi
zgodnie ze swoją polityką wdrożeniową, ponownie zweryfikować go offline przez
przekazanie `cert.goal_text` oraz `cert.proof_object` do mechanizmu
sprawdzającego albo odrzucić archiwa z brakującymi lub nieprawidłowymi pakietami.

---

## Refleksja typów uściślających — `reflection.vr` {#refinement-reflection-reflection-vr}

`core.proof.reflection` udostępnia model danych oraz renderer SMT-LIB, który
pozwala czystym, totalnym i domkniętym predykatom użytkownika występować w
solverze SMT jako aksjomaty definiujące zamiast symboli nieinterpretowanych.

### `ReflectedFunction` i strażniki przed wstrzyknięciem SMT-LIB {#reflectedfunction-and-smt-lib-injection-guards}

```verum
public type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

public fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

public fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

public fn is_smtlib_simple_symbol(s: &Text) -> Bool;
public fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

Ponieważ aksjomaty poddane refleksji trafiają do każdego kolejnego zapytania
solvera, konstruktor wymusza ścisłą walidację SMT-LIB v2.6, aby zapobiec
wstrzykiwaniu klauzul:

- `parameters.len()` musi być równe `parameter_sorts.len()`.
- `name` oraz każda nazwa parametru muszą spełniać `is_smtlib_simple_symbol`
  (niepusta litera ASCII lub znak interpunkcyjny prostego symbolu SMT-LIB v2.6,
  po którym następują te same znaki oraz cyfry; symbole w cudzysłowach `|...|`
  są celowo odrzucane).
- `return_sort` oraz każdy sort parametru muszą spełniać `is_smtlib_sort_safe`
  (niepuste, maksymalnie 256 bajtów, zrównoważone nawiasy oraz brak znaków `;`,
  `|`, `"`, `\`, DEL i bajtów sterujących C0 innych niż spacja i tabulator).
- `reflected_fn` panikuje przy naruszeniu; `try_reflected_fn` zwraca
  `Maybe.None` dla niezaufanych lub zdeserializowanych danych wejściowych.

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
public type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { public reason: Text };

public fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

Funkcja przechodzi bramkę poprawności wtedy i tylko wtedy, gdy spełnione są
wszystkie trzy warunki: czystość (brak własności obliczeniowych `Mutates` /
`IO` / `Async` / `Fallible`), dowiedziona totalność oraz domknięcie (odwoływanie
się wyłącznie do własnych parametrów i symboli już poddanych refleksji).
`ReflectabilityVerdict` implementuje `PartialEq`, `Eq`, `Display` oraz `Debug`.

### Renderowanie SMT-LIB {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` emituje `(declare-fun NAME (S1 ... Sn) S)`.
- `to_smtlib_axiom` emituje
  `(assert (forall ((x1 S1) ... (xn Sn)) (= (NAME x1 ... xn) BODY)))`, albo
  `(assert (= (NAME) BODY))` dla funkcji zeroargumentowych — pozostając w
  fragmentach pierwszego rzędu bez potrzeby używania `define-fun-rec`.

### Przykład {#example-1}

```verum
mount core.proof.reflection.{
    ReflectabilityVerdict, is_reflectable, try_reflected_fn,
    to_smtlib_axiom,
};

fn reflect_double() {
    let verdict = is_reflectable("double", true, true, true);
    assert(verdict is ReflectabilityVerdict.Reflectable);

    if let Maybe.Some(r) = try_reflected_fn(
        "double",
        ["n"],
        "(* 2 n)",
        "Int",
        ["Int"],
    ) {
        let smt_axiom = to_smtlib_axiom(r);
        print(smt_axiom);
    }
}
```

---

## Migawki stanu początkowego kontraktów — `contracts_old.vr` {#pre-state-contract-snapshots-contractsold-vr}

`core.proof.contracts_old` dostarcza struktury danych biblioteki standardowej
oraz mechanizm sprawdzania analizy ramowej dla warunków końcowych porównujących
stan po wykonaniu ze stanem sprzed wykonania za pomocą `old(expr)` (podobnie jak
w Eiffel, JML, Dafny i SPARK).

:::note{title="Dlaczego moduł nazywa się contracts_old"}
Przyrostek `_old` odnosi się do **operatora migawki stanu początkowego
`old(expr)`** w warunkach końcowych funkcji — **nie** oznacza przestarzałości.
Moduł ten jest aktualny i stanowi fundament dla mutujących funkcji, których
klauzule `ensures` odwołują się do wartości sprzed wywołania.
:::

### Typy i operacje {#types-and-operations}

Migawki są oparte na `Map<Text, Text>`, a warunki końcowe oraz ramki na
`Set<Text>`, dzięki czemu wyszukiwania i sprawdzanie przynależności działają
w czasie **zamortyzowanym O(1)**, a analiza ramowa w czasie
**O(|old_refs| + |modifies|)**.

| Typ | Konstruktory i funkcje | Semantyka |
|---|---|---|
| `ContractsSnapshot` | `snapshot_empty()`, `snapshot_record(s, loc, value)`, `snapshot_lookup(&s, loc) -> Maybe<Text>`, `snapshot_size(&s) -> Int` | Mapa stanu początkowego kluczowana nazwą lokalizacji; wygrywa ostatni zapis; `Maybe.None` (nieśledzona) różni się od `Maybe.Some("")` (śledzony pusty łańcuch) |
| `OldExpr` | `OldExpr { location: Text }`, `old_expr(location: Text) -> OldExpr` | Abstrakcyjna referencja do lokalizacji uchwyconej przez `old(...)` |
| `Postcondition` | `Postcondition { old_refs: Set<Text>, mentions_post: Set<Text> }`, `postcondition_empty()`, `postcondition_with_old(p, loc)`, `postcondition_with_post(p, loc)` | Śledzi lokalizacje odczytywane przez `old(...)` oraz lokalizacje ograniczane w stanie końcowym |
| `ContractsFrame` | `ContractsFrame { modifies: Set<Text> }`, `frame_empty()`, `frame_with(f, loc)`, `frame_contains(&f, loc) -> Bool` | Deklaruje zbiór lokalizacji, które funkcja ma prawo modyfikować |
| `FrameAnalysis` | `compute_frame_obligations(p: &Postcondition, f: &ContractsFrame) -> FrameAnalysis`, `analysis_is_clean(a: &FrameAnalysis) -> Bool` | Zgłasza `locations_to_snapshot`, `unconstrained_modifications` (zmodyfikowane w ramce, ale nigdy nieodniesione przez `old(...)`) oraz `redundant_old_refs` (odniesione przez `old(...)` poza ramką, a więc tautologicznie równe stanowi końcowemu) |

### Przykład: sprawdzanie zobowiązań ramowych dla kontraktu mutującego {#example-checking-frame-obligations-for-a-mutating-contract}

```verum
mount core.proof.contracts_old.{
    snapshot_empty, snapshot_record, snapshot_lookup,
    postcondition_empty, postcondition_with_old, postcondition_with_post,
    frame_empty, frame_with,
    compute_frame_obligations, analysis_is_clean,
};

fn check_increment_contract() {
    // Modeluje: fn increment(&mut self) ensures self.count == old(self.count) + 1
    let mut snap = snapshot_empty();
    snap = snapshot_record(snap, "self.count", "41");
    assert_eq(snapshot_lookup(&snap, "self.count"), Maybe.Some("41"));
    assert_eq(snapshot_lookup(&snap, "self.other"), Maybe.None);

    let post = postcondition_with_post(
        postcondition_with_old(postcondition_empty(), "self.count"),
        "self.count",
    );
    let frame = frame_with(frame_empty(), "self.count");

    let clean = compute_frame_obligations(&post, &frame);
    assert(analysis_is_clean(&clean));

    // Dodanie nieograniczonej modyfikowanej lokalizacji ujawnia ostrzeżenie
    let wide_frame = frame_with(frame, "self.dirty");
    let report = compute_frame_obligations(&post, &wide_frame);
    assert(!analysis_is_clean(&report));
}
```

---

## Standardowa biblioteka taktyk — `tactics/` {#standard-tactic-library-tactics}

`core.proof.tactics` porządkuje wbudowane taktyki dowodowe języka Verum w
osiem podmodułów tematycznych i publicznie je wszystkie reeksportuje, dzięki
czemu pojedyncze `mount core.proof.tactics.*;` wprowadza do zakresu całą
bibliotekę. Lokalne definicje taktyk projektu przesłaniają importowane cogi,
które z kolei przesłaniają bibliotekę standardową.

### 1. Podstawowe (`core.proof.tactics.basic`) {#1-basic-core-proof-tactics-basic}

Mechanizmy zamykania strukturalnego bez użycia SMT, wypróbowywane jako pierwsze
w drabinach dowodzenia:

| Taktyka | Zachowanie |
|---|---|
| `refl()` | Zamyka zwrotność składniową (`x == x`, `x <= x`, `x >= x`, `Path<A>(a, a)`); nie upraszcza wyrażeń |
| `assumption()` | Zamyka cel za pomocą najpóźniej zadeklarowanej pasującej hipotezy lokalnej |
| `trivial()` | Uruchamia `first { refl; assumption; simp }` |
| `exact(term: Expr)` | Zamyka cel jawnie podanym termem dowodowym sprawdzanym strukturalnie przez jądro |
| `by_axiom(name: Text)` | Wyszukuje i stosuje zarejestrowany aksjomat według nazwy, zachowując jego atrybucję frameworku na potrzeby audytu |

### 2. Arytmetyczne (`core.proof.tactics.arithmetic`) {#2-arithmetic-core-proof-tactics-arithmetic}

W blokach `first { ... }` należy porządkować próby arytmetyczne od najtańszych
(`norm_num` / `omega`) do najkosztowniejszych (`nlinarith`):

| Taktyka | Fragment |
|---|---|
| `norm_num()` | Normalizacja literałów stałych (`2 + 3 == 5`, `3 < 5`) |
| `omega()` | Bezkwantyfikatorowa liniowa arytmetyka całkowitoliczbowa (LIA) nad `Int` ze skalowaniem stałych |
| `linarith()` | Liniowa arytmetyka rzeczywista/wymierna (LRA) nad `Float` / `Real` |
| `nlinarith()` | Nieliniowa arytmetyka wielomianowa nad liczbami całkowitymi i rzeczywistymi |
| `ring()` | Normalizacja wielomianów pierścienia przemiennego (szybsza niż nieliniowe SMT dla czystych tożsamości pierścieniowych) |
| `field()` | Normalizacja ciał dopuszczająca dzielenie; emituje warunki poboczne `denominator != 0` |

### 3. Logiczne (`core.proof.tactics.logical`) {#3-logical-core-proof-tactics-logical}

| Taktyka | Zachowanie |
|---|---|
| `intro()` / `intro_as(name: Text)` | Wprowadza poprzednik implikacji (`P -> Q`) lub kwantyfikator ogólny (`forall x: T. P(x)`) |
| `split()` | Rozbija cel koniunkcyjny `P && Q` na podcele `P` i `Q` |
| `left()` / `right()` | Wybiera lewą lub prawą gałąź celu alternatywnego `P \|\| Q` |
| `witness(term: Expr)` | Dostarcza świadka `t` dla celu egzystencjalnego `exists x: T. P(x)` |
| `auto()` | Domyślny mechanizm roboczy: `trivial` → `simp` → `intro` → spójniki strukturalne → awaryjne `smt` |
| `smt()` | Rozsyłanie do solvera SMT sterowane możliwościami |
| `blast()` | Równoległe przeszukiwanie portfelowe przez wiele taktyk (wygrywa pierwszy sukces) |
| `by_contradiction()` | Klasyczny dowód nie wprost (neguje cel i wyprowadza `False`) |

### 4. Strukturalne (`core.proof.tactics.structural`) {#4-structural-core-proof-tactics-structural}

Wykorzystuje zasady indukcji i analizy przypadków wyprowadzone dla indukcyjnych
typów sumarycznych języka Verum (`type T is A | B(...)`):

| Taktyka | Zachowanie |
|---|---|
| `induction(var: Hypothesis)` | Indukcja strukturalna po `var`, otwierająca po jednym podcelu na konstruktor z hipotezami indukcyjnymi dla pozycji rekurencyjnych |
| `induction_on(measure: Expr)` | Indukcja dobrze ufundowana po malejącej mierze `m: T -> Nat` |
| `destruct(var: Hypothesis)` | Nieindukcyjny rozbiór na przypadki po wariantach `var` ze świeżymi nazwami ładunków |
| `destruct_as(var: Hypothesis, names: List<Text>)` | Rozbiór na przypadki nazywający jawnie każdy ładunek konstruktora |
| `case(prop: Expr)` | Klasyczny rozbiór na przypadki względem zdania (`P` i `¬P`) |
| `cases(var: Hypothesis)` | Skrót oznaczający `destruct`, po którym następuje zamknięcie każdej gałęzi przez `trivial` / `auto` |

### 5. Przepisywanie (`core.proof.tactics.rewrite`) {#5-rewrite-core-proof-tactics-rewrite}

| Taktyka | Zachowanie |
|---|---|
| `simp()` | Normalizuje za pomocą aktywnego zbioru reguł upraszczających aż do punktu stałego |
| `simp_with(lemmas: List<Expr>)` | Uruchamia upraszczacz ograniczony do jawnej listy lematów |
| `rewrite(eq: Expr)` | Przepisuje wystąpienia `a` na `b` na podstawie `eq: a == b` |
| `rewrite_reverse(eq: Expr)` | Przepisuje wystąpienia `b` na `a` na podstawie `eq: a == b` |
| `unfold(name: Text)` / `fold(name: Text)` | Rozwija lub zwija z powrotem definicję oznaczoną `@logic` |
| `change(new_goal: Expr)` | Zastępuje cel wyrażeniem definicyjnie równym |
| `symm()` | Odwraca `a == b` na `b == a` |
| `trans(mid: Expr)` | Dzieli `a == c` na `a == mid` oraz `mid == c` |
| `congr()` | Kongruencja na pasujących symbolach głównych (`f(x, y) == f(a, b)` → `x == a`, `y == b`) |

### 6. Kombinatory (`core.proof.tactics.combinators`) {#6-combinators-core-proof-tactics-combinators}

| Taktyka | Semantyka powierzchniowa / programistyczna |
|---|---|
| `skip()` / `fail()` | Elementy neutralne monoidu: `skip` kończy się sukcesem bez zmiany stanu; `fail` zawsze zawodzi |
| `seq(first: Tactic, then: Tactic)` | Złożenie sekwencyjne (`first; then`) uruchamiające `then` dla każdego podcelu wytworzonego przez `first` |
| `orelse(primary: Tactic, fallback: Tactic)` | Próbuje `primary`; w razie porażki uruchamia `fallback` (`primary \| fallback`) |
| `try_tactic(body: Tactic)` | Próba najlepszego wysiłku `try { body }` (równoważne `body \| skip`) |
| `repeat_n(count: Int, body: Tactic)` | Ograniczone powtarzanie do `count` kroków (zatrzymuje się przy porażce lub niezmienionym celu) |
| `repeat_until_done(body: Tactic)` | Nieograniczone powtarzanie zatrzymujące się automatycznie, gdy cel przestaje się zmieniać |
| `first_of(alternatives: List<Tactic>)` | Próbuje alternatyw po kolei i zachowuje pierwszy sukces |
| `all_goals(body: Tactic)` | Stosuje `body` niezależnie do każdego otwartego podcelu; zawodzi, jeśli którykolwiek podcel zawiedzie |
| `focus(index: Int, body: Tactic)` | Ogranicza wykonanie do `index`-tego podcelu |
| `case_focus(label: Text, body: Tactic)` | Skupia się na nazwanym podcelu wprowadzonym przez `intro_as` lub `case` |
| `per_goal_split(branches: List<Tactic>)` | Rozdziela `branches` jeden do jednego na otwarte podcele (zawodzi przy niezgodności liczby) |
| `solve(body: Tactic)` | Strażnik całkowitego zamknięcia: uruchamia `body` i zawodzi, jeśli jakikolwiek cel pozostaje otwarty |

Prawa algebraiczne kombinatorów wymuszane przez upraszczacz taktyk:

- `skip ; t ≡ t` oraz `t ; skip ≡ t` (lewa i prawa identyczność sekwencji)
- `(t ; u) ; v ≡ t ; (u ; v)` (łączność)
- `fail | t ≡ t` oraz `t | fail ≡ t` (lewa i prawa identyczność alternacji)
- `repeat_n(0, t) ≡ skip` oraz `repeat_n(1, t) ≡ t`
- `solve { skip } ≡ fail`, gdy cele pozostają otwarte

### 7. Wnioskowanie w przód (`core.proof.tactics.forward`) {#7-forward-reasoning-core-proof-tactics-forward}

| Taktyka | Zachowanie |
|---|---|
| `have(name: Text, ty: Type, proof: Tactic)` | Dowodzi faktu pośredniego `ty` za pomocą `proof` i wiąże go jako `name` w lokalnym kontekście hipotez |
| `apply_with(lemma_name: Text, args: List<Expr>)` | Stosuje lemat z jawnymi argumentami instancjacji typów/termów w kolejności deklaracji |

### 8. Metaprymitywy taktyk (`core.proof.tactics.meta`) {#8-tactic-meta-primitives-core-proof-tactics-meta}

| Taktyka | Zachowanie |
|---|---|
| `quote(body: Tactic)` | Odracza wyrażenie taktyki jako manipulowalny uchwyt |
| `unquote(handle: Tactic)` | Wykonuje zacytowany uchwyt taktyki (spełnia prawo strukturalnego przejścia w obie strony `unquote(quote(t)) ≡ t`) |
| `goal_intro()` | Przechwytuje niemodyfikowalną migawkę wartości bieżącego wyrażenia celu na potrzeby dyspozycji opartej na kształcie |
| `hypotheses_intro()` | Przechwytuje migawkę wartości bieżącej listy lokalnych hipotez |

### Przykład: łączenie wnioskowania w przód i strażników zamykania {#example-combining-forward-chaining-and-discharge-guards}

```verum
mount core.proof.tactics.*;

tactic close_linear() {
    first { norm_num; omega; auto }
}

theorem sum_positive(a: Int, b: Int)
    requires a > 0 && b > 0
    ensures a + b > 1
{
    proof {
        have h1: a >= 1 by omega;
        have h2: b >= 1 by omega;
        close_linear();
    }
}
```

---

## Pomost do jądra — `kernel_bridge.vr` {#kernel-bridge-kernelbridge-vr}

`core.proof.kernel_bridge` udostępnia deklaracje aksjomatów `@framework`
sparowane z algorytmicznymi dyspozytorami jądra w `crates/verum_kernel/`
(inspekcjonowane za pomocą `verum audit --kernel-intrinsics` oraz
`verum audit --kernel-discharged-axioms`).

:::warning{title="Granica zaufania"}
Każda deklaracja w `core.proof.kernel_bridge` jest aksjomatem `@framework`,
a nie samodzielnym ciałem dowodu w języku Verum. Powołanie się na aksjomat
pomostu rejestruje zależność od odpowiedniego modułu jądra w języku Rust w
grafie audytu; nie konstruuje konkretnego modelu semantycznego ani nie zamyka
niezależnych przesłanek twierdzenia.
:::

### Aliasy warunków wstępnych K-Refine {#k-refine-precondition-aliases}

Cztery aliasy typów uściślających przenoszą warunki wstępne dyspozytora jądra
bezpośrednio do typów argumentów, dzięki czemu nieprawidłowe wywołania kończą
się błędem w czasie konstruowania typów zgodnie z regułą `K-Refine` jądra,
zanim dotrą do dyspozytora:

| Alias | Definicja | Rola |
|---|---|---|
| `StrictPos` | `Int{> 0}` | Niepuste rozmiary diagramów, liczby włókien i liczniki poziomów świadków |
| `NonNegInt` | `Int{>= 0}` | Nieujemne poziomy porządkowe, indeksy obcięcia i indeksy uniwersów |
| `CatLevelGte1` | `Int{>= 1}` | Poziomy $(\infty, 1)$-kategorii lub wyższe (np. prostowanie, faktoryzacja epi-mono) |
| `True` | `Bool{== true}` | Obowiązkowe logiczne świadki warunków wstępnych (aksjomaty Girauda, Pronk BF1–BF5, warunki SAFT) |

### Ścisłe pomosty sparametryzowane {#strict-parameterised-bridges}

| Aksjomat | Parametry | Bazowa procedura jądra |
|---|---|---|
| `kernel_grothendieck_construction_strict` | `num_fibres: StrictPos` | `verum_kernel.grothendieck.build_grothendieck` |
| `kernel_compute_colimit_strict` | `num_objects: StrictPos` | `verum_kernel.limits_colimits.compute_colimit_in_psh` |
| `kernel_infinity_topos_strict` | `presentable, universal_colim, disjoint_coprod, effective_grpd: True` | `verum_kernel.infinity_topos.build_infinity_topos` |
| `kernel_whitehead_promote_strict` | `num_levels: StrictPos, all_levels_iso: True, levels_complete: True` | `verum_kernel.whitehead.whitehead_promote` |
| `kernel_identity_is_equivalence_strict` | `level: NonNegInt` | reguła jądra `identity_is_equivalence` |
| `kernel_truncate_to_level_strict` | `level: NonNegInt` | `verum_kernel.truncation.truncate_to_level` |
| `kernel_reflective_subcategory_aft_strict` | `inclusion_ff, src_presentable, tgt_presentable, preserves_limits_acc: True` | `verum_kernel.reflective_subcategory.build_reflective_subcategory` |
| `kernel_pronk_bicat_fractions_strict` | `bf1_identities, bf2_composition, bf3_right_cancellative, bf4_ore_like, bf5_saturated: True` | `verum_kernel.pronk_fractions.build_bicat_of_fractions` |
| `kernel_saft_adjunction_strict` | `src_presentable, tgt_presentable, preserves_colim: True` | `verum_kernel.adjoint_functor.build_adjunction` |

### Bezargumentowe pomosty jądra {#zero-argument-kernel-bridges}

| Rodzina | Aksjomaty |
|---|---|
| Yoneda i rozszerzenia Kana | `kernel_yoneda_embedding`, `kernel_kan_extension` |
| Fibracje i prostowanie | `kernel_straightening_equivalence`, `kernel_grothendieck_construction` |
| Sprzężenia i podkategorie refleksyjne | `kernel_saft_adjunction`, `kernel_reflective_subcategory_aft` |
| Równoważności, granice i obcinanie | `kernel_whitehead_promote`, `kernel_compute_colimit`, `kernel_specialised_limits`, `kernel_truncate_to_level` |
| Faktoryzacja, ułamki i toposy | `kernel_epi_mono_factorisation`, `kernel_n_truncation_factorisation`, `kernel_pronk_bicat_fractions`, `kernel_infinity_topos` |
| Podstawy, taktyki i bramki audytu | `kernel_zfc_self_recognition`, `kernel_godel_coding`, `kernel_tactics_industrial`, `kernel_cross_format_gate`, `kernel_mechanisation_roadmap`, `kernel_msfs_self_contained` |

---

## Stan zgodności {#conformance-status}

| Podmoduł | Status | Zestaw testów zgodności i uwagi |
|---|---|---|
| `core.proof.pcc` | **stable** | [core-tests/proof/pcc](https://github.com/verum-lang/verum/tree/main/core-tests/proof/pcc) — `GoalHash`, `ProofCertificate`, `ProofBundle`: dodawanie/wyszukiwanie/usuwanie/czyszczenie/idempotentność |
| `core.proof.reflection` | **partial** | [core-tests/proof/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/proof/reflection) — `ReflectabilityVerdict` i `is_reflectable` |
| `core.proof.contracts_old` | **partial** | [core-tests/proof/contracts_old](https://github.com/verum-lang/verum/tree/main/core-tests/proof/contracts_old) — migawka stanu początkowego `ContractsSnapshot` (`None` vs `Some("")`), `old_expr`, `Postcondition`, `ContractsFrame` oraz `compute_frame_obligations` / `analysis_is_clean` |
| `core.proof.tactics` | **undocumented** | Osiem standardowych podmodułów taktyk |
| `core.proof.kernel_bridge` | **partial** | [core-tests/proof/kernel_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/proof/kernel_bridge) — aliasy nośnikowe K-Refine (`StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`); aksjomaty pomostu jądra `@framework` są osobne |

## Zobacz także {#see-also}

- **[Weryfikacja → refleksja typów uściślających](/pl/docs/verification/refinement-reflection)** — przewodnik użytkownika po refleksji `@logic`.
- **[Weryfikacja → dowody](/pl/docs/verification/proofs)** — składnia twierdzeń i lematów wytwarzających certyfikaty dowodowe.
- **[Weryfikacja → DSL taktyk](/pl/docs/verification/tactic-dsl)** — pisanie własnych taktyk i kombinatorów.
- **[Weryfikacja → kontrakty](/pl/docs/verification/contracts)** — `requires`, `ensures` oraz warunki końcowe z `old(...)`.
- **[Weryfikacja → zaufane jądro](/pl/docs/verification/trusted-kernel)** — architektura natywnego mechanizmu sprawdzającego dowody.
- **[Architektura → integracja SMT](/pl/docs/architecture/smt-integration)** — sposób, w jaki solver konsumuje aksjomaty poddane refleksji i certyfikaty.
- **[Architektura → kod bajtowy VBC](/pl/docs/architecture/vbc-bytecode)** — sekcja `proof_certificates` archiwum VBC.
- **[Stdlib → verify](/pl/docs/stdlib/verify)** — poziomy weryfikacji, polityka prób, certyfikaty oraz inwentarze poprawności.
- **[Stdlib → meta](/pl/docs/stdlib/meta)** — `core.meta.tactic` i metaprogramowanie czasu kompilacji.
