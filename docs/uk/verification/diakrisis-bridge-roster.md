---
sidebar_position: 7
title: "Реєстр мостів Diakrisis"
description: "Інтерфейс межі довіри — явні, іменовані допуски, що виводять заблоковані препринтом теоретико-типові результати в ядро Verum."
locale: "uk"
canonicalId: "verification/diakrisis-bridge-roster"
canonicalSha256: "480f10170612960f"
slug: "/uk/docs/verification/diakrisis-bridge-roster"
---

# Реєстр мостів Diakrisis {#diakrisis-bridge-roster}

Механізм **мостів Diakrisis** робить залежності від препринтів у ядрі
Verum **явними на інтерфейсі ядра**, а не прихованими в тілах доведень.
Кожен допуск моста називає конкретний результат Diakrisis (номер параграфа +
номер теореми) і фіксується через аудиторський слід
[`BridgeAudit`](#bridgeaudit-api).

## Швидкий старт {#quick-start}

Змоделюйте запис реєстру мостів, що зіставляє кожен ідентифікатор моста з вердиктом його розв'язання:

```verum
/// Bridge witness record pairing a named bridge entry with its verification verdict.
type BridgeVerdict is Proved | Pending;

type BridgeEntry is {
    id: Text,
    verdict: BridgeVerdict,
};

fn count_proved(entries: &List<BridgeEntry>) -> Int {
    let mut n = 0;
    let mut i = 0;
    while i < entries.len() {
        if entries[i].verdict is BridgeVerdict.Proved {
            n = n + 1;
        }
        i = i + 1;
    }
    n
}

fn main() {
    let roster: List<BridgeEntry> = [
        BridgeEntry { id: "B01", verdict: BridgeVerdict.Proved },
        BridgeEntry { id: "B02", verdict: BridgeVerdict.Proved },
    ];
    let proved = count_proved(&roster);
    assert_eq(proved, 2);
    print(f"diakrisis-bridge roster proved = {proved}/{roster.len()}");
}
```

## Навіщо потрібні мости? {#why-bridges}

Коли ядро доведень натрапляє на теоретико-типове зобов'язання за межами свого
розв'язного фрагмента, бінарний вибір між **відхиленням** (доведення зазнає
невдачі) і **мовчазним допуском** (неявне припущення закриває ціль) неприйнятний
для аудитованого асистента доведень.

Іменовані допуски мостів надають третій варіант: ядро фіксує, ЯКИЙ саме
результат Diakrisis допускається, класифікує його алгоритмічний режим
розв'язності, формує структурований аудиторський слід і розкриває залежність
зовнішнім аудиторам через `verum audit --bridge-admits`.

## Реєстр {#roster}

Повний перелік допусків мостів у `verum_kernel::diakrisis_bridge::BridgeId`
дотримується трихотомії розв'язності Diakrisis §16 (`DecidableOnDConv`,
`UndecidableRequiresWitness` та `ConditionalAxiom`):

| `BridgeId` | Рядок аудиту | Режим розв'язності | Результат Diakrisis | Споживач у ядрі |
|---|---|---|---|---|
| `ConfluenceOfModalRewrite` | `diakrisis-16.10` | `DecidableOnDConv` | Теореми 16.5 і 16.10 (конфлюентність модального переписування на `D_conv`) | `verum_kernel::round_trip::canonical_form` |
| `QuotientCanonicalRepresentative` | `diakrisis-16.10-dconv` | `DecidableOnDConv` | Теореми 16.5 і 16.10 (канонічний представник фактора, обмежений `D_conv`) | `admit_quotient_canonical_representative` / `select_quotient_representative` |
| `GeneralGaugeEquivalenceWitness` | `diakrisis-16.7-witness` | `UndecidableRequiresWitness` | Теорема 16.7 (нерозв'язність загальної `~_gauge`) + Теорема 16.6 (`Σ₁`-перевірка свідка) | `admit_general_gauge_equivalence_with_witness` / `select_quotient_representative` |
| `CohesiveAdjunctionUnitCounit` | `diakrisis-14.3` | `ConditionalAxiom` | Теорема 14.3 (потрійне когезивне спряження `(∫ ⊣ ♭ ⊣ ♯)`) | `admit_cohesive_adjunction_unit_counit` |
| `EpsMuTauWitness` | `diakrisis-A-3` | `ConditionalAxiom` | Твердження 5.1 [C] / MSFS `(O-AC2)` / Аксіома A-3 (`τ`-свідок для `σ_α / π_α`) | `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final` |
| `DrakeReflectionExtended` | `diakrisis-131.L4` | `ConditionalAxiom` | Лема 131.L4 (розширене відбиття Дрейка вище `κ_2`) | `verum_kernel::universe_ascent::check_universe_ascent_v2` |

### Diakrisis 16.10 — Конфлюентність модального переписування {#diakrisis-16-10-confluence-of-modal-rewrite}

**Твердження** (за препринтом, у переказі): система переписування над
модальними операторами `Box`, `Diamond`, `Shape`, `Flat`, `Sharp` (когезивні
модальності) конфлюентна та канонізовна на збіжному фрагменті `D_conv`
(Означення 16.3a, Теореми 16.5 і 16.10). Два різні зведення терма з
модальностями в `D_conv` сходяться у спільному подальшому редукті.

**Чому заблоковано препринтом**: доведення спирається на взаємодію потрійного
когезивного спряження `(∫ ⊣ ♭ ⊣ ♯)` із правилом необхідності `Box`/`Diamond`,
для якого в ядрі бракує структурного алгоритму знаходження спільного редукта.
Препринт Diakrisis містить доведення; поки структурний алгоритм залишається
зовнішнім, ядро фіксує явний допуск моста.

**Де викликається**: `verum_kernel::round_trip::canonical_form` — коли бюджет
ітерацій (`CANONICALIZE_ITERATION_BUDGET = 64`) вичерпано,
`admit_confluence_of_modal_rewrite` записує
`BridgeId::ConfluenceOfModalRewrite` (`diakrisis-16.10`).

**Шлях підвищення**: заміна тіла `admit_confluence_of_modal_rewrite`
структурним обчисленням спільного редукта переводить раніше допущені точки
виклику з `audit = {diakrisis-16.10}` на `audit = {}`, монотонно звужуючи межу
довіри.

### Diakrisis 16.10 (`D_conv`) — Канонічний представник фактора {#diakrisis-16-10-dconv-quotient-canonical-representative}

**Твердження**: розв'язний вибір канонічного представника для
`Quotient(base, equiv)`, **суворо обмежений збіжним фрагментом `D_conv`**
(Означення 16.3a, Теореми 16.5 і 16.10).

**Важлива межа**: цей міст НЕ ПОВИНЕН цитувати Теорему 16.7. Теорема 16.7
доводить протилежне — загальна еквівалентність `~_gauge` алгоритмічно
нерозв'язна навіть для скінченно аксіоматизованих теорій (через
Новікова–Буна / Адяна–Рабіна). Загальні скінченно аксіоматизовані та рекурсивно
перелічувані задання відхиляються з помилкою
`QuotientSelectionError::UndecidableOutsideDConv` без зміни `BridgeAudit`.

**Передумови (`ConvergentFragmentCert`)**: `check_d_conv_membership` і
`admit_quotient_canonical_representative` перевіряють усі три вимоги Означення
16.3a перед записом `diakrisis-16.10-dconv`:

1. `presentation` — це `EquationalPresentation::GroundCongruenceClosure` або
   сертифікована `EquationalPresentation::ConvergentTrs` (орієнтовані правила,
   непорожній сертифікат конфлюентності та фундована міра завершення), але
   ніколи не `GeneralFinitelyAxiomatized` і не `RecursivelyEnumerable`.
2. `finite_skeleton_objects` — непорожній скінченний скелет об'єктів для
   `Syn_fin(α)`.
3. `gauge_orbit_bound` — додатна скінченна верхня межа для `|Orb_D(α)|`.

**Де викликається**: `admit_quotient_canonical_representative` та єдина точка
входу `select_quotient_representative` за `QuotientSelectionGate::ConvergentDConv`.

### Diakrisis 16.7 / 16.6 — Свідок загальної калібрувальної еквівалентності {#diakrisis-16-7-16-6-general-gauge-equivalence-witness}

**Твердження**: поза `D_conv` загальна еквівалентність `~_gauge` алгоритмічно
нерозв'язна (Теорема 16.7) і щонайбільше `Σ₁`-напіврозв'язна шляхом перевірки
явного скінченного сертифіката еквівалентності (Теорема 16.6).

**Валідація (`GaugeEquivalenceWitness`)**: викликачі поза `D_conv` передають
`GaugeEquivalenceWitness` із кінцями `(lhs, rhs)`, непорожніми
`forward_morphism` / `inverse_morphism` та оборотними 2-клітинними свідками
`left_round_trip_cell` / `right_round_trip_cell` (недоведені утворення
`CoreTerm::PathTy` та невідповідні кінці `Refl(_)` відхиляються з помилкою
`QuotientSelectionError::InvalidGaugeWitness` без зміни `BridgeAudit`).

**Де викликається**: `admit_general_gauge_equivalence_with_witness` та
`select_quotient_representative` за
`QuotientSelectionGate::ExplicitGaugeWitness`, із записом
`BridgeId::GeneralGaugeEquivalenceWitness` (`diakrisis-16.7-witness`).

### Diakrisis 14.3 — Одиниця/коодиниця когезивного спряження {#diakrisis-14-3-cohesive-adjunction-unit-counit}

**Твердження**: природність одиниці/коодиниці для потрійного когезивного
спряження `(∫ ⊣ ♭ ⊣ ♯)`.

**Чому заблоковано препринтом**: потрібна для згортання `Flat(Sharp(x))` і
`Sharp(Flat(x))` на відповідному боці спряження. Доведення міститься в
Diakrisis 14.3.

**Де викликається**: `admit_cohesive_adjunction_unit_counit` (не підключено в
`canonical_form`; зарезервовано для переписувань когезивного спряження).

### Diakrisis A-3 — τ-свідок K-Eps-Mu {#diakrisis-a-3-k-eps-mu-τ-witness}

**Твердження**: побудова `τ`-свідка для `σ_α / π_α` у правилі природності
`K-Eps-Mu` (Твердження 5.1 [C] / MSFS `(O-AC2)` / Аксіома A-3). Конкретно: для
заданих 2-функтора `M` та артикуляції `α` побудувати природну еквівалентність
`τ : ε ∘ M ≃ A ∘ ε`.

**Чому заблоковано препринтом**: свідок поєднує морфізм `Code_S` із
природністю `Perform_{ε_math}` через Аксіому A-3. Препринт містить повну
побудову; механізація всередині ядра очікується.

**Де викликається**: `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final`
записує `EpsMuTauWitness` (`diakrisis-A-3`) для нетотожних канонічних квадратів
природності після прийняття розв'язними структурними брамами.

**Покриття розв'язних брам**: брами збереження глибини, збереження вільних
змінних та інваріантності щодо β-нормалізації розв'язні й не викликають міст —
вони покривають базовий розв'язний фрагмент і тотожні підвыпадки
`K-Adj-Unit/Counit`.

### Diakrisis 131.L4 — Розширене відбиття Дрейка {#diakrisis-131-l4-extended-drake-reflection}

**Твердження**: відбиття Дрейка `κ_n → κ_n` на довільних недосяжних рівнях
`n ≥ 3`, вище точної межі `κ_2` з Теореми 134.T.

**Чому заблоковано препринтом**: Теорема 134.T встановлює, що універсуму `κ_2`
достатньо для моделі `(∞,2)`-стеків; Лема 131.L4 поширює замкненість щодо
відбиття Дрейка на вищі рівні вежі `κ` через багатокрокове піднесення, яке
залишається немеханізованим у ядрі.

**Де викликається**: `verum_kernel::universe_ascent::check_universe_ascent_v2`
допускає це для будь-якого піднесення за участю `KappaN(n)` при `n ≥ 3` або
багатокрокових стрибків `κ_s → κ_t` при `t > s + 1`.

## API `BridgeAudit` {#bridgeaudit-api}

Аудиторський слід представлено типом
`verum_kernel::diakrisis_bridge::BridgeAudit`. Його інтерфейс:

`BridgeAudit` — непрозорий збирач аудиту з такими операціями:

| Операція | Дія |
|---|---|
| `new()` | Створює порожній аудит. |
| `record(bridge, context)` | Фіксує допуск `bridge` у `context`. Ідемпотентно на парах `(bridge, context)`. |
| `admits()` | Повертає записані елементи `BridgeAdmit` у порядку додавання. |
| `is_decidable()` | Повертає `true` тоді й лише тоді, коли слід аудиту порожній (допуски мостів не фіксувалися). |
| `bridges()` | Повертає відсортований список унікальних ідентифікаторів `as_audit_str()`, записаних у цьому сліді. |

**Інваріант ідемпотентності**: `record(bridge, ctx)` ідемпотентно на парах
`(bridge, context)`. Один і той самий міст із тієї самої точки виклику
фіксується одноразово.

**Інваріант розв'язності**: `audit.is_decidable() == audit.admits().is_empty()`.
Запуск, який завершується у межах розв'язного фрагмента, залишає аудит
порожнім.

## Інваріант суворого посилення {#strict-stronger-invariant}

Кожен перевіряльник із розширенням мостів **суворо сильніший** за базовий
розв'язний фрагмент:

> ∀ пара `p`, прийнята базовим розв'язним перевіряльником, також приймається
> перевіряльником із мостами за порожнього аудиту
> (`audit.is_decidable() == true`).

Пари, що потребують допуску моста, формують **непорожні сліди аудиту**. Межа
довіри монотонно звужується в міру заміни мостів структурними алгоритмами в
ядрі.

## Робочий процес аудитора {#auditor-workflow}

Зовнішні аудитори використовують `verum audit --bridge-admits` (JSON схеми
версії 1) для переліку кожної теореми в корпусі, яка спирається на допуск
моста. Чистий запуск повідомляє:

```
scanned files: N
theorems with bridge-admits: 0
  (decidable corpus — every theorem proves within the decidable fragment)
```

Непорожній слід:

```
scanned files: N
theorems with bridge-admits: 12

by bridge:
  diakrisis-16.10       3
  diakrisis-A-3         9

per-theorem footprint:
  msfs_lemma_3_4_outputs_in_s_s_global   diakrisis-A-3 :: core/math/s_definable/lemma_3_4.vr
  ...
```

## Межа експорту зовнішніх доведень {#foreign-proof-export-boundary}

`verum export` наразі **відхиляє** цільові формати зовнішніх доведень (`lean`,
`coq`, `agda`, `dedukti` та `metamath`) перед створенням або зміною вихідних
файлів (код завершення `106`), оскільки точний переклад проєкту зі збереженням
тверджень ще не ввімкнено. Див. [Експорт доведень](proof-export.md) щодо вимог
до допуску та поточно ввімкнених цілей (`typed-ir` та `owl2-fs`).

Усередині внутрішніх компонентів рендерингу `verum_codegen::proof_export`
допуски мостів подаються як явні припущення рівня цілі, а не приховані
виведення:

| Цільовий рендерер | Подання допуску моста |
|---|---|
| Lean 4 | `axiom diakrisis_16_10 : ...` |
| Coq | `Axiom diakrisis_16_10 : ...` |
| Agda | `postulate diakrisis-16-10 : ...` |
| Dedukti | `diakrisis_16_10 : ...` (символ без тіла) |
| Metamath | твердження аксіоми `$a` за відповідною міткою |

Доки експорт зовнішніх доведень не забезпечить повне збереження тверджень і
відтворення в цільовому перевірнику, `verum audit --bridge-admits` є
авторитетним аудиторським слідом для припущень мостів.

## Підвищення моста до структурного алгоритму {#v3-promotion-roadmap}

Коли міст Diakrisis стає механізовним, його перенесення у внутрішній алгоритм
ядра є локалізованою зміною:

1. Замінити тіло `admit_<bridge>` структурним алгоритмом.
2. Механіка `BridgeAudit` не змінюється — кожна точка виклику, яка раніше
   фіксувала допуск, завершується без виклику `audit.record`.
3. Обхідник `verum audit --bridge-admits` повідомляє `0` для закритого моста.
4. Подальші аудиторські сліди та будь-який майбутній експортер зовнішніх
   доведень більше не містять припущення моста для цього правила.

Межа довіри звужується монотонно.

## Звіти аудиту {#audit-reports}

Аудит допусків мостів виводить машинозчитуваний JSON (`schema_version: 1`) у
стандартний вивід, коли викликається з `--format json` (можна переспрямувати
у файл, наприклад `audit-reports/bridge-admits.json`). Приклад:

```json
{
  "schema_version": 1,
  "scanned_files": 245,
  "total_with_admits": 12,
  "by_bridge": {
    "diakrisis-16.10": 3,
    "diakrisis-A-3": 9
  },
  "rows": [
    {
      "theorem": "msfs_lemma_3_4_outputs_in_s_s_global",
      "file": "core/math/s_definable/lemma_3_4.vr",
      "bridges": ["diakrisis-A-3"]
    }
  ]
}
```

Використання в CI:

```yaml
- name: Слід допусків мостів не повинен зростати
  run: |
    verum audit --bridge-admits --format json > audit-reports/bridge-admits.json
    # Порівняти з базовою лінією; завершити з помилкою, якщо кількість для будь-якого моста зросла.
    python3 scripts/audit-bridge-diff.py \
      --baseline baseline/bridge-admits.json \
      --current  audit-reports/bridge-admits.json
```

## Див. також {#see-also}

- [Довірене ядро](trusted-kernel.md) — довідник базових K-правил
- [Чесність доведень](proof-honesty.md) — аудит тіл теорем по всьому корпусу
- [Експорт доведень](proof-export.md) — увімкнені цілі експорту, відхилення цілей зовнішніх доведень і межі сертифікатів
- [Аксіоми каркасів](framework-axioms.md) — атрибуція `@framework(name, "citation")`
