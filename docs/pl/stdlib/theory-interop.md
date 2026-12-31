---
sidebar_position: 3
title: "Interoperacyjność teorii"
description: "Rejestr teorii, tłumaczenie przez rozszerzenia Kana, audyt spójności zstępowania, protokół wymiany JSON-RPC, współrzędne MSFS, domknięcie kongruencyjne Nieuwenhuisa-Oliverasa oraz międzyframeworkowe mosty Mority."
status: partial
status_detail: "Testy zgodności w interpreterze przechodzą we wszystkich 5 podmodułach w core-tests/theory_interop: bridges ma status complete (przy czym oc_dc_bridge ma własny częściowy zestaw), a core, protocol, congruence_closure, coord i coord_ordinal mają pokrycie częściowe (partial); parytet natywnego AOT oraz zestawy MsfsCoord/MsfsTheoremCoord są śledzone osobno."
locale: "pl"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "106d56406d514ec7"
slug: "/pl/docs/stdlib/theory-interop"
---

# `core.theory_interop` — prymitywy wymiany teorii {#core-theoryinterop-theory-interchange-primitives}

`core.theory_interop` porządkuje, tłumaczy i audytuje **formalnie
reprezentowane teorie** jako obiekty w ∞-toposie. Jest przeznaczony dla
infrastruktury dowodowej oraz narzędzi zewnętrznych (mosty do asystentów
dowodzenia, wtyczki IDE i translatory wspomagane przez LLM), które wymieniają
lub porównują teorie formalne pomiędzy systemami.

- **Warstwa pierścienia:** Pierścień 5 (`domain` w `core/rings.toml`); lekki
  zależnościowo podmoduł `core.theory_interop.coord` znajduje się niżej w
  **Pierścieniu 3 (`runtime`)**, dzięki czemu `core.math.frameworks.registry`
  oraz narzędzia audytu mogą rozwiązywać współrzędne bez wciągania pełnej
  warstwy ∞-toposu czy JSON-RPC.
- **Ścieżka importu:** `core.theory_interop` (podmoduły `core`, `protocol`,
  `coord`, `congruence_closure` i `bridges`).

:::caution{title="Odbiorcy"}
Jeśli piszesz zwykły kod aplikacyjny, ten moduł nie jest Ci potrzebny. Jeśli
natomiast budujesz narzędzia weryfikacyjne, mosty do asystentów dowodzenia lub
zautomatyzowane usługi porównywania teorii w oparciu o Verum, czytaj dalej.
:::

## Struktura modułu {#module-layout}

| Podmoduł | Pierścień | Operacje |
| --- | --- | --- |
| `core.theory_interop.core` | Pierścień 5 | Ładowanie teorii, tłumaczenie twierdzeń (ręczne lub wspomagane wyrocznią), sprawdzanie spójności zstępowania, audyt grafów zależności i klasyfikacja werdyktów |
| `core.theory_interop.protocol` | Pierścień 5 | Typy przewodowe JSON-RPC 2.0, typowane parsery parametrów, serwer stanowy oraz dyspozytor metod |
| `core.theory_interop.coord` | Pierścień 3 | Klasyfikacja werdyktów przeszkód (`TranslationVerdict`), algebra przeliczalnych liczb porządkowych `Ordinal` oraz współrzędne MSFS `(framework, ν, τ)` |
| `core.theory_interop.congruence_closure` | Pierścień 5 | Domknięcie kongruencyjne Nieuwenhuisa–Oliverasa nad skończonymi DAG-ami termów gruntowych |
| `core.theory_interop.bridges` | Pierścień 5 | Rejestr międzyframeworkowych mostów Mority (`MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT`) i znaczniki tłumaczeń kierunkowych |

## Stos architektury {#architecture-stack}

`core.theory_interop` stanowi **warstwę aplikacyjną** ponad fundamentem
matematycznym z [`core.math`](/pl/docs/stdlib/math). Pozostali konsumenci
`core.math` — weryfikacja, meta-twierdzenia o poprawności jądra oraz logika
separacji — nie ponoszą kosztu importowania serwera JSON-RPC ani rejestru mostów.

```text
Warstwa aplikacyjna interoperacyjności teorii (core.theory_interop)
 ├── core.vr               — load_theory, translate, translate_with_oracle, check_coherence, audit
 ├── protocol.vr           — serwer JSON-RPC (theory/list, theory/load, claim/translate, …)
 ├── coord.vr              — TranslationVerdict, Ordinal, MsfsCoord, MsfsTheoremCoord (Pierścień 3)
 ├── congruence_closure.vr — domknięcie kongruencyjne termów gruntowych Nieuwenhuisa-Oliverasa
 └── bridges/              — owl2_to_htt, htt_to_owl2, oc_dc_bridge, rejestr MoritaBridgePair
        │
        ▼
Fundament matematyczny (core.math)
 ├── epistemic.vr       — EpistemicStatus, Theory, Claim, propagacja statusów
 ├── infinity_topos.vr  — ∞-topos, zstępowanie (descent), naruszenia spójności
 ├── kan_extension.vr   — Lan/Ran, kategorie przecinkowe, przeszkody
 ├── quantum_logic.vr   — kwantowe stany epistemiczne, macierze gęstości
 ├── giry.vr            — monada Giry'ego, LlmOracle, sample_above
 ├── cohesive.vr        — modalności spójne (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — splot Daya ⊗, rozszerzenie poznawcze
 └── hott.vr            — kubiczna HoTT, typy ścieżek, równoważności
```

## Wybór podmodułu interoperacyjności teorii {#choosing-a-theory-interop-submodule}

| Potrzeba | Użyj | Główna powierzchnia |
| --- | --- | --- |
| Ładowanie grafów twierdzeń, wykonywanie tłumaczeń ręcznych lub wspomaganych wyrocznią, sprawdzanie spójności zstępowania oraz audyt cykli i wiszących powiązań | `core.theory_interop.core` | `TheoryRegistry`, `load_theory`, `translate`, `translate_with_oracle`, `check_coherence`, `audit_theory` |
| Udostępnianie rejestru teorii, tłumaczenia, audytu i kontroli spójności za pośrednictwem ścisłej granicy JSON-RPC 2.0 | `core.theory_interop.protocol` | `TheoryInteropServer`, `JsonRpcRequest`, `handle_request`, `serve_request` |
| Rozwiązywanie współrzędnych MSFS `(framework, ν, τ)`, porównywanie przeliczalnych liczb porządkowych lub klasyfikacja werdyktów przeszkód w Pierścieniu 3 | `core.theory_interop.coord` | `Ordinal`, `MsfsCoord`, `MsfsTheoremCoord`, `TranslationVerdict`, `verdict_of` |
| Rozstrzyganie równości termów gruntowych nad skończonymi DAG-ami z gwarantowanym zakończeniem | `core.theory_interop.congruence_closure` | `Term`, `EquationSet`, `congruence_close`, `closure_merged`, `closure_representative` |
| Przeglądanie dwukierunkowych rejestrów mostów Mority (`OC ↔ DC`, `OWL 2 ↔ HTT`) lub uruchamianie konstruktywnych decyzji gauge | `core.theory_interop.bridges` | `MoritaBridgePair`, `registered_morita_pairs`, `owl2_to_htt`, `htt_to_owl2`, `oc_dc_bridge` |
| Bezpośrednie korzystanie z bazowych prymitywów matematycznych lub samodzielnego rozstrzygania dowodów w jądrze bez JSON-RPC i mostów | [`core.math`](/pl/docs/stdlib/math), [`core.proof`](/pl/docs/stdlib/proof) | `epistemic`, `infinity_topos`, `kan_extension`, `ProofCertificate` |

## Szybki start {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new(
        "point",
        ClaimType.Concept,
        "An object in the plane",
        EpistemicStatus.Definition,
    )));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## Podstawowe operacje (`core.theory_interop.core`) {#core-operations-core-theoryinterop-core}

### Rejestr i ładowanie teorii {#registry-and-theory-loading}

`new_registry()` zwraca pusty `TheoryRegistry`. `list_theories(&registry)`
zwraca zarejestrowane nazwy w kolejności ładowania. `find_theory(&registry, &name)`
zwraca `Maybe<&LoadedTheory>`. `load_theory(&mut registry, theory)` zwraca
`Maybe.None` dla pustej lub zduplikowanej nazwy bez zużywania uchwytu; każda
zaakceptowana teoria otrzymuje kolejny sekwencyjny uchwyt całkowity,
począwszy od `1`.

`Theory.new(name)` tworzy pusty nazwany graf twierdzeń. `add_claim(claim)`
akceptuje każdy niepusty identyfikator twierdzenia raz w kolejności wstawiania
(która definiuje indeksy całkowite używane w odwzorowaniach twierdzeń).
`add_dependency(source, target)` rejestruje krawędź warunku wstępnego ze
znanego twierdzenia, odrzucając puste cele i zduplikowane krawędzie, przy
jednoczesnym zachowaniu brakujących celów, aby audytor mógł zgłosić je jako
wiszące referencje.

| Typ / Funkcja | Sygnatura | Semantyka |
| --- | --- | --- |
| `TheoryRegistry` | `{ theories: List<LoadedTheory>, translations: List<TranslationRecord>, next_handle: Int }` | Rejestr w pamięci załadowanych teorii i zarejestrowanych tłumaczeń |
| `new_registry` | `fn() -> TheoryRegistry` | Tworzy pusty rejestr (`next_handle: 1`) |
| `LoadedTheory` | `{ theory: Theory, registry_handle: Int, claim_count: Int, dependency_count: Int }` | Metody: `handle(&self) -> Int`, `claim_count(&self) -> Int`, `dependency_count(&self) -> Int`, `snapshot(&self) -> Theory` |
| `load_theory` | `fn(registry: &mut TheoryRegistry, theory: Theory) -> Maybe<LoadedTheory>` | Rejestruje unikalną, niepustą nazwę teorii |
| `find_theory` | `fn(registry: &TheoryRegistry, name: &Text) -> Maybe<&LoadedTheory>` | Pożycza wpis zarejestrowanej teorii według nazwy |
| `list_theories` | `fn(registry: &TheoryRegistry) -> List<Text>` | Zarejestrowane nazwy w kolejności przyjęcia |
| `TheoryRegistry.has_translation` | `fn(&self, source: &Text, target: &Text) -> Bool` | `true` wtedy i tylko wtedy, gdy istnieje zapis tłumaczenia dla `(source, target)` |
| `TheoryRegistry.translate_claims` | `fn(&mut self, source: &Text, target: &Text, mapping: &List<(Int, Int)>) -> Maybe<TranslationResult>` | Waliduje i rejestruje (lub atomowo zastępuje) odwzorowanie twierdzeń; niepoprawne odwzorowania zachowują poprzedni zapis |

### Tłumaczenie i odwzorowanie wspomagane wyrocznią {#translation-and-oracle-assisted-mapping}

Każde docelowe twierdzenie otrzymuje miejsce w `TranslationResult`.
`optimistic_rank(index)` zwraca najsilniejszą rangę statusu źródłowego
odwzorowaną na ten cel, a `conservative_rank(index)` zwraca najsłabszą (obie
zwracają `Maybe.None` dla nieodwzorowanych celów lub indeksów spoza zakresu).
`target_count()` zlicza wszystkie docelowe twierdzenia, włącznie z
nieodwzorowanymi.

Dla każdego odwzorowanego celu lokalna przeszkoda wynosi
`min(|conservative - original| / max(original, 1), 1.0)`. Każdy nieodwzorowany
cel wnosi `1.0`. `quality()` równa się `1.0 - average_obstruction()`, a pusta
teoria docelowa ma jakość `1.0`.

| Typ / Funkcja | Sygnatura | Semantyka |
| --- | --- | --- |
| `TranslationRecord` | `{ source_name: Text, target_name: Text, mapping: List<(Text, Text)>, deviation: Float }` | Zapisana korespondencja pomiędzy dwiema nazwanymi teoriami |
| `TranslationResult` | Metody: `target_count(&self) -> Int`, `optimistic_rank(&self, index: Int) -> Maybe<Int>`, `conservative_rank(&self, index: Int) -> Maybe<Int>`, `average_obstruction(&self) -> Float`, `maximum_obstruction(&self) -> Float`, `quality(&self) -> Float` | Granice statusu dla poszczególnych celów oraz zagregowane statystyki przeszkód |
| `translate` | `fn(source: &LoadedTheory, target: &LoadedTheory, partial_map: &List<(Int, Int)>) -> Maybe<TranslationResult>` | Ewaluuje funkcję częściową par `(source_idx, target_idx)`; zwraca `Maybe.None` przy powtórzonych indeksach źródłowych lub indeksach spoza zakresu |
| `translate_with_oracle` | `fn<C: InfinityCategory, D: InfinityCategory>(source: &LoadedTheory, target: &LoadedTheory, oracle: &LlmOracle<C, D>, confidence: Float{> 0.0 && <= 1.0}) -> Maybe<TranslationResult>` | Odpytuje `sample_above(oracle, &ctx, confidence)` dla każdego twierdzenia źródłowego przy użyciu `ContextEmbedding` wywiedzionego z identyfikatora twierdzenia, rozwiązuje pasujące identyfikatory twierdzeń docelowych, pomija wpisy spoza słownika lub o niskiej pewności i deleguje do `translate` |
| `translation_verdict` | `fn(result: &TranslationResult) -> TranslationVerdict` | Klasyfikuje `result.average_obstruction()` przez `verdict_of` |
| `translation_admits` | `fn(result: &TranslationResult) -> Bool` | `true` dla każdego werdyktu poza `TranslationVerdict.Untranslatable` |

### Sprawdzanie spójności {#coherence-checking}

`check_coherence(&registry, &pairs)` sprawdza zarejestrowane tłumaczenia dla
podanych uporządkowanych par nazw teorii. Brakujące zapisy generują naruszenia;
dla par składalnych sprawdza, czy odwzorowane twierdzenia przechodzą dalej do
kolejnej teorii, oraz porównuje tłumaczenia bezpośrednie ze złożonymi
tłumaczeniami i odchyleniami.

`CoherenceResult` implementuje `Display` i `Debug` (`Eq` jest celowo pominięte,
ponieważ `Obstruction` niesie `List<CoherenceViolation>`).

| Typ / Funkcja | Sygnatura | Semantyka |
| --- | --- | --- |
| `CoherenceResult` | `Coherent { global_quality: Float } \| Obstruction { violations: List<CoherenceViolation>, severity: Float }` | Metody: `violation_count(&self) -> Int`, `obstruction_severity(&self) -> Maybe<Float>` |
| `check_coherence` | `fn(registry: &TheoryRegistry, translation_pairs: &List<(Text, Text)>) -> CoherenceResult` | Sprawdzenie spójności zstępowania (descent coherence) nad zarejestrowanymi tłumaczeniami |
| `is_coherent` | `fn(result: &CoherenceResult) -> Bool` | `true` dla `Coherent`, `false` dla `Obstruction` (nawet gdy `severity == 0.0`) |
| `coherence_quality` | `fn(result: &CoherenceResult) -> Float` | Zwraca `global_quality` dla `Coherent` lub `max(0.0, 1.0 - severity)` dla `Obstruction` |

### Audyt zależności (`AuditResult`) {#dependency-auditing-auditresult}

`audit_theory(&mut theory)` propaguje statusy wzdłuż grafu twierdzeń
(obniżając status twierdzeń, których warunki wstępne mają słabsze statusy) i
przechodzi graf iteracyjnie w celu wykrycia cykli oraz wiszących referencji.
Zdrowie obliczane jest jako `1.0 - min(total_issues / claim_count, 1.0)` (lub
`1.0`, gdy `claim_count == 0`). `audit_meta()` audytuje wbudowaną
trójtwierdzeniową metateorię `T_meta`.

```verum
public type AuditResult is {
    theory_name:           Text,
    claim_count:           Int,
    dependency_count:      Int,
    status_changes:        List<StatusChange>,
    circular_dependencies: List<List<Text>>,
    dangling_references:   List<(Text, Text)>,
    health:                Float,
};
```

Metody dostępowe na `AuditResult` (którego pola są prywatne dla modułu): `name(&self) -> Text`,
`claim_count(&self) -> Int`, `dependency_count(&self) -> Int`,
`status_change_count(&self) -> Int`, `cycle_count(&self) -> Int`,
`dangling_count(&self) -> Int` oraz `health(&self) -> Float`.

Wewnętrzne udowodnione twierdzenia formalne (`@verify(formal)`, `proof by auto`,
prywatne dla modułu w `core.theory_interop.core`): `yoneda_fully_faithful`,
`translation_quality_bounded`, `coherent_translations_compose`,
`meta_audit_succeeds` oraz `zero_obstruction_exact`.

## Protokół przewodowy JSON-RPC (`core.theory_interop.protocol`) {#json-rpc-wire-protocol-core-theoryinterop-protocol}

### Typy koperty i funkcje pomocnicze odpowiedzi {#envelope-types-and-response-helpers}

| Typ / Funkcja | Sygnatura / Pola | Semantyka |
| --- | --- | --- |
| `JsonRpcRequest` | `{ id: Int, method: Text, params: Text }` *(pola prywatne)* | Konstruktor `JsonRpcRequest.new(id, method, params)`; `id = -1` oznacza powiadomienia |
| `JsonRpcResponse` | `{ id: Int, result: Maybe<Text>, error: Maybe<JsonRpcError> }` *(pola prywatne)* | Akcesory `id(&self) -> Int`, `result(&self) -> Maybe<Text>`; wypełnione jest dokładnie jedno z pól `result` albo `error` |
| `JsonRpcError` | `{ code: Int, message: Text }` *(pola prywatne)* | Implementuje `Display`, `Debug`, `PartialEq`, `Eq` |
| `make_request` | `fn(method: Text, params: Text) -> JsonRpcRequest` | Wygodny konstruktor przypisujący `id = 1` |
| `is_ok` | `fn(resp: &JsonRpcResponse) -> Bool` | `true` wtedy i tylko wtedy, gdy `resp.result` to `Maybe.Some(_)` |
| `is_err` | `fn(resp: &JsonRpcResponse) -> Bool` | `true` wtedy i tylko wtedy, gdy `resp.error` to `Maybe.Some(_)` |
| `error_code` | `fn(resp: &JsonRpcResponse) -> Int` | Zwraca numeryczny kod błędu lub `0`, gdy błąd nie występuje |

### Typowane rekordy parametrów i parsery {#typed-parameter-records-and-parsers}

Dekodery parametrów parsują jeden pełny dokument JSON przez ścisłe parsowanie
JSON (`core.encoding.json.parse_strict`) i odrzucają zduplikowane klucze obiektów,
nieznane pola wewnątrz ciał teorii lub puste identyfikatory. Pole `body` przy
ładowaniu lub tablica par (`map` / `pairs`) mogą zostać przekazane bezpośrednio
jako JSON albo zagnieżdżone jako napis zakodowany w JSON.

| Rekord | Pola | Funkcja parsująca |
| --- | --- | --- |
| `LoadParams` | `{ theory: Theory }` *(pole prywatne)* | `parse_load_params(params: &Text) -> Maybe<LoadParams>` — oczekuje `name` oraz `body` (`claims` i/lub `dependencies`) |
| `TranslateParams` | `{ source: Text, target: Text, mapping: List<(Int, Int)> }` *(pola prywatne)* | `parse_translate_params(params: &Text) -> Maybe<TranslateParams>` — oczekuje `source`, `target` i opcjonalnego `map` |
| `AuditParams` | `{ theory_name: Text }` *(pole prywatne)* | `parse_audit_params(params: &Text) -> Maybe<AuditParams>` — oczekuje `theory` |
| `CoherenceParams` | `{ pairs: List<(Text, Text)> }` *(pole prywatne)* | `parse_coherence_params(params: &Text) -> Maybe<CoherenceParams>` — oczekuje `pairs` |

Każdy obiekt twierdzenia w `body.claims` musi zawierać dokładnie cztery pola:
`id`, `claim_type` (nazwa wariantu `ClaimType`), `content` oraz `status`
(nazwa wariantu `EpistemicStatus`).

### Serwer i katalog metod {#server-and-method-catalogue}

`new_server()` zwraca pusty `TheoryInteropServer`.
`handle_request(&mut server, req)` (opakowana przez `serve_request`, która jest
reeksportowana w korzeniu modułu parasolowego `core.theory_interop`) przekazuje
jedno żądanie i zwraca odpowiedź.

| Metoda | Parametry | Pomyślny wynik JSON |
| --- | --- | --- |
| `theory/list` | Obiekt JSON (`{}`) | Tablica zarejestrowanych nazw teorii w kolejności ładowania |
| `theory/load` | `name`, `body` | `{ "loaded": true, "name": "...", "handle": <Int> }` |
| `theory/audit` | `theory` | `theory`, liczniki (`claims`, `dependencies`, `status_changes`, `circular_dependencies`, `dangling_references`) i `health` (audytuje własnościową migawkę) |
| `claim/translate` | `source`, `target`, opcjonalne `map` | `optimistic_count`, `conservative_count`, `obstruction_avg`, `obstruction_max`, `quality` |
| `theory/coherence` | `pairs` | `{ "coherent": true, "global_quality": ..., "violations": [] }` lub `{ "coherent": false, "severity": ..., "violation_count": ... }` |
| `meta/audit` | Obiekt JSON (`{}`) | Wynik audytu wbudowanej teorii `T_meta` |

**Kody błędów zwracane przez dyspozytor:**

| Kod | Znaczenie |
| --- | --- |
| `-32601` | Nieznana metoda |
| `-32602` | Nieprawidłowe lub zniekształcone parametry, zduplikowana nazwa teorii lub odwzorowanie twierdzeń spoza zakresu |
| `1001` | Nie znaleziono nazwanej teorii w rejestrze |
| `1002` | Żądana para teorii nie ma zarejestrowanego tłumaczenia podczas `theory/coherence` |

Przykładowy ładunek parametrów `theory/load`:

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## Mosty międzyframeworkowe (`core.theory_interop.bridges`) {#cross-framework-bridges-core-theoryinterop-bridges}

`core.theory_interop.bridges` rejestruje kierunkowe pakiety znaczników
tłumaczenia jako zunifikowane wpisy `MoritaBridgePair` audytowane przez
`verum audit --bridge-discharge`.

| Element | Sygnatura / Wartość | Semantyka |
| --- | --- | --- |
| `MoritaBridgePair` | `{ public forward_framework, public inverse_framework, public verdict: TranslationVerdict, public forward_markers: Int, public inverse_markers: Int }` | Rekord metadanych dwukierunkowej pary mostów |
| `is_morita_equivalent` | `fn(pair: MoritaBridgePair) -> Bool` | `true` wtedy i tylko wtedy, gdy `pair.verdict` to `TranslationVerdict.Morita` |
| `bridge_admits_round_trip` | `fn(pair: MoritaBridgePair) -> Bool` | Deleguje do `verdict_admits(pair.verdict)` |
| `marker_pairing_balanced` | `fn(pair: MoritaBridgePair) -> Bool` | `true` wtedy i tylko wtedy, gdy `pair.forward_markers == pair.inverse_markers` |
| `bridge_round_trip_property` | `axiom` `@framework(diakrisis, ...)` | Ogólne twierdzenie o poprawności stwierdzające zrównoważone parowanie i dopuszczalny cykl w obie strony |
| `MORITA_PAIR_OC_DC` | `forward: "oc_articulation"`, `inverse: "dc_enactment"`, znaczniki `1` / `1` | Zarejestrowana para Mority AC/OC |
| `MORITA_PAIR_OWL2_HTT` | `forward: "owl2_fs"`, `inverse: "lurie_htt"`, znaczniki `31` / `31` | Zarejestrowana para Mority OWL 2 ↔ HTT dla rozstrzygalnego fragmentu DL |
| `registered_morita_pairs` | `fn() -> List<MoritaBridgePair>` | Zwraca `[MORITA_PAIR_OC_DC, MORITA_PAIR_OWL2_HTT]` |

### `bridges.owl2_to_htt` i `bridges.htt_to_owl2` {#bridges-owl2tohtt-and-bridges-htttoowl2}

Most w przód (`owl2_to_htt.vr`) odwzorowuje operatory OWL 2 Direct Semantics
(`core.math.frameworks.owl2_fs`) na kategorialne obrazy Lurie HTT (presnopy,
monomorfizmy, pary sprzężone, granice/kogranice oraz funktory wzbogacone), a
most odwrotny (`htt_to_owl2.vr`) odwzorowuje te obrazy HTT z powrotem na
przeciwobrazy OWL 2 dla rozstrzygalnego fragmentu DL. Oba mosty deklarują
**31 sparowanych publicznych aksjomatów tłumaczenia** zgodnych z
`MORITA_PAIR_OWL2_HTT` (`forward_markers: 31`, `inverse_markers: 31`) na
sześciu poziomach: 5 aksjomatów klas, 6 aksjomatów właściwości
obiektowych, 8 aksjomatów flag charakterystycznych, 7 aksjomatów wyrażeń
klasowych, 2 aksjomaty indywiduów oraz 3 aksjomaty właściwości danych
(`DataProperty`, `DataSomeValuesFrom` i `DataAllValuesFrom`).

Każdy aksjomat zarówno w `owl2_to_htt.vr`, jak i w `htt_to_owl2.vr`
jest sparametryzowany świadkiem nad protokołem OWL 2 `Interpretation`
oraz wyrażeniami źródłowymi z niewakuacyjnymi klauzulami `ensures`
bramkowanymi przez `Interpretation`.

:::note{title="Zakres fragmentu OWL 2 ↔ HTT"}
Równoważność Mority jest wierna dla fragmentu OWL 2 DL Direct Semantics
bez wstrzykiwania założenia zamkniętego świata; wyższe obiekty HTT
spoza rozstrzygalnego fragmentu DL są jedynie aproksymowane.
:::

### `bridges.oc_dc_bridge` {#bridges-ocdcbridge}

Operuje na `Articulation` i `Enactment` z `core.action`:

| Element | Rodzaj / Sygnatura | Semantyka |
| --- | --- | --- |
| `translate` | `fn(alpha: Articulation) -> Enactment` | Lewy funktor sprzężony `epsilon(alpha)` |
| `inverse` | `fn(e: Enactment) -> Articulation` | Prawy funktor sprzężony `alpha_of(e)` |
| `canonicalize` | `fn(alpha: Articulation) -> Articulation` | Tożsamościowy reprezentant kanoniczny na bieżącym fragmencie |
| `GaugeDecision` | `Equivalent { canonical_rep } \| Distinct { left_normal, right_normal }` | Konstruktywny świadek równoważności/rozdzielenia |
| `decide_gauge_on_fragment` | `fn(alpha_1: Articulation, alpha_2: Articulation) -> GaugeDecision` | Konstruktywnie porównuje skanonizowane artykulacje |
| `GaugeVerdict` | `Decidable \| SemiDecidable \| Undecidable` | Operacyjna klasyfikacja rozstrzygalności |
| `gauge_verdict_for` | `fn(_alpha_1: &Articulation, _alpha_2: &Articulation) -> GaugeVerdict` | Zwraca obecnie zachowawczo `GaugeVerdict.SemiDecidable` dla każdej pary |
| `RoundTripCertificate`, `Sigma1Certificate`, `UndecidabilityReduction` | Rekordy świadków | Ustrukturyzowani świadkowie dla aksjomatów rozdziału 16 Diakrisis (`round_trip_property`, `gauge_decidability_finite`, `gauge_semi_decidability_recursive`, `gauge_undecidable_general`) |

## Współrzędne MSFS i algebra liczb porządkowych (`core.theory_interop.coord`) {#msfs-coordinates-and-ordinal-algebra-core-theoryinterop-coord}

### `Ordinal` {#ordinal}

`Ordinal` koduje przeliczalne liczby porządkowe postaci `ω · n + k` poniżej
`ε_0` za pomocą `{ public omega_coefficient: Int, public finite_offset: Int }`, uporządkowane
leksykograficznie. Obie składowe muszą być nieujemne; konstruktory
zachowują surowe dane wejściowe `Int` na potrzeby diagnostyki, natomiast
nieprawidłowe pary ujemne nie mają porządku porządkowego ani poprawnej etykiety.

| Funkcja | Sygnatura | Semantyka |
| --- | --- | --- |
| `ord_zero` | `fn() -> Ordinal` | `0` (`omega_coefficient: 0, finite_offset: 0`) |
| `ord_finite` | `fn(n: Int) -> Ordinal` | Skończona liczba porządkowa `n` |
| `ord_omega` | `fn() -> Ordinal` | `ω` (`omega_coefficient: 1, finite_offset: 0`) |
| `ord_omega_plus` | `fn(k: Int) -> Ordinal` | `ω + k` |
| `ord_omega_times` | `fn(n: Int) -> Ordinal` | `ω · n` |
| `ord_omega_times_plus` | `fn(n: Int, k: Int) -> Ordinal` | `ω · n + k` |
| `ord_lt` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Leksykograficzny porządek ostry (`omega_coefficient`, następnie `finite_offset`); `false`, jeśli którykolwiek operand ma składową ujemną |
| `ord_eq` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Strukturalna równość po składowych (włącznie z parami nieprawidłowymi) |
| `ord_max` | `fn(a: Ordinal, b: Ordinal) -> Ordinal` | Maksimum leksykograficzne; propaguje nieprawidłowy operand, jeśli jedna ze stron jest nieprawidłowa |
| `ord_is_finite` | `fn(o: Ordinal) -> Bool` | `true` wtedy i tylko wtedy, gdy `o` jest poprawne i `o.omega_coefficient == 0` |
| `ord_is_transfinite` | `fn(o: Ordinal) -> Bool` | `true` wtedy i tylko wtedy, gdy `o` jest poprawne i `o.omega_coefficient > 0` |
| `ord_as_text` | `fn(o: Ordinal) -> Text` | Renderuje `"0"`, `"2"`, `"12"`, `"ω"`, `"ω+1"`, `"ω·2+1"` itd., albo `"invalid"`, gdy którakolwiek składowa jest ujemna |

### `MsfsLabel`, `MsfsCoordOrigin`, `MsfsCoord` i `MsfsTheoremCoord` {#msfslabel-msfscoordorigin-msfscoord-and-msfstheoremcoord}

Deklaracje współrzędnych rozróżniają pochodzenie etykiety `(ν, τ)` frameworku
(`tau == true` dla intensjonalnego, `false` dla ekstensjonalnego) zamiast
wytwarzać zapasową etykietę dla nieznanych frameworków:

- `MsfsLabel { public ordinal: Ordinal, public tau: Bool }` — poprawna
  etykieta współrzędnych `(ν, τ)`.
- `MsfsCoordOrigin` — `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`.
- `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }` — łączy nazwę
  frameworku z jego pochodzeniem (`msfs_coord(framework, ordinal, tau)`
  konstruuje wpis `MsfsCoordOrigin.Supplied`; `coord_of(articulation)`
  wyszukuje framework artykulacji we wbudowanym katalogu).
- Akcesory: `coord_framework(c) -> Text`,
  `coord_origin(c) -> MsfsCoordOrigin`,
  `coord_label(c) -> Maybe<MsfsLabel>` (zwraca `Maybe.None` dla
  `Unregistered`, `MetaClassifier` lub dostarczonych nieprawidłowych ujemnych
  liczb porządkowych), `coord_as_text(c) -> Text` oraz `coord_eq(a, b) -> Bool`.
- `auto_induced_epsilon_coord(c)` zachowuje tę samą wartość `MsfsCoord`
  (zweryfikowane przez `auto_induced_epsilon_coord_preserves(c)`).

| Framework | Pochodzenie / ν | τ |
| --- | --- | --- |
| `diakrisis` | `MetaClassifier` (etykieta nie ma zastosowania) | — |
| `actic.raw`, `zfc_two_inacc`, `hott`, `cubical`, `mltt`, `cic`, `eff`, `diakrisis_*`, `msfs_*` | `Catalogue(0)` | ekstensjonalny (`false`) |
| `bounded_arithmetic_v_0` .. `bounded_arithmetic_i_delta_0` | `Catalogue(0)` .. `Catalogue(5)` | ekstensjonalny (`false`) |
| `owl2_fs` | `Catalogue(1)` | intensjonalny (`true`) |
| `petz_classification` | `Catalogue(2)` | ekstensjonalny (`false`) |
| `arnold_catastrophe` | `Catalogue(2)` | intensjonalny (`true`) |
| `lurie_htt` | `Catalogue(ω)` | intensjonalny (`true`) |
| `connes_reconstruction` | `Catalogue(ω)` | ekstensjonalny (`false`) |
| `baez_dolan` | `Catalogue(ω + 1)` | intensjonalny (`true`) |
| `schreiber_dcct` | `Catalogue(ω + 2)` | intensjonalny (`true`) |
| Dowolna inna nazwa frameworku | `Unregistered` (`coord_label` zwraca `Maybe.None`) | — |

`MsfsTheoremCoord { dependencies: List<MsfsCoord>, dependency_max: Maybe<MsfsLabel> }`
agreguje wieloframeworkowe zależności twierdzenia przez
`theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord` i renderuje je
przez `theorem_coord_as_text(t)`:

- `dependency_coords(t) -> List<MsfsCoord>` zwraca wejściowe współrzędne
  w kolejności (włącznie z powtórzeniami i pochodzeniem).
- `dependency_label(t) -> Maybe<MsfsLabel>` zwraca `Maybe.Some` z
  maksimum porządkowym (`ord_max`) i koniunkcją `tau` dla wszystkich
  danych wejściowych, gdy `coords` jest niepuste i każda zależność ma poprawną
  wartość `coord_label`; puste wejście lub dowolna nieoznaczona bądź nieprawidłowa
  zależność daje `Maybe.None`. To zwinięcie oblicza górne ograniczenie zależności
  i nigdy nie ustanawia minimum sądu (`minimum_status=unproven`).

### `TranslationVerdict` {#translationverdict}

`TranslationVerdict` (`Morita`, `Strong`, `Moderate`, `Weak`, `Untranslatable`;
implementuje `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`, `Debug`) klasyfikuje
wynik przeszkody przez `verdict_of(obstruction: Float)`. `verdict_as_text`
renderuje znaczniki małymi literami (`"morita"`, `"strong"`, `"moderate"`,
`"weak"`, `"untranslatable"`), a `verdict_admits` zwraca `true` dla każdego
wariantu poza `Untranslatable`.

| Przeszkoda | `TranslationVerdict` | `verdict_admits` |
| --- | --- | --- |
| `<= 0.0` | `TranslationVerdict.Morita` | `true` |
| `(0.0, 0.05]` | `TranslationVerdict.Strong` | `true` |
| `(0.05, 0.20]` | `TranslationVerdict.Moderate` | `true` |
| `(0.20, 0.50]` | `TranslationVerdict.Weak` | `true` |
| `> 0.50` | `TranslationVerdict.Untranslatable` | `false` |

## Domknięcie kongruencyjne (`core.theory_interop.congruence_closure`) {#congruence-closure-core-theoryinterop-congruenceclosure}

`core.theory_interop.congruence_closure` implementuje procedurę domknięcia
kongruencyjnego termów gruntowych **Nieuwenhuisa–Oliverasa** nad
`core.collections.union_find.UnionFindInt`. Uzupełnianie Knutha–Bendixa jest
celowo pomijane, ponieważ może rozbiegać; domknięcie kongruencyjne z tablicą
sygnatur nad skończonym DAG-iem termów gruntowych zawsze kończy się w co
najwyżej `O(|terms|)` rundach (każda runda haszuje sygnatury termów
niestałych `"symbol|c0,c1,..."` w czasie `O(|terms| · α(|terms|) · arity_avg · log|terms|)`).

### Dokumentacja API {#api-reference}

| Typ / Funkcja | Sygnatura / Pola | Semantyka |
| --- | --- | --- |
| `Term` | `{ id: Int, symbol: Text, args: List<Int>, arity: Int }` *(pola prywatne)* | Węzeł w DAG-u termów gruntowych indeksowanym liczbami całkowitymi (`0..n`) |
| `term_new` | `fn(id: Int, symbol: Text, args: List<Int>) -> Term` | Konstruuje term i buforuje `arity` |
| `term_is_constant` | `fn(t: Term) -> Bool` | `true` wtedy i tylko wtedy, gdy `t.arity == 0` |
| `term_syntactic_eq` | `fn(a: Term, b: Term) -> Bool` | Równość syntaktyczna przed domknięciem po `symbol`, `arity` i `args` |
| `Equation` | `{ lhs: Int, rhs: Int }` *(pola prywatne)* | Równość wejściowa `lhs ≡ rhs` nad identyfikatorami termów |
| `equation_new` | `fn(lhs: Int, rhs: Int) -> Equation` | Konstruuje równanie |
| `EquationSet` | `{ terms: List<Term>, equations: List<Equation> }` *(pola prywatne)* | Pełne skończone uniwersum termów i równań do domknięcia |
| `equation_set_new` | `fn(terms: List<Term>, equations: List<Equation>) -> EquationSet` | Konstruuje zbiór równań |
| `CongruenceClosure` | `{ uf: UnionFindInt, iterations_to_fixpoint: Int }` *(pola prywatne)* | Końcowe klasy równoważności i liczba iteracji do punktu stałego |
| `congruence_close` | `fn(eqs: EquationSet) -> CongruenceClosure` | Zasiewa `UnionFindInt` za pomocą `eqs.equations` i iteruje scalenia tablicy sygnatur do punktu stałego |
| `closure_representative` | `fn(c: &CongruenceClosure, t_id: Int) -> Int` | Kanoniczny identyfikator reprezentanta klasy równoważności `t_id` |
| `closure_merged` | `fn(c: &CongruenceClosure, t1_id: Int, t2_id: Int) -> Bool` | `true` wtedy i tylko wtedy, gdy `t1_id` i `t2_id` współdzielą reprezentanta |

Aksjomaty granicy zaufania `@framework(diakrisis, ...)` w
`congruence_closure.vr`: `congruence_close_terminates`,
`congruence_close_sound`, `congruence_close_complete` oraz
`gauge_decidability_via_congruence_closure`.

### Przykład: wyprowadzenie `f(a) ≡ f(b)` z `a ≡ b` {#example-deriving-f-a-f-b-from-a-b}

```verum
mount core.theory_interop.congruence_closure.{
    closure_merged,
    congruence_close,
    equation_new,
    equation_set_new,
    term_new,
};

fn main() {
    let t_a  = term_new(0, "a", []);
    let t_b  = term_new(1, "b", []);
    let t_fa = term_new(2, "f", [0]);
    let t_fb = term_new(3, "f", [1]);

    let eqs = equation_set_new([t_a, t_b, t_fa, t_fb], [equation_new(0, 1)]);
    let closure = congruence_close(eqs);
    assert(closure_merged(&closure, 2, 3));
}
```

## Status {#status}

| Plik | Status | Uwagi |
| --- | --- | --- |
| `core.vr` | **partial** | [core-tests/theory_interop/core](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/core) obejmuje `TheoryRegistry`, `load_theory`, `translate`, `check_coherence`, `audit_theory`, `audit_meta` oraz funkcje pomocnicze werdyktów |
| `protocol.vr` | **partial** | [core-tests/theory_interop/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/protocol) obejmuje parsery parametrów JSON-RPC 2.0, wszystkie sześć metod serwera oraz ścieżki błędów `-32601`/`-32602`/`1001`/`1002` |
| `congruence_closure.vr` | **partial** | [core-tests/theory_interop/congruence_closure](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/congruence_closure) obejmuje konstruktory `Term`, równość składniową, propagację kongruencji Nieuwenhuisa–Oliverasa oraz zbieżność do punktu stałego |
| `coord.vr` | **partial** | `TranslationVerdict` ([core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord)) i `Ordinal` ([core-tests/theory_interop/coord_ordinal](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord_ordinal)) przechodzą w interpreterze; zestawy `MsfsCoord` / `MsfsTheoremCoord` są śledzone osobno |
| `bridges/` | **complete** | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) obejmuje `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT` oraz `registered_morita_pairs()`, a [core-tests/theory_interop/bridges/oc_dc_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges/oc_dc_bridge) obejmuje `translate`, `inverse`, `canonicalize` oraz `decide_gauge_on_fragment`; `htt_to_owl2` jest wierny dla rozstrzygalnego fragmentu DL z 31 sparametryzowanymi świadkiem znacznikami odwrotnymi sparowanymi 1-do-1 z `owl2_to_htt` |

## Zobacz także {#see-also}

- **[Biblioteka standardowa → math](/pl/docs/stdlib/math)** — bazowe konstrukcje ∞-toposu, rozszerzeń Kana, epistemiczne i Giry'ego.
- **[Biblioteka standardowa → action](/pl/docs/stdlib/action)** — typy `Articulation` i `Enactment` używane przez `oc_dc_bridge` oraz `coord`.
- **[Biblioteka standardowa → proof](/pl/docs/stdlib/proof)** — certyfikaty dowodowe dla przetłumaczonych twierdzeń.
- **[Weryfikacja → proofs](/pl/docs/verification/proofs)** — jak przetłumaczone twierdzenia pojawiają się jako deklaracje `theorem` w Verum.
- **[Weryfikacja → MSFS coord](/pl/docs/verification/msfs-coord)** — operacyjne audyty spójności współrzędnych.
- **[Weryfikacja → OWL 2](/pl/docs/verification/owl2)** — strona OWL 2 mostu `owl2_to_htt`.
- **[Weryfikacja → framework axioms](/pl/docs/verification/framework-axioms)** — audyt granic `@framework` i `@framework_translate`.
- **[Weryfikacja → actic-dual](/pl/docs/verification/actic-dual)** — dualizm AC/OC realizowany przez `oc_dc_bridge`.
- **[Przepisy → wnioskowanie OWL 2](/pl/docs/cookbook/owl2-reasoning)** — kompleksowy przykład wnioskowania ontologicznego.
