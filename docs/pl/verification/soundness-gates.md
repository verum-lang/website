---
sidebar_position: 30
title: "Bramki poprawności w walidacji dowodów"
description: "Dokumentacja Verum: Bramki poprawności w walidacji dowodów."
locale: "pl"
canonicalId: "verification/soundness-gates"
canonicalSha256: "96312dd90a122c86"
slug: "/pl/docs/verification/soundness-gates"
---

# Bramki poprawności w walidacji dowodów {#soundness-gates-in-proof-validation}

Walidator dowodów (`verum_verification::proof_validator`) znajduje się
pomiędzy termami dowodowymi dostarczonymi przez użytkownika a jądrem
dowodzenia. Jego zadaniem jest przekształcenie każdej ścieżki typu
„zaufaj użytkownikowi” w jawną bramkę weryfikacyjną, która albo
akceptuje dowód z rzeczywistego powodu, albo odrzuca go z komunikatem
diagnostycznym. Ta strona wylicza bramki poprawności strzegące każdej
reguły dowodu, opisuje co się dzieje po zadziałaniu bramki oraz wyjaśnia,
jak rozszerzyć zestaw bramek przy dodawaniu nowej reguły.

:::note{title="Dwie odrębne warstwy bramek"}
Udokumentowane tutaj bramki to **bramki `proof_validator`** —
wysokopoziomowego kontrolera drzewa dowodu, który przekształca napisane
przez użytkownika taktyki i dowody strukturalne w termy nadające się do
sprawdzenia przez jądro.

Istnieje również **druga** warstwa bramek poprawności wewnątrz samego
zaufanego jądra (`verum_kernel::proof_checker` +
`verum_kernel::proof_checker_nbe` +
`verum_kernel::kernel_registry::KernelV0Kernel`): cztery poprawki defektów
(kompletność η, przepełnienie uniwersum, ograniczone paliwem `whnf`,
warunek „deklarowany typ jest typem”), bramka `Neutral::NStuck` dla
aplikacji niefunkcji (`App`) oraz kontrakt jednomyślnej zgodności
egzekwowany przez
[weryfikację różnicową trzech jąder](../architecture/three-kernel-differential.md).
Błąd w którejkolwiek z warstw jest wychwytywany niezależnie — obie
warstwy wspólnie realizują pełny potok poprawności.
:::

Zasada architektoniczna wspólna dla każdej bramki jest taka sama:
**walidator nigdy nie przesuwa stanu naprzód na podstawie termu
dowodowego, chyba że term ten odpowiada strukturalnie celowi, który ma
rozstrzygać**. Podobieństwo syntaktyczne nie jest dowodem własności
matematycznej; wspólny kształt pod niewłaściwym operatorem nie jest
równością.

## Katalog bramek {#catalogue-of-gates}

### `apply` — reguły wnioskowania zdefiniowane przez użytkownika {#apply-user-defined-inference-rules}

Ścieżka: `validate_apply` → `apply_inference_rule` → gałąź domyślna
(catch-all).

Gałąź domyślna kieruje wykonanie przez `lookup_registered_rule`, które
odczytuje `self.inference_rules` wypełniane za pomocą
`register_inference_rule(name, premises, conclusion)`. Nie ma **żadnego
awaryjnego** „zaufania użytkownikowi”, gdy nazwa reguły jest nieznana:
bramka zwraca
`ValidationError::ValidationFailed { "unknown inference rule '<name>'" }`
ze wskazówką kierującą do `register_inference_rule` jako sposobu naprawy.

W tej samej bramce odbywa się sprawdzenie arności: użytkownik musi
dostarczyć dokładnie tyle przesłanek, ile deklaruje schemat reguły, w
przeciwnym razie pojawia się komunikat
`"rule '<name>' expects N premises, got M"`.

### `forall_elim` / `exists_intro` — reguły kwantyfikatorów {#forallelim-existsintro-quantifier-rules}

Ścieżka: `apply_inference_rule` → gałęzie `"forall_elim" | "univ_elim"`
oraz `"exists_intro" | "exist_intro"`.

Bramka `forall_elim` wymaga, aby `premises[0]` miało syntaktycznie
postać `ExprKind::Forall { .. }`. Bramka `exists_intro` wymaga, aby
oczekiwana konkluzja miała syntaktycznie postać `ExprKind::Exists { .. }`.
Bez tych bramek obie reguły akceptowały dowolną przesłankę i dowolną
oczekiwaną konkluzję, powielając lukę poprawności z gałęzi catch-all.

Pełne dopasowanie wyższego rzędu (weryfikujące `expected = body[x := t]`
dla pewnego `t`) jest śledzone osobno; obecne bramki kształtu wyłapują
częsty błąd polegający na stosowaniu tych reguł do termów
niekwantyfikowanych.

### `Hypothesis { id, formula }` — odwołanie do hipotezy {#hypothesis-id-formula-referencing-a-hypothesis}

Ścieżka: `validate_hypothesis`.

Uruchamiane są trzy bramki:

1. **Spójność**: `formula == expected` (formuła użytkownika odpowiada
   tezie).
2. **Referencja**: `h{id}` znajduje się w bieżącym zasięgu.
3. **Treść**: hipoteza pod `h{id}` rzeczywiście niesie `formula` jako
   swoje zdanie. Bez tej bramki hipoteza `h0 : P` mogłaby zostać
   przeetykietowana przez użytkownika jako dowodząca `Q`, ilekroć
   `Q == expected` zachodziłoby syntaktycznie.

Niezgodność w punkcie (3) zwraca
`ValidationError::PropositionMismatch { expected, actual }`.

### `Rewrite { hypothesis, ... }` — podstawienie przez równość {#rewrite-hypothesis-substitution-via-equality}

Ścieżka: `try_rewrite` (proof_search) oraz `try_rewrite_at`.

Nazwana hipoteza jest rozwiązywana przez `find_hypothesis_index`.
Rozwiązana hipoteza musi mieć strukturalnie postać
`Binary { op: Eq, .. }`; w przeciwnym razie bramka zwraca
`"rewrite: hypothesis '<name>' is not an equality"`. Nie ma awaryjnego
skanowania w poszukiwaniu pierwszej równości niezależnie od nazwy — wybór
hipotezy przez użytkownika jest respektowany, łącznie z diagnostyką, gdy
wybór ten jest błędny.

Rekurencyjne przejście `try_rewrite_once` obejmuje pełen zakres
kształtów `ExprKind` — `Call`, `MethodCall`, `Field`, `TupleIndex`,
`Index`, `Tuple`, `Array`, `Cast`, `Pipeline`, `NullCoalesce`, `Try` —
dzięki czemu dopasowanie podtermów dociera do wywołań funkcji i
literałów strukturalnych, a nie tylko drzew arytmetycznych lub
boolowskich.

### `Exact { term }` — rozstrzygnięcie przez wskazanie termu {#exact-term-discharging-by-exhibition}

Ścieżka: `apply_exact` (tactic_evaluation).

Zamyka cel tylko wtedy, gdy term spełnia jeden z warunków:

1. `Path`, którego nazwa rozwiązuje się do hipotezy, której zdanie jest
   strukturalnie równe celowi — kanoniczna postać `exact h`.
2. Samo wyrażenie celu przez równość strukturalną (obejmuje literał
   `true ⊢ true`, równości zwrotne oraz dosłowne powtórzenie celu).

Wszystko inne zwraca `TacticError::Failed` z nazwą kształtu termu
dowodowego oraz celem, którego nie udało się zamknąć.

### `Commutativity { left, right }` — równanie algebraiczne {#commutativity-left-right-algebraic-equation}

Ścieżka: `validate_commutativity` → `is_commutative_pair`.

Operator musi znajdować się na białej liście operatorów przemiennych
matematycznie: `Add`, `Mul`, `And`, `Or`, `Eq`, `Ne`, `BitAnd`, `BitOr`,
`BitXor`. Wszystko inne (w szczególności `Sub`, `Div`, `Imply`, `Lt`,
`Le`, `Gt`, `Ge`, `Concat`, `Shl`, `Shr`, `In`) zwraca `false` z
dopasowania strukturalnego, nawet gdy operandy są syntaktycznie
zamienione miejscami. Bez tej bramki akceptowane były „dowody
przemienności” dla `5 - 3 = 3 - 5`.

Gałąź `Call` w `is_commutative_pair` zwraca bezwarunkowo `false` —
walidator nie zakłada przemienności dowolnych funkcji zdefiniowanych
przez użytkownika. Rejestrowanie konkretnych funkcji przemiennych jest
planowanym rozszerzeniem.

### `QuickExplain { unsat_core, explanation }` — konkluzja z rdzenia niespełnialności {#quickexplain-unsatcore-explanation-unsat-core-conclusion}

Ścieżka: `validate_quick_explain`.

Semantyka `QuickExplain`: koniunkcja elementów `unsat_core` jest
niespełnialna, więc reguła wyprowadza `False`. Konkluzją jest zawsze
literał `false` niezależnie od rozmiaru rdzenia. Przed poprawką tylko
gałąź pustego rdzenia sprawdzała `expected == False`; gałąź niepusta
przechodziła do bezwarunkowej akceptacji, dzięki czemu użytkownik mógł
podać dowolną listę rdzenia niespełnialności i wywieść dowolne zdanie.

Po poprawce bramka jest jednolita: `expr_eq(make_false(), expected)`
zarówno dla pustych, jak i niepustych rdzeni. Niezgodność zwraca
komunikat diagnostyczny podający rozmiar rdzenia oraz to, co zadeklarował
użytkownik.

Pełna poprawność rdzenia niespełnialności — ponowne sprawdzenie
koniunkcji przez SMT w celu potwierdzenia, że rzeczywiście jest
niespełnialna — jest śledzona osobno.

### `ApplyDef { def_proof, original, name }` — rozwijanie definicji {#applydef-defproof-original-name-definition-unfolding}

Ścieżka: `validate_apply_def`.

Semantyka reguły polega na „rozwinięciu definicji `name` w `original`,
aby uzyskać `expected`”. Bramka wymaga, aby `def_proof.conclusion()`
miało postać `Binary { op: Eq, .. }` — kształt równości definicyjnej
`name == body`. Bez tej bramki użytkownik mógł połączyć dowolny dowód
`expected` z arbitralnymi twierdzeniami `original`/`name`; przed
poprawką `def_proof` mógł dowodzić czegokolwiek, byleby równało się
`expected`.

Pełna poprawność rozwijania definicji — weryfikacja
`expected = original[name := body]` — wymaga mechanizmu podstawiania i
jest śledzona osobno. Bramka kształtu wyłapuje najczęstsze nadużycie:
`def_proof`, który w ogóle nie jest równością definicyjną.

### `SkHack { formula, skolemized }` — kształt przesłanki skolemizacji {#skhack-formula-skolemized-skolemization-premise-shape}

Ścieżka: `validate_sk_hack`.

Skolemizacja to przekształcenie `∃x. P(x) → P(f(free_vars))`. Bramka
wymaga, aby `formula.kind` miało postać `ExprKind::Exists { .. }` — w
przeciwnym razie `SkHack` jest stosowane do formuły nieegzystencjalnej i
reguła nie może poprawnie zadziałać. Przed poprawką parametr `formula`
był wiązany jako `_` i całkowicie ignorowany, przez co użytkownik mógł
skolemizować dowolny term (literał `true`, wyrażenie arytmetyczne,
cokolwiek), o ile `skolemized == expected` zgadzało się syntaktycznie.

Pełna poprawność skolemizacji — weryfikacja
`skolemized = body[x := f(free_vars)]` dla pewnej świeżej funkcji `f` —
wymaga podstawiania wyższego rzędu i jest śledzona osobno. Bramka
kształtu pokrywa najczęstsze nadużycie: zastosowanie `SkHack` do formuły,
która w ogóle nie jest egzystencjalna.

### `PullQuantifier` / `PushQuantifier` / `ElimUnusedVars` — przekształcenia kwantyfikatorów {#pullquantifier-pushquantifier-elimunusedvars-quantifier-rewrites}

Ścieżka: `validate_pull_quantifier`, `validate_push_quantifier`,
`validate_elim_unused_vars`.

Każda reguła ma warunek wstępny dotyczący struktury formuły wejściowej:

- **Pull**: `(∀x.P) ∧ Q → ∀x.(P ∧ Q)` wymaga, aby wejście było
  wyrażeniem `Binary { left, right, .. }`, gdzie co najmniej jeden
  operand jest kwantyfikatorem. W przeciwnym razie nie ma czego wyciągać.
- **Push**: `∀x.(P ∧ Q) → (∀x.P) ∧ (∀x.Q)` wymaga kwantyfikatora, którego
  ciało jest wyrażeniem `Binary { .. }`. W przeciwnym razie nie ma
  wewnętrznej struktury, do której można by wepchnąć kwantyfikator.
- **ElimUnusedVars**: `∀x.P → P` (gdy x ∉ FV(P)) wymaga, aby wejście było
  kwantyfikatorem. Formuły bez kwantyfikatorów nie mają czego eliminować.

Przed poprawką wszystkie trzy walidatory wiązały parametr `_formula` jako
`_` i całkowicie go ignorowały; sprawdzano wyłącznie `result == expected`.
Użytkownik mógł zastosować dowolne z tych „przekształceń” do literału
`true`, a reguła przechodziła. Po poprawce każda reguła odrzuca wejścia
o niezgodnym kształcie komunikatem diagnostycznym wskazującym formułę,
która nie przeszła sprawdzenia kształtu. Pełne sprawdzenia zmiennych
wolnych i świeżości są śledzone osobno.

### `IffOEq { iff_proof, left, right }` — równoważność do ukierunkowanej równości {#iffoeq-iffproof-left-right-biconditional-to-oriented-equality}

Ścieżka: `validate_iff_oeq`.

Po wewnętrznej walidacji `iff_proof` i sprawdzeniu kształtu twierdzenia
`(left = right) == expected`, bramka weryfikuje, czy
`iff_proof.conclusion()` ma strukturalnie postać
`Binary { op: Iff | Eq, left: l, right: r }`, gdzie `l == left` oraz
`r == right`. Bez tej bramki użytkownik mógł połączyć dowód
równoważności `P <=> Q` z twierdzeniem `A = B` dla niepowiązanych `A`,
`B` — wersja sprzed poprawki akceptowała niezgodność, ponieważ
`iff_proof` przeszedł walidację wewnętrzną, a `(A = B) == expected`
pasowało.

Symetria NIE jest wnioskowana po cichu: `B <=> A` nie spełnia
twierdzenia `A = B`, mimo że równość jest przemienna, ponieważ bramka
sprawdza kształt strukturalny, a nie równoważność semantyczną — jawna
symetria musi pochodzić z osobnego kroku dowodu.

### `Distributivity { formula }` — równanie algebraiczne {#distributivity-formula-algebraic-equation}

Ścieżka: `validate_distributivity` → `is_distributivity_shape`.

Formuła musi strukturalnie odpowiadać jednemu z kanonicznych kształtów
rozdzielności dla jednej z rozpoznawanych par operatorów
(zewnętrzny, wewnętrzny):

| Zewnętrzny | Wewnętrzny | Dziedzina |
|------------|------------|-----------|
| `Mul` | `Add` | arytmetyczna |
| `And` | `Or` | logiczna |
| `Or` | `And` | logiczna, dualna |
| `BitAnd` | `BitOr` | bitowa |
| `BitOr` | `BitAnd` | bitowa, dualna |

Sprawdzane są oba kierunki: rozdzielność lewostronna
`a OUTER (b INNER c) = (a OUTER b) INNER (a OUTER c)` oraz rozdzielność
prawostronna `(a INNER b) OUTER c = (a OUTER c) INNER (b OUTER c)`.
Porównywanie podwyrażeń używa `expr_eq`, więc działają dowolne
podwyrażenia — reguła jest strukturalna, a nie literalna. Formuła taka
jak `BoolLit(true)` nie pasuje do żadnego kształtu i zostaje odrzucona.

### Warunki reguł przepisywania — `discharge_rewrite_condition` {#rewrite-rule-conditions-dischargerewritecondition}

Ścieżka: `validate_rewrite_rule_application` → dla każdego
`rule.conditions[i]`: `discharge_rewrite_condition`.

Warunkowe przepisanie (np. `safe_div(a, b) → a / b` wymagające `b ≠ 0`)
jest poprawne tylko wtedy, gdy zachodzi każdy z podstawionych warunków.
Bramka akceptuje dokładnie cztery kształty:

1. Literał `true`.
2. Równość zwrotna `x == x`.
3. Warunek pasuje do zarejestrowanego aksjomatu.
4. Warunek pasuje do hipotezy znajdującej się obecnie w zasięgu.

Wszystko inne zwraca `ValidationError::RewriteError { "unverified condition" }`
z nazwą warunku. Nie ma cichej akceptacji — bez jednego z tych dopasowań
strukturalnych przepisanie jest odrzucane ze wskazówką naprawczą
kierującą do `register_axiom` / `add_hypothesis`.

### `recheck_with_smt` — tłumaczenie hipotez {#recheckwithsmt-translating-hypotheses}

Ścieżka: `recheck_with_smt`.

Każda hipoteza w zasięgu jest tłumaczona na wyrażenie SMT przez
współdzielony translator i asercjonowana w solverze. Hipotezy, które nie
tłumaczą się czysto, są pomijane (poprawność konserwatywna — działanie
bez tego założenia zamiast asercjonowania wakuacyjnej prawdy). Przed
poprawką pętla wiązała świeżą stałą `Bool::new_const(name)` i
asercjonowała **ją**, całkowicie odrzucając zdanie hipotezy. Solver
widział każdą hipotezę jako `h0 := true` niezależnie od treści; ponowne
sprawdzenia, które powinny były znaleźć kontrprzykłady, przechodziły po
cichu.

### `recheck_with_smt` — śledzenie sortów dla zmiennych wolnych {#recheckwithsmt-sort-tracking-for-free-variables}

Ścieżka: `interpolation::quantifier_eliminate`.

Przechodzi przez AST formuły za pomocą
`collect_typed_variables_from_bool`, aby zebrać rzeczywisty sort każdej
zmiennej (`Int`, `Bool`, `Real`, `Bool`, …). Konstrukcja zmiennych
związanych używa `Dynamic::fresh_const(name, &sort)`, dzięki czemu
kwantyfikator egzystencjalny wiąże te same stałe SMT, które występują
jako wolne w ciele. Przed poprawką wszystkie zmienne domyślnie otrzymywały
sort `Bool`, co sprawiało, że taktyka QE działała na wakuacyjnym
kwantyfikatorze (SMT rozróżnia stałe po nazwie ORAZ sorcie, więc
`Bool::new_const("x")` nie wiąże wolnego `Int::new_const("x")`).

## Kontekst hipotez {#hypothesis-context}

`HypothesisContext::iter_propositions` przechodzi po każdej hipotezie w
każdym zasięgu, dając kodowi sprawdzającemu poprawność metodę o
złożoności O(n) na rozpoznanie, czy docelowe zdanie jest aktualnie
założone, niezależnie od tego, pod jaką nazwą zostało związane. Używane
przez `discharge_rewrite_condition` oraz przez doraźne bramki, które
muszą rozpoznać skonkretyzowany warunek jako obecny już w kontekście.

## Hipotezy typu Bool {#bool-typed-hypotheses}

Silnik przeszukiwania dowodów utrzymuje wypełniany z zewnątrz rejestr
`bool_typed_hypotheses: HashSet<Text>`. Wywołujący rejestrują hipotezę
jako `Bool` za pomocą `register_bool_hypothesis(name)`. Gdy przepływ
`cases_on h` napotyka hipotezę w kształcie `Path`, której nazwa znajduje
się w tym zbiorze, rozbija ją na dwa podcele: jeden niosący
`hyp == true` oraz drugi niosący `hyp == false` jako wyprowadzone
hipotezy (nie gołe literały boolowskie — równości łączą wybraną gałąź z
powrotem z analizowaną zmienną).

Silnik uruchamia się z pustym rejestrem: nie ma zahardkodowanych
heurystyk typu „ta nazwa wygląda jak Bool”. Bycie typu `Bool` pochodzi z
kontekstu typowania wywołującego.

## Metadane typów wariantowych {#variant-type-metadata}

Pojedynczy rejestr, `variant_map: HashMap<TypeName, Vec<CtorName>>`
wypełniany przez `register_variant_type(type_name, ctors)`, napędza
wiele bramek:

- **Analiza przypadków konstruktora** (`try_cases_on`): `Call`, którego
  głowa należy do pewnego zarejestrowanego wariantu, wytwarza po jednym
  podcelu na każdy zarejestrowany konstruktor tego wariantu.
- **Wnioskowanie typu zmiennej** (`infer_variable_type`): przeszukuje
  cel i hipotezy w poszukiwaniu kształtów `var == Ctor(...)`, odnajduje
  `Ctor` w `variant_map` i zwraca typ nadrzędny. Bez heurystyk nazw, bez
  domyślnego przyjmowania „Nat”.
- **Wyszukiwanie konstruktorów do indukcji** (`get_type_constructors`):
  odczytuje nazwy konstruktorów z rejestru; metadane argumentów
  rekurencyjnych pochodzą z równoległego rejestru
  `variant_recursive_args` wypełnianego przez
  `register_variant_recursion`.

Silnik dowodzenia nie zawiera żadnej zahardkodowanej wiedzy o nazwach
typów z biblioteki standardowej. Każda decyzja świadoma typów
wariantowych przepływa przez te rejestry.

## Czytanie diagnostyki poprawności {#reading-a-soundness-diagnostic}

Gdy zadziała bramka, komunikat diagnostyczny niesie dość informacji, aby
zlokalizować wadliwy krok dowodu oraz sposób naprawy. Typowe postaci:

- `unknown inference rule '<name>'. Register it via ProofValidator::register_inference_rule before referencing it in a proof.`
- `rule '<name>' expects N premises, got M`
- `rewrite: hypothesis '<name>' is not an equality (got <kind>)`
- `rewrite rule '<name>' has unverified condition '<expr>' — register it as an axiom or introduce it as a hypothesis before rewriting`
- `commutativity: expressions are not commutative variants`
- `distributivity: formula <expr> does not match a canonical distributivity shape`
- `induction: type '<name>' is not registered. Call ProofSearchEngine::register_variant_type first.`
- `induction: cannot infer type of variable '<var>'. Register the variant type via register_variant_type, or attach the type to a hypothesis like '<var> == SomeCtor(...)'.`

Każdy komunikat diagnostyczny wskazuje, co zawiodło, dlaczego oraz jakie
wywołanie API to naprawia. Walidator nigdy nie emituje ogólnego „proof
failed” — jeśli taktyka użytkownika jest błędna, użytkownik wie, która
bramka zadziałała.

## Dodawanie nowej reguły {#adding-a-new-rule}

Podczas implementacji `validate_<new_rule>`:

1. Zidentyfikuj **przesłankę strukturalną**, od której zależy reguła
   (np. „formuła musi być równością o dwóch stronach”, „przesłanka musi
   być kwantyfikowana”).
2. Zaimplementuj tę przesłankę jako osobny predykat `is_<shape>`, aby
   można było przetestować ją niezależnie w testach.
3. Funkcja walidująca wywołuje najpierw `is_<shape>(args)`; przy
   niezgodności zwraca `ValidationError::ValidationFailed` z komunikatem
   diagnostycznym nazywającym kształt rzeczywisty i kształt oczekiwany.
4. **Nigdy** nie zwracaj `Ok(expected.clone())` po pustym przebiegu
   (no-op). Gałąź catch-all w `apply_inference_rule` była źródłem wielu
   luk poprawności (zobacz zestawy regresyjne
   `inference_rule_soundness.rs` oraz `commutativity_soundness.rs`)
   właśnie dlatego, że poszła na ten skrót.

## Korpus testów regresyjnych {#regression-test-corpus}

Każda bramka jest zablokowana testem regresyjnym, który konstruuje term
dowodowy przechodzący po cichu przed poprawką i sprawdza, czy wersja po
poprawce go odrzuca. Korpus znajduje się w zestawie testów
`verification`:

- `inference_rule_soundness.rs` — nieznane reguły + arność + bramki
  kształtu kwantyfikatorów.
- `hypothesis_content_check.rs` — bramka treści hipotezy.
- `rewrite_condition_soundness.rs` — bramka warunkowego przepisywania.
- `recheck_smt_hypothesis_translation.rs` — kontekst ponownego
  sprawdzenia SMT.
- `expr_eq_alpha_equivalence.rs` — α-równoważność w
  `expr_eq_with_binding`.
- `commutativity_soundness.rs` — biała lista operatorów przemiennych.
- `exact_tactic_soundness.rs` — strukturalna weryfikacja `exact`.
- `vcgen_errdefer_normal_path.rs` — brak efektu `errdefer` na normalnej
  ścieżce.
- `iff_oeq_soundness.rs` — powiązanie `iff_proof` ze wskazaną parą w
  `IffOEq`.
- `apply_def_soundness.rs` — bramka wymagająca, aby `def_proof` kończył
  się równością w `ApplyDef`.

W całym korpusie każda udokumentowana w kodzie źródłowym ścieżka typu
„na razie po prostu zaufaj użytkownikowi” ma co najmniej jeden test
negatywny, który uruchamia bramkę poprawności.
