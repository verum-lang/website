---
sidebar_position: 30
title: Soundness-Gates in der Beweisvalidierung
description: "Verum-Dokumentation: Soundness-Gates in der Beweisvalidierung."
locale: "de"
canonicalId: "verification/soundness-gates"
canonicalSha256: "96312dd90a122c86"
slug: "/de/docs/verification/soundness-gates"
---

# Soundness-Gates in der Beweisvalidierung {#soundness-gates-in-proof-validation}

Der Beweisvalidator
(`verum_verification::proof_validator`) sitzt zwischen benutzerseitig
bereitgestellten Beweistermen und dem Kernel. Seine Aufgabe besteht darin,
jeden „Vertraue dem Benutzer“-Pfad in ein explizites Verifikations-Gate zu
verwandeln, das einen Beweis entweder aus einem echten Grund akzeptiert oder
ihn mit einer Diagnose zurückweist. Diese Seite listet die Soundness-Gates
auf, die jede Beweisregel absichern, beschreibt, was beim Auslösen eines
Gates geschieht, und zeigt, wie die Gate-Menge beim Hinzufügen einer neuen
Regel erweitert wird.

:::note{title="Zwei getrennte Gate-Schichten"}
Die hier dokumentierten Gates sind die **`proof_validator`-Gates** —
der High-Level-Beweisbaumprüfer, der vom Benutzer geschriebene Taktiken +
strukturierte Beweise in vom Kernel prüfbare Terme elaboriert.

Es gibt eine **zweite** Soundness-Gate-Schicht innerhalb des vertrauenswürdigen
Kernels selbst (`verum_kernel::proof_checker` +
`verum_kernel::proof_checker_nbe` +
`verum_kernel::kernel_registry::KernelV0Kernel`): die vier
DEFECT-Korrekturen (η-Vollständigkeit, Universum-Überlauf, fuel-begrenztes
`whnf`, behaupteter-Typ-ist-ein-Typ), das `Neutral::NStuck`-Gate für App auf
Nicht-Funktionen und der Einstimmigkeitsvertrag, der durch das
[Drei-Kernel-Differential](../architecture/three-kernel-differential.md)
durchgesetzt wird. Ein Fehler in jeder der beiden Schichten wird unabhängig
abgefangen — beide Schichten zusammen implementieren die vollständige
Soundness-Pipeline.
:::

Die Architekturregel über jedes Gate hinweg lautet stets gleich: **Der
Validator schreitet niemals ausgehend von einem Beweisterm im Zustand voran,
sofern der Term nicht strukturell dem Ziel entspricht, das er zu entlasten
beansprucht**. Syntaktische Ähnlichkeit ist kein Beweis einer mathematischen
Eigenschaft; eine gemeinsame Form unter dem falschen Operator ist keine
Gleichheit.

## Katalog der Gates {#catalogue-of-gates}

### `apply` — benutzerdefinierte Inferenzregeln {#apply-user-defined-inference-rules}

Pfad: `validate_apply` → `apply_inference_rule` → Catch-all-Zweig.

Der Catch-all-Zweig führt über `lookup_registered_rule`, das
`self.inference_rules` liest, befüllt über
`register_inference_rule(name, premises, conclusion)`. Es gibt
**keinen Rückfall** auf „Vertraue dem Benutzer“, wenn der Regelname
unbekannt ist: Das Gate gibt
`ValidationError::ValidationFailed { "unknown inference rule '<name>'" }`
zurück, zusammen mit einem Hinweis auf `register_inference_rule` als Abhilfe.

Die Stelligkeitsprüfung erfolgt am selben Gate: Der Benutzer muss exakt die
Anzahl an Prämissen liefern, die das Regelschema deklariert, andernfalls
`"rule '<name>' expects N premises, got M"`.

### `forall_elim` / `exists_intro` — Quantorenregeln {#forallelim-existsintro-quantifier-rules}

Pfad: `apply_inference_rule` → `"forall_elim" | "univ_elim"` und
`"exists_intro" | "exist_intro"`-Zweige.

Das Gate `forall_elim` verlangt, dass `premises[0]` syntaktisch
`ExprKind::Forall { .. }` ist. Das Gate `exists_intro` verlangt, dass die
erwartete Konklusion syntaktisch `ExprKind::Exists { .. }` ist.
Ohne diese Gates akzeptierten beide Regeln beliebige Prämissen + beliebige
Erwartungen, was exakt dem Soundness-Leck des Catch-all-Zweigs entsprach.

Vollständiges Matching höherer Ordnung (Prüfung von expected = body[x := t]
für ein t) wird separat verfolgt; die aktuellen Form-Gates fangen den
häufigen Missbrauch ab, diese Regeln auf nicht-quantifizierte Terme anzuwenden.

### `Hypothesis { id, formula }` — Referenzieren einer Hypothese {#hypothesis-id-formula-referencing-a-hypothesis}

Pfad: `validate_hypothesis`.

Drei Gates greifen hier:

1. **Plausibilität**: `formula == expected` (die Formel des Benutzers stimmt
   mit der Behauptung überein).
2. **Referenz**: `h{id}` befindet sich im Gültigkeitsbereich.
3. **Inhalt**: Die Hypothese bei `h{id}` trägt tatsächlich `formula` als
   ihre Proposition. Ohne dieses Gate könnte eine Hypothese `h0 : P` vom
   Benutzer als Beweis für `Q` umetikettiert werden, wann immer `Q == expected`
   syntaktisch galt.

Eine Abweichung bei (3) gibt
`ValidationError::PropositionMismatch { expected, actual }` zurück.

### `Rewrite { hypothesis, ... }` — Substitution über Gleichheit {#rewrite-hypothesis-substitution-via-equality}

Pfad: `try_rewrite` (proof_search) und `try_rewrite_at`.

Die benannte Hypothese wird über `find_hypothesis_index` aufgelöst.
Die aufgelöste Hypothese muss strukturell `Binary { op: Eq, .. }` sein;
andernfalls gibt das Gate
`"rewrite: hypothesis '<name>' is not an equality"` zurück. Es gibt keinen
Rückfall auf die Suche nach der ersten Gleichheit unabhängig vom Namen —
die Wahl der Hypothese durch den Benutzer wird respektiert, einschließlich
der Diagnose, wenn diese Wahl falsch ist.

Der rekursive Walker `try_rewrite_once` deckt die vollständige
`ExprKind`-Form ab — Call, MethodCall, Field, TupleIndex, Index, Tuple, Array,
Cast, Pipeline, NullCoalesce, Try — sodass Subterm-Matching auch in
Funktionsaufrufe und strukturierte Literale hineinreicht und nicht nur auf
arithmetische / boolesche Bäume beschränkt ist.

### `Exact { term }` — Entlastung durch Angabe {#exact-term-discharging-by-exhibition}

Pfad: `apply_exact` (tactic_evaluation).

Entlastet das Ziel nur dann, wenn der Term eine der beiden Bedingungen erfüllt:

1. Ein `Path`, dessen Name zu einer Hypothese aufgelöst wird, deren Proposition
   strukturell gleich dem Ziel ist — die kanonische Form `exact h`.
2. Der Zielausdruck selbst durch strukturelle Gleichheit (deckt das Literal
   `true ⊢ true`, reflexive Gleichheiten und die wortgetreue Wiederholung des
   Ziels ab).

Alles andere gibt `TacticError::Failed` zurück und benennt die Form des
Beweisterms sowie das Ziel, das er nicht entlasten konnte.

### `Commutativity { left, right }` — algebraische Gleichung {#commutativity-left-right-algebraic-equation}

Pfad: `validate_commutativity` → `is_commutative_pair`.

Der Operator muss auf einer Positivliste mathematisch kommutativer
Operatoren stehen: `Add`, `Mul`, `And`, `Or`, `Eq`, `Ne`, `BitAnd`, `BitOr`,
`BitXor`. Alles andere (insbesondere `Sub`, `Div`, `Imply`, `Lt`,
`Le`, `Gt`, `Ge`, `Concat`, `Shl`, `Shr`, `In`) gibt vom strukturellen
Matcher `false` zurück, selbst wenn die Operanden syntaktisch vertauscht sind.
Ohne dieses Gate wurden „Kommutativitäts“-Beweise für `5 - 3 = 3 - 5`
akzeptiert.

Der Call-Zweig von `is_commutative_pair` gibt bedingungslos `false` zurück —
beliebige benutzerdefinierte Funktionen werden vom Validator nicht als
kommutativ angenommen. Das Registrieren spezifischer kommutativer Funktionen
ist eine zukünftige Erweiterung.

### `QuickExplain { unsat_core, explanation }` — Unsat-Core-Konklusion {#quickexplain-unsatcore-explanation-unsat-core-conclusion}

Pfad: `validate_quick_explain`.

Semantik von QuickExplain: Die Konjunktion von `unsat_core` ist
unerfüllbar, daher schließt die Regel auf `False`. Die Konklusion ist
unabhängig von der Core-Größe das Literal `false`. Vor dem Fix prüfte nur
der Zweig für leere Cores `expected == False`; der nicht-leere Zweig fiel
auf bedingungsloses Akzeptieren durch, sodass ein Benutzer eine beliebige
Unsat-Core-Liste übergeben und beliebige Propositionen behaupten konnte.

Nach dem Fix ist das Gate einheitlich: `expr_eq(make_false(), expected)`
sowohl für leere als auch für nicht-leere Cores. Eine Abweichung liefert
eine Diagnose, die die Core-Größe und die Behauptung des Benutzers nennt.

Vollständige Unsat-Core-Soundness — die Konjunktion erneut mit SMT zu prüfen,
um zu bestätigen, dass sie tatsächlich unerfüllbar ist — wird separat verfolgt.

### `ApplyDef { def_proof, original, name }` — Entfaltung von Definitionen {#applydef-defproof-original-name-definition-unfolding}

Pfad: `validate_apply_def`.

Die Semantik der Regel lautet: „Entfalte Definition `name` in `original`,
um `expected` zu erhalten.“ Das Gate verlangt, dass `def_proof.conclusion()`
ein `Binary { op: Eq, .. }` ist — die Form einer definitionalen Gleichheit
`name == body`. Ohne dieses Gate konnte ein Benutzer jeden beliebigen Beweis
von `expected` mit beliebigen `original`/`name`-Behauptungen paaren; vor dem
Fix konnte `def_proof` alles Mögliche folgern, solange es gleich `expected` war.

Vollständige Apply-Def-Soundness — die Prüfung von
`expected = original[name := body]` — erfordert Substitutionsmaschinerie
und wird separat verfolgt. Das Form-Gate fängt den häufigsten Missbrauch ab:
ein `def_proof`, das überhaupt keine definitionale Gleichheit ist.

### `SkHack { formula, skolemized }` — Prämissenform der Skolemisierung {#skhack-formula-skolemized-skolemization-premise-shape}

Pfad: `validate_sk_hack`.

Skolemisierung ist die Transformation `∃x. P(x) → P(f(free_vars))`.
Das Gate verlangt, dass `formula.kind` gleich `ExprKind::Exists { .. }` ist —
andernfalls wird SkHack auf eine nicht-existentielle Formel angewendet
und die Regel kann nicht sound greifen. Vor dem Fix war der Parameter
`formula` an `_` gebunden und wurde vollständig ignoriert, sodass ein Benutzer
jeden beliebigen Term (das Literal `true`, einen arithmetischen Ausdruck, alles)
skolemisieren konnte, solange `skolemized == expected` syntaktisch passte.

Vollständige Skolemisierungs-Soundness — die Prüfung von
`skolemized = body[x := f(free_vars)]` für ein frisches `f` — erfordert
Substitution höherer Ordnung und wird separat verfolgt. Das Form-Gate deckt
den häufigsten Missbrauch ab: SkHack auf eine Formel anzuwenden, die gar nicht
existentiell ist.

### `PullQuantifier` / `PushQuantifier` / `ElimUnusedVars` — Quantor-Umschreibungen {#pullquantifier-pushquantifier-elimunusedvars-quantifier-rewrites}

Pfad: `validate_pull_quantifier`, `validate_push_quantifier`,
`validate_elim_unused_vars`.

Jede Regel stellt eine strukturelle Vorbedingung an ihre Eingabeformel:

- **Pull**: `(∀x.P) ∧ Q → ∀x.(P ∧ Q)` verlangt, dass die Eingabe ein
  `Binary { left, right, .. }` ist, bei dem mindestens ein Operand ein
  Quantor ist. Andernfalls gibt es nichts herauszuziehen.
- **Push**: `∀x.(P ∧ Q) → (∀x.P) ∧ (∀x.Q)` verlangt einen Quantor,
  dessen Rumpf ein `Binary { .. }` ist. Andernfalls gibt es keine innere
  Struktur, in die der Quantor geschoben werden könnte.
- **ElimUnusedVars**: `∀x.P → P` (wenn x ∉ FV(P)) verlangt, dass die
  Eingabe ein Quantor ist. Nicht-quantifizierte Formeln haben nichts
  zu eliminieren.

Vor dem Fix hatten alle drei Validatoren ihren Parameter `_formula` an `_`
gebunden und ignorierten ihn vollständig; lediglich `result == expected` wurde
geprüft. Ein Benutzer konnte jede dieser „Umschreibungen“ auf ein Literal `true`
anwenden und die Regel passierte. Nach dem Fix weist jede Regel
forminkompatible Eingaben mit einer Diagnose zurück, die die Formel benennt,
welche die Formprüfung nicht bestanden hat. Vollständige Prüfungen auf freie
Variablen / Frische werden separat verfolgt.

### `IffOEq { iff_proof, left, right }` — Bikonditional zu orientierter Gleichheit {#iffoeq-iffproof-left-right-biconditional-to-oriented-equality}

Pfad: `validate_iff_oeq`.

Nachdem `iff_proof` intern validiert und die Behauptungsform
`(left = right) == expected` geprüft wurde, verifiziert das Gate, dass
`iff_proof.conclusion()` strukturell `Binary { op: Iff | Eq,
left: l, right: r }` mit `l == left` und `r == right` ist. Ohne dieses
Gate konnte ein Benutzer einen Iff-Beweis von `P <=> Q` mit einer Behauptung
`A = B` für unzusammenhängende `A`, `B` paaren — vor dem Fix wurde diese
Abweichung akzeptiert, da der Iff-Beweis intern validierte und `(A = B) ==
expected` übereinstimmte.

Symmetrie wird NICHT stillschweigend abgeleitet: `B <=> A` erfüllt keine
Behauptung `A = B`, obwohl Gleichheit kommutativ ist, weil das Gate
strukturelle Form und nicht semantische Äquivalenz prüft — explizite
Symmetrie muss aus einem separaten Beweisschritt stammen.

### `Distributivity { formula }` — algebraische Gleichung {#distributivity-formula-algebraic-equation}

Pfad: `validate_distributivity` → `is_distributivity_shape`.

Die Formel muss strukturell zu einer der kanonischen Distributivitätsformen
für eines der erkannten `(outer, inner)`-Operatorpaare passen:

| Außen    | Innen    | Bereich    |
|----------|----------|------------|
| `Mul`    | `Add`    | arithmetisch |
| `And`    | `Or`     | logisch    |
| `Or`     | `And`    | logisch, dual |
| `BitAnd` | `BitOr`  | bitweise   |
| `BitOr`  | `BitAnd` | bitweise, dual |

Beide Richtungen werden geprüft: Linksdistributivität
`a OUTER (b INNER c) = (a OUTER b) INNER (a OUTER c)` und Rechtsdistributivität
`(a INNER b) OUTER c = (a OUTER c) INNER (b OUTER c)`.
Der Vergleich von Teilausdrücken verwendet `expr_eq`, sodass beliebige
Teilausdrücke funktionieren — die Regel ist strukturell, nicht wörtlich. Eine
Formel wie `BoolLit(true)` passt auf keine Form und wird zurückgewiesen.

### Bedingungen für Rewrite-Regeln — `discharge_rewrite_condition` {#rewrite-rule-conditions-dischargerewritecondition}

Pfad: `validate_rewrite_rule_application` → für jedes
`rule.conditions[i]`: `discharge_rewrite_condition`.

Ein bedingtes Umschreiben (z. B. `safe_div(a, b) → a / b` mit der Bedingung
`b ≠ 0`) ist nur sound, wenn jede instanziierte Bedingung gilt.
Das Gate akzeptiert exakt vier Formen:

1. Das Literal `true`.
2. Reflexive Gleichheit `x == x`.
3. Die Bedingung stimmt mit einem registrierten Axiom überein.
4. Die Bedingung stimmt mit einer aktuell im Gültigkeitsbereich befindlichen Hypothese überein.

Alles andere gibt
`ValidationError::RewriteError { "unverified condition" }` zurück und
nennt die Bedingung. Es gibt keine stillschweigende Akzeptanz — ohne eine
dieser strukturellen Übereinstimmungen wird das Umschreiben mit einem
Abhilfehinweis auf `register_axiom` / `add_hypothesis` zurückgewiesen.

### `recheck_with_smt` — Übersetzung von Hypothesen {#recheckwithsmt-translating-hypotheses}

Pfad: `recheck_with_smt`.

Jede Hypothese im Gültigkeitsbereich wird über den gemeinsamen Übersetzer in
einen SMT-Ausdruck übersetzt und auf dem Solver behauptet. Hypothesen, die
sich nicht sauber übersetzen lassen, werden übersprungen (sound-konservativ —
arbeitet ohne diese Annahme, anstatt eine vakuume Wahrheit zu behaupten).
Vor dem Fix band die Schleife ein frisches `Bool::new_const(name)` und
behauptete **dieses**, wodurch die Proposition der Hypothese vollständig
verworfen wurde. Der Solver sah jede Hypothese unabhängig vom Inhalt als
`h0 := true`; erneute Prüfungen, die Gegenbeispiele hätten finden müssen,
gingen stillschweigend durch.

### `recheck_with_smt` — Sortenverfolgung für freie Variablen {#recheckwithsmt-sort-tracking-for-free-variables}

Pfad: `interpolation::quantifier_eliminate`.

Durchläuft den AST der Formel über
`collect_typed_variables_from_bool`, um die tatsächliche Sorte jeder
Variablen zu erfassen (`Int`, `Bool`, `Real`, `Bool`, …). Die Konstruktion
gebundener Variablen verwendet `Dynamic::fresh_const(name, &sort)`, sodass
der Existenzquantor dieselben SMT-Konstanten bindet, die frei im Rumpf
vorkommen. Vor dem Fix wurden alle Variablen standardmäßig auf Bool gesetzt,
wodurch die QE-Taktik auf einem vakuumen Quantor operierte (SMT unterscheidet
Konstanten nach Name UND Sorte, sodass `Bool::new_const("x")` ein freies
`Int::new_const("x")` nicht bindet).

## Hypothesenkontext {#hypothesis-context}

`HypothesisContext::iter_propositions` durchläuft jede Hypothese in jedem
Gültigkeitsbereich und bietet Soundness-prüfendem Code eine O(n)-Möglichkeit
zu erkennen, dass eine Zielproposition aktuell angenommen ist — unabhängig
davon, an welchen Namen sie gebunden wurde. Verwendet von
`discharge_rewrite_condition` sowie von Ad-hoc-Gates, die eine instanziierte
Bedingung als bereits im Kontext befindlich erkennen müssen.

## Boolesch typisierte Hypothesen {#bool-typed-hypotheses}

Die Beweissuch-Engine führt ein von außen befülltes Registry
`bool_typed_hypotheses: HashSet<Text>`. Aufrufer registrieren eine Hypothese
über `register_bool_hypothesis(name)` als Bool. Wenn der `cases_on h`-Ablauf
auf eine `Path`-förmige Hypothese trifft, deren Name in dieser Menge liegt,
teilt er in zwei Teilziele auf: eines mit `hyp == true` und eines mit
`hyp == false` als abgeleitete Hypothesen (keine bloßen booleschen Literale —
die Gleichheiten verbinden den gewählten Zweig zurück zur analysierten Variablen).

Die Engine startet mit leerem Registry: Es gibt keine hartcodierten
Heuristiken nach dem Motto „dieser Name sieht wie ein Bool aus“. Die
Bool-Eigenschaft stammt aus dem Typisierungskontext des Aufrufers.

## Metadaten für Variantentypen {#variant-type-metadata}

Ein einziges Registry, `variant_map: HashMap<TypeName, Vec<CtorName>>`,
befüllt über `register_variant_type(type_name, ctors)`, steuert mehrere Gates:

- **Konstruktor-Fallanalyse** (`try_cases_on`): ein `Call`, dessen Kopf in
  einer registrierten Variante liegt, erzeugt ein Teilziel pro
  registriertem Konstruktor dieser Variante.
- **Variablentyp-Inferenz** (`infer_variable_type`): durchsucht
  Ziel/Hypothesen nach `var == Ctor(...)`-Formen, schlägt `Ctor` in
  `variant_map` nach und gibt den übergeordneten Typ zurück. Keine
  Namensheuristiken, kein Standardwert „Nat“.
- **Konstruktor-Suche für Induktion** (`get_type_constructors`): liest
  Konstruktornamen aus dem Registry; Metadaten zu rekursiven Argumenten
  stammen aus dem parallelen Registry `variant_recursive_args`, befüllt über
  `register_variant_recursion`.

Die Beweis-Engine enthält kein hartcodiertes Wissen über Namen von
Stdlib-Typen. Jede variantentyp-bewusste Entscheidung fließt durch die
Registries.

## Eine Soundness-Diagnose lesen {#reading-a-soundness-diagnostic}

Wenn ein Gate auslöst, enthält die Diagnose genügend Informationen, um den
fehlerhaften Beweisschritt und die Abhilfe zu lokalisieren. Typische Formen:

- `unknown inference rule '<name>'. Register it via
  ProofValidator::register_inference_rule before referencing it
  in a proof.`
- `rule '<name>' expects N premises, got M`
- `rewrite: hypothesis '<name>' is not an equality (got <kind>)`
- `rewrite rule '<name>' has unverified condition '<expr>' —
  register it as an axiom or introduce it as a hypothesis before
  rewriting`
- `commutativity: expressions are not commutative variants`
- `distributivity: formula <expr> does not match a canonical
  distributivity shape`
- `induction: type '<name>' is not registered. Call
  ProofSearchEngine::register_variant_type first.`
- `induction: cannot infer type of variable '<var>'. Register the
  variant type via register_variant_type, or attach the type to a
  hypothesis like '<var> == SomeCtor(...)'.`

Jede Diagnose benennt, was fehlgeschlagen ist, warum und welcher API-Aufruf
das Problem behebt. Der Validator gibt niemals ein generisches „proof failed“
aus — wenn die Taktik des Benutzers falsch ist, weiß er, welches Gate
ausgelöst hat.

## Eine neue Regel hinzufügen {#adding-a-new-rule}

Bei der Implementierung von `validate_<new_rule>`:

1. Identifizieren Sie die **strukturelle Prämisse**, von der die Regel abhängt
   (z. B. „die Formel muss eine Gleichheit mit zwei Hälften sein“, „die
   Prämisse muss quantifiziert sein“).
2. Implementieren Sie diese Prämisse als separates Prädikat `is_<shape>`,
   damit sie unabhängig in Tests geprüft werden kann.
3. Die Validator-Funktion ruft zuerst `is_<shape>(args)` auf; bei einer
   Abweichung gibt sie `ValidationError::ValidationFailed` mit einer
   Diagnose zurück, die die tatsächliche Form und die erwartete Form benennt.
4. Geben Sie **niemals** `Ok(expected.clone())` nach einem No-Op-Durchlauf
   zurück. Der Catch-all-Zweig von `apply_inference_rule` war genau deshalb
   die Ursache mehrerer Soundness-Lecks (siehe die Regressionssuiten
   `inference_rule_soundness.rs` und `commutativity_soundness.rs`), weil er
   diese Abkürzung nahm.

## Regressionstest-Korpus {#regression-test-corpus}

Jedes Gate ist durch einen Regressionstest abgesichert, der einen Beweisterm
konstruiert, welcher vor dem Fix stillschweigend durchgelaufen wäre, und
zusichert, dass er nach dem Fix zurückgewiesen wird. Der Korpus liegt in der
Testsuite `verification`:

- `inference_rule_soundness.rs` — unbekannte Regeln + Stelligkeits- +
  Quantorenform-Gates.
- `hypothesis_content_check.rs` — Hypothesen-Inhalts-Gate.
- `rewrite_condition_soundness.rs` — Gate für bedingtes Umschreiben.
- `recheck_smt_hypothesis_translation.rs` — Kontext für SMT-Nachprüfung.
- `expr_eq_alpha_equivalence.rs` — α-Äquivalenz in `expr_eq_with_binding`.
- `commutativity_soundness.rs` — Positivliste kommutativer Operatoren.
- `exact_tactic_soundness.rs` — strukturelle Verifikation von `exact`.
- `vcgen_errdefer_normal_path.rs` — errdefer-No-Op auf dem Normalpfad.
- `iff_oeq_soundness.rs` — Verknüpfung zwischen `iff_proof` und
  behauptetem Paar in `IffOEq`.
- `apply_def_soundness.rs` — Gate in `ApplyDef`, dass `def_proof` eine
  Gleichheit folgern muss.

Im gesamten Korpus verfügt jeder im Quelltext dokumentierte Pfad nach dem
Muster „vertraue vorerst dem Benutzer“ über mindestens einen Negativtest, der
das Soundness-Gate prüft.
