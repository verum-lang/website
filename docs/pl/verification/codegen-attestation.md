---
sidebar_position: 11
title: "Atestacja generowania kodu — weryfikowana kompilacja w stylu CompCert"
description: "Atestacja rozstrzygnięcia przez jądro dla każdego z sześciu przebiegów generowania kodu, śledząca statusy Discharged, DischargedByFramework, AdmittedWithIou oraz NotYetAttested."
slug: "/pl/docs/verification/codegen-attestation"
locale: "pl"
canonicalId: "verification/codegen-attestation"
canonicalSha256: "9aa1cb8f725cb000"
---

# Atestacja generowania kodu — weryfikowana kompilacja w stylu CompCert {#codegen-attestation-compcert-style-verified-compilation}

Dowód twierdzenia `theorem T` jest poprawny tylko tak daleko, jak
poprawny jest *kompilator*, który wytworzył uruchomiony plik binarny.
Potok weryfikacji Verum prowadzi dowody przez `verum_kernel`; potok
generowania kodu (VBC → LLVM → kod maszynowy) prowadzi je przez sześć
kanonicznych przebiegów. **Atestacja generowania kodu** to powierzchnia
audytowa śledząca *dla każdego przebiegu*, czy jego niezmiennik
zachowania semantyki jest rozstrzygnięty przez jądro, przyjęty z
opublikowanym zobowiązaniem IOU, czy nieatestowany (`NotYetAttested`).

Dyscyplina ta wzoruje się na **CompCert** (Leroy 2009), który dołącza
do każdego przebiegu *twierdzenia symulacyjne* dowodzące, że dana faza
kompilatora zachowuje obserwowalne zachowanie. Manifest atestacji Verum
w `verum_kernel::codegen_attestation` rejestruje dla każdego przebiegu
jego niezmiennik, zobowiązanie dowodowe oraz status rozstrzygnięcia,
dzięki czemu przebiegi mogą kolejno przechodzić od przyjętych
zobowiązań IOU do cytowanych dowodów z frameworków lub dowodów
rozstrzygniętych przez jądro.

Niniejsza strona dokumentuje sześć identyfikatorów przebiegów, cztery
statusy atestacji, rekord `PassAttestation` wraz ze schematem JSON
oraz bramkę audytu.

## Szybki start {#quick-start}

Zamodeluj status atestacji dla każdego przebiegu rejestrowany w kanonicznych przebiegach generowania kodu Verum:

```verum
/// Model the pass attestation status checked across Verum's canonical codegen passes.
type AttestationStatus is Verified | Skipped | Deferred | Failed(Text);

type PassRecord is {
    pass_name: Text,
    status: AttestationStatus,
};

fn is_green(rec: &PassRecord) -> Bool {
    rec.status is AttestationStatus.Verified
}

fn main() {
    let rec = PassRecord { pass_name: "vbc_lower", status: AttestationStatus.Verified };
    assert(is_green(&rec));
    print(f"codegen-attestation {rec.pass_name}: verified");
}
```

## 1. Sześć kanonicznych przebiegów generowania kodu {#1-the-six-canonical-codegen-passes}

Potok generowania kodu AOT w Verum przechodzi przez sześć kanonicznych
przebiegów:

```text
   kod bajtowy VBC
        ↓
   ┌─[1]──────────────────────┐
   │  VbcLowering             │  TypedAST / VBC IR → LLVM IR
   └──────────────────────────┘
        ↓
   ┌─[2]──────────────────────┐
   │  SsaConstruction         │  mem-to-reg / SSA
   └──────────────────────────┘
        ↓
   ┌─[3]──────────────────────┐
   │  RegisterAllocation      │  ogólny niezmiennik regalloc
   └──────────────────────────┘
        ↓
   ┌─[4]──────────────────────┐
   │  LinearScanRegalloc      │  alokator linear-scan
   └──────────────────────────┘
        ↓
   ┌─[5]──────────────────────┐
   │  LlvmEmission            │  końcowa postać LLVM IR
   └──────────────────────────┘
        ↓
   ┌─[6]──────────────────────┐
   │  MachineCodeEmission     │  granica czarnej skrzynki LLVM
   └──────────────────────────┘
        ↓
   natywny plik binarny
```

Każdy wpis w `CodegenPassId` niesie *niezmiennik symulacyjny*
stwierdzający, że przebieg zachowuje obserwowalne zachowanie,
sparowany z intrinzykiem rozstrzygnięcia jądra o nazwie
`kernel_<pass_tag>_preserves_semantics` oraz modułem cytowania w
`core/verify/codegen_soundness/<pass_tag>.vr`.

| Przebieg | Znacznik | Implementacja | Intrinzyk jądra |
|---|---|---|---|
| Obniżanie VBC | `vbc_lowering` | `verum_codegen::llvm::vbc_lowering` | `kernel_vbc_lowering_preserves_semantics` |
| Konstrukcja SSA | `ssa_construction` | LLVM `mem2reg` (delegowane) | `kernel_ssa_construction_preserves_semantics` |
| Alokacja rejestrów | `register_allocation` | niezmiennik ogólny | `kernel_register_allocation_preserves_semantics` |
| Alokator rejestrów Linear-Scan | `linear_scan_regalloc` | domyślny alokator | `kernel_linear_scan_regalloc_preserves_semantics` |
| Emisja LLVM IR | `llvm_emission` | ogon potoku AOT | `kernel_llvm_emission_preserves_semantics` |
| Emisja kodu maszynowego | `machine_code_emission` | backend LLVM (czarna skrzynka) | `kernel_machine_code_emission_preserves_semantics` |

Granica `MachineCodeEmission` stanowi *przejście zaufania* — poza tym
punktem praca odbywa się wewnątrz LLVM, który leży poza bazą TCB
Verum. Atestacja w tym przebiegu jest więc *znacznikiem granicy*
(którego ładunek mówi „w tym punkcie ufamy LLVM"), a nie dowodem
wewnętrznego rozstrzygnięcia.

## 2. Cztery statusy atestacji {#2-the-four-attestation-statuses}

`AttestationStatus` jest aliasem typu dla kanonicznego wyliczenia
[`DischargeStatus`](./trusted-kernel.md) współdzielonego z manifestem
`kernel_v0`. Stanowi to pojedyncze źródło prawdy we wszystkich
manifestach Verum śledzących rozstrzyganie poprawności.

`DischargeStatus` ma cztery konstruktory:

| Status | Ładunek | Znaczenie |
|---|---|---|
| `Discharged` | — | Udowodniony wewnętrznie przez jądro. |
| `DischargedByFramework` | `{ lemma_path, framework, citation }` — np. `lemma_path = "core.verify.kernel_v0.lemmas.beta.church_rosser_confluence"`, `framework = "mathlib4"`, `citation = "Mathlib.Computability.Lambda.ChurchRosser"`. | Rozwiązany przez zarejestrowany framework nadrzędny. |
| `AdmittedWithIou` | `{ iou }` — identyfikator nazwanego, lecz nierozwiązanego zobowiązania. | Jawnie przyjęta luka; nie przechodzi czystego audytu. |
| `NotYetAttested` | — | Brak zapisanej atestacji; zaufanie wyłącznie przez przegląd kodu. |

| Status | Czysty audyt | Znaczenie |
|--------|:------------:|-----------|
| `Discharged` | Tak | Przebieg niesie dowód symulacyjny *rozstrzygnięty przez jądro*. Powiązane zobowiązanie dowodowe zostało zmechanizowane i ponownie sprawdzone przez zaufaną bazę. |
| `DischargedByFramework` | Tak | Zobowiązanie IOU przebiegu jest **rozwiązane** przez zweryfikowany dowód nadrzędny w zarejestrowanym frameworku (CompCert / Vellvm / Beringer-Stark / Poletto-Sarkar / Wang-Wilke-Leroy). Trójka cytowania `(lemma_path, framework, citation)` przypina konkretny artefakt nadrzędny, który recenzent może niezależnie zweryfikować. **Akceptowalne na L4.** |
| `AdmittedWithIou { iou }` | Nie | Przebieg jest przyjęty z *nazwanym, lecz nierozwiązanym* zobowiązaniem IOU dotyczącym własności strukturalnej. Ładunek `iou` nazywa brakujący lemat — otwarcie wskazuje lukę i nie jest akceptowalny na L4 bez przypiętego cytowania nadrzędnego lub dowodu jądra. |
| `NotYetAttested` | Nie | Przebieg nie ma *żadnej* atestacji — zaufanie wyłącznie przez przegląd kodu. |

### 2.1 Cykl życia rozstrzygnięcia {#2-1-the-discharge-lifecycle}

```text
   NotYetAttested   →   AdmittedWithIou    →   DischargedByFramework  →  Discharged
   (brak dowodu)        (nazwane, lecz         (rozwiązane przez          (udowodnione,
                         nierozwiązane IOU)     cytowany dowód)            sprawdzone przez jądro)
   zaufanie przez       jawna luka z           delegacja zaufania         nośna zgodność
   przegląd kodu        brakującym lematem     akceptowalna na L4         z CompCert
```

Każde przejście redukuje powierzchnię rozszerzenia zaufania o jeden
poziom. Predykat `is_audit_clean()` zwraca `true` dla dwóch stanów po
prawej stronie; oba są akceptowalne na poziomie L4 dla *czystego*
werdyktu bramki audytu.

Każdy przebieg w `verum_kernel::codegen_attestation::manifest()` nosi
status `AdmittedWithIou` z konkretnym zobowiązaniem IOU z literatury
(CompCert §5.2, Beringer-Stark 2002 §3, George-Appel 1996 §6,
Poletto-Sarkar 1999 §3, Mössenböck-Pfeiffer 2002 §4, Vellvm POPL 2012
§4–5 oraz Wang-Wilke-Leroy POPL 2020 §6) i pasującą deklaracją
`core/verify/codegen_soundness/<tag>.vr`. Awans do
`DischargedByFramework` wymaga przypięcia każdego cytowania
nadrzędnego jako ustrukturyzowanej trójki
`(lemma_path, framework, citation)`.

Jako przykład praktyczny wpisów `DischargedByFramework`, manifest
`kernel_v0` rejestruje sześć reguł rozstrzygniętych przez framework —
`K-Pi-Form`, `K-Lam-Intro`, `K-App-Elim`, `K-Beta`, `K-Eta` oraz
`K-Sub` — wraz z cytowaniami `mathlib4` / `lean4_stdlib`. Zob.
[kernel_v0](./kernel-v0.md) §7.

## 3. Rekord `PassAttestation` {#3-the-passattestation-record}

Każdy wpis w `verum_kernel::codegen_attestation::manifest()` jest
rekordem `PassAttestation` zawierającym cztery pola (przy czym
`kernel_intrinsic` jest wyliczane przez `pass.kernel_intrinsic_name()`
i dołączane do raportu audytu JSON):

| Pole | Rola |
|---|---|
| `pass` | Identyfikator `CodegenPassId` atestowanego przebiegu generowania kodu (`vbc_lowering`, `ssa_construction`, …). |
| `semantic_invariant` | Jednowierszowe sformułowanie obserwowalnego zachowania zachowywanego przez przebieg. |
| `proof_obligation` | Konkretne twierdzenie symulacyjne lub zobowiązanie graniczne wymagane do rozstrzygnięcia niezmiennika. |
| `status` | Status atestacji (`AttestationStatus`, alias dla `DischargeStatus`). |

Pole `proof_obligation` podaje formalny cel symulacyjny słowo w słowo
w raporcie audytu:

- **Obniżanie VBC**: dla każdego dobrze otypowanego termu AST `e` oraz
  kontekstu ewaluacji `K`, `K[e] ⇓ v` wtedy i tylko wtedy, gdy
  `lower(K)[lower(e)] ⇓ lower(v)` w semantyce operacyjnej VBC.
- **Konstrukcja SSA**: dla każdego miejsca `alloca` `a` podniesionego
  do wartości SSA `v`, odczyty zdominowane przez zapis definiujący `a`
  ewaluują do `store(v)` po `mem2reg`.
- **Alokacja rejestrów**: pokrycie zakresów żywotności / przedziałów
  każdego rejestru wirtualnego zgadza się z wejściowym przepływem
  danych w każdym punkcie programu.

Niezmienniki i zobowiązania pojawiają się w wynikach audytu dosłownie,
aby audytorzy mogli je badać bezpośrednio bez tłumaczenia.

## 4. Bramka audytu — `verum audit --codegen-attestation` {#4-the-audit-gate-verum-audit-codegen-attestation}

Polecenie `verum audit --codegen-attestation` odczytuje
`verum_kernel::codegen_attestation::manifest()`, sprawdza krzyżowo,
czy każdy nieoczekujący wpis posiada zarówno pasujący plik cytowania
`core/verify/codegen_soundness/<tag>.vr`, jak i zarejestrowany
dyspozytor intrinzyka `kernel_<tag>_preserves_semantics`, wypisuje
podsumowanie tekstowe lub JSON (`--format plain|json`) oraz zapisuje
`target/audit-reports/codegen-attestation.json` (`schema_version: 2`):

```text
$ verum audit --codegen-attestation

codegen-pass kernel-discharge attestations
─────────────────────────────────────────────────────────────────
Total passes:        6
Attested:            0 (0%)
Admitted with IOU:   6 (100%)
Not yet attested:    0 (0%)

  - VBC Lowering              admitted_with_iou
       IOU: Leroy, X. (2009). ... Cited at core/verify/codegen_soundness/vbc_lowering.vr.
       invariant: TypedAST → VBC bytecode preserves operational semantics ...
  - SSA Construction          admitted_with_iou
  - Register Allocation       admitted_with_iou
  - Linear-Scan Regalloc      admitted_with_iou
  - LLVM IR Emission          admitted_with_iou
  - Machine-Code Emission     admitted_with_iou

[ok] cross-check: every non-pending pass has a matching .vr citation + kernel dispatcher
```

Raport JSON zapisuje pola `schema_version`, `kernel_version`,
`pass_count`, `attested_count`, `admitted_count`, `pending_count`,
`all_attested_claim_supported`, `vr_citations_missing`,
`dispatchers_missing`, `cross_check_passed` oraz pełną tablicę dla
poszczególnych przebiegów (`pass`, `display_name`, `kernel_intrinsic`,
`semantic_invariant`, `proof_obligation`, `status`, `iou`). Brakujące
cytowania `.vr` lub brakujące dyspozytory jądra powodują niezaliczenie
sprawdzenia krzyżowego.

## 5. Diagram delegacji zaufania {#5-the-trust-delegation-diagram}

Warstwa atestacji generowania kodu znajduje się *pomiędzy* dowodem
`theorem T` po stronie jądra a uruchomionym plikiem binarnym:

```text
   theorem T ─[ ponowne sprawdzenie jądra ]──► dowód przyjęty
                                                     │
                                                     │ użytkownik wywołuje verum build
                                                     ▼
   kod bajtowy VBC programu T
                │
                │  sześć przebiegów codegen, każdy z atestacją
                │  zachowania semantyki
                ▼
                ┌──────────────────────────────────────────┐
                │  Discharged            → dowód jądra     │
                │  DischargedByFramework → cytowany dowód  │
                │  AdmittedWithIou       → nazwane IOU     │
                │  NotYetAttested        → tylko przegląd  │
                └──────────────────────────────────────────┘
                │
                ▼
   uruchomiony plik binarny operacyjnie spełniający T
```

Plik binarny jest w pełni zweryfikowany wtedy i tylko wtedy, gdy
*każdy* przebieg zostaje rozstrzygnięty. W przeciwnym razie kronika
audytu jawnie rejestruje lukę — które przebiegi są rozstrzygnięte,
które delegują do cytowanych frameworków, które niosą zobowiązania
IOU, a które opierają się wyłącznie na przeglądzie kodu — dzięki
czemu granica zaufania pozostaje wyliczalna.

## 6. Dlaczego ma to znaczenie w praktyce {#6-why-this-matters-in-practice}

Bez atestacji generowania kodu luka „jądro przyjęło `T`, ale LLVM
mógł go błędnie skompilować" jest niewidoczna w kronice audytu. Błąd
(powiedzmy) w konstrukcji SSA cicho wytworzyłby plik binarny naruszający
`T`, mimo że `verum verify` zgłosiło sukces.

CompCert wykazał, że tę lukę można śledzić i zamykać osobno dla
każdego przebiegu w realistycznym kompilatorze języka C. Verum
stosuje tę samą dyscyplinę atestacji poszczególnych przebiegów do
potoku VBC → LLVM → kod maszynowy.

Rolą bramki audytu jest jawne rozliczanie granicy zaufania: audytorzy
czytający kronikę pliku binarnego zbudowanego przez Verum widzą, które
przebiegi mają rozstrzygnięte dowody, które niosą nazwane zobowiązania
IOU, a które polegają na przeglądzie kodu.

## 7. Powiązane bramki audytu mechanizacji {#7-the-mechanisation-roadmap}

Śledzenie mechanizacji w podziale na obszary rezyduje w
`verum_kernel::mechanisation_roadmap` oraz
`verum_kernel::codegen_attestation` i jest udostępniane poprzez trzy
flagi audytu:

- `verum audit --htt-roadmap` — tabela pokrycia mechanizacji teorii
  wyższych toposów Lurie'ego (Higher Topos Theory; `Mechanised`,
  `Partial`, `SkeletonOnly`, `AxiomCited`, `Pending`).
- `verum audit --ar-roadmap` — tabela pokrycia mechanizacji lokalnie
  prezentowalnych kategorii Adámka–Rosickiego.
- `verum audit --codegen-attestation` — śledzenie atestacji
  poszczególnych przebiegów generowania kodu (niniejsza bramka).

## 8. Odniesienia krzyżowe {#8-cross-references}

- [Zaufane jądro](./trusted-kernel.md) — warstwa rozstrzygania jądra,
  na której opiera się atestacja generowania kodu.
- [Architektura trójjądrowa](./two-kernel-architecture.md) —
  różnicowe sprawdzanie jądra.
- [Wieża refleksji](./reflection-tower.md) — warstwa metapoprawności.
- [Bramki poprawności](./soundness-gates.md) — formalizacja na
  poziomie predykatów.
- [Protokół audytu](../architecture-types/audit-protocol.md) — pełny
  katalog bramek audytu.
- [Architektura → generowanie kodu](../architecture/codegen.md) —
  potok generowania kodu na poziomie implementacji.
- [Architektura → kod bajtowy VBC](../architecture/vbc-bytecode.md) —
  wejście dla `VbcLowering`.
