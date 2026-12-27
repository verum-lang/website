---
sidebar_position: 7
title: Реестр мостов Diakrisis
description: "Поверхность границы доверия — явные именованные допущения, выводящие заблокированные препринтом теоретико-типовые результаты в ядро Verum."
locale: "ru"
canonicalId: "verification/diakrisis-bridge-roster"
canonicalSha256: "480f10170612960f"
slug: "/ru/docs/verification/diakrisis-bridge-roster"
---

# Реестр мостов Diakrisis {#diakrisis-bridge-roster}

Механизм **моста Diakrisis** делает зависимости от препринта в
ядре Verum **явными на поверхности ядра**, а не скрытыми
в телах доказательств. Каждое допущение моста называет конкретный результат
Diakrisis (параграф + номер теоремы) и отражается в журнале аудита
[`BridgeAudit`](#bridgeaudit-api).

## Быстрый старт {#quick-start}

Смоделируйте запись реестра мостов, сопоставляющую каждому идентификатору моста вердикт о его закрытии:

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

## Зачем нужны мосты? {#why-bridges}

Когда ядро доказательств сталкивается с теоретико-типовым обязательством за
пределами своего разрешимого фрагмента, бинарный выбор между **отклонением**
(доказательство не проходит) и **скрытым допущением** (неявное предположение
закрывает цель) неприемлем для аудируемого ассистента доказательств.

Именованные допущения мостов дают третий вариант: ядро фиксирует, КАКОЙ именно
результат Diakrisis допускается, классифицирует его алгоритмический режим
разрешимости, формирует структурированный журнал аудита и выводит зависимость
для внешних аудиторов через `verum audit --bridge-admits`.

## Реестр {#roster}

Полный перечень допущений мостов в `verum_kernel::diakrisis_bridge::BridgeId`
соблюдает трихотомию разрешимости Diakrisis §16 (`DecidableOnDConv`,
`UndecidableRequiresWitness` и `ConditionalAxiom`):

| `BridgeId` | Строка аудита | Режим разрешимости | Результат Diakrisis | Потребитель в ядре |
|---|---|---|---|---|
| `ConfluenceOfModalRewrite` | `diakrisis-16.10` | `DecidableOnDConv` | Теоремы 16.5 и 16.10 (конфлюэнтность модального переписывания на `D_conv`) | `verum_kernel::round_trip::canonical_form` |
| `QuotientCanonicalRepresentative` | `diakrisis-16.10-dconv` | `DecidableOnDConv` | Теоремы 16.5 и 16.10 (канонический представитель фактора, ограниченный `D_conv`) | `admit_quotient_canonical_representative` / `select_quotient_representative` |
| `GeneralGaugeEquivalenceWitness` | `diakrisis-16.7-witness` | `UndecidableRequiresWitness` | Теорема 16.7 (неразрешимость общей `~_gauge`) + Теорема 16.6 (`Σ₁`-проверка свидетеля) | `admit_general_gauge_equivalence_with_witness` / `select_quotient_representative` |
| `CohesiveAdjunctionUnitCounit` | `diakrisis-14.3` | `ConditionalAxiom` | Теорема 14.3 (тройное когезивное сопряжение `(∫ ⊣ ♭ ⊣ ♯)`) | `admit_cohesive_adjunction_unit_counit` |
| `EpsMuTauWitness` | `diakrisis-A-3` | `ConditionalAxiom` | Предложение 5.1 [C] / MSFS `(O-AC2)` / Аксиома A-3 (`τ`-свидетель для `σ_α / π_α`) | `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final` |
| `DrakeReflectionExtended` | `diakrisis-131.L4` | `ConditionalAxiom` | Лемма 131.L4 (расширенное отражение Дрейка выше `κ_2`) | `verum_kernel::universe_ascent::check_universe_ascent_v2` |

### Diakrisis 16.10 — Конфлюэнтность модального переписывания {#diakrisis-16-10-confluence-of-modal-rewrite}

**Утверждение** (по препринту, в пересказе): система переписывания над
модальными операторами `Box`, `Diamond`, `Shape`, `Flat`, `Sharp` (когезивные
модальности) конфлюэнтна и канонизируема на сходящемся фрагменте `D_conv`
(Определение 16.3a, Теоремы 16.5 и 16.10). Два различных приведения терма с
модальностями в `D_conv` сходятся в общем дальнейшем редукте.

**Почему заблокировано препринтом**: доказательство опирается на взаимодействие
тройного когезивного сопряжения `(∫ ⊣ ♭ ⊣ ♯)` с правилом необходимости для
`Box`/`Diamond`, для которого в ядре отсутствует структурный алгоритм поиска
общего редукта. Полное доказательство содержится в препринте Diakrisis; пока
структурный алгоритм остаётся внешним, ядро фиксирует явное допущение моста.

**Где вызывается**: `verum_kernel::round_trip::canonical_form` — когда бюджет
итераций (`CANONICALIZE_ITERATION_BUDGET = 64`) исчерпан,
`admit_confluence_of_modal_rewrite` записывает
`BridgeId::ConfluenceOfModalRewrite` (`diakrisis-16.10`).

**Путь продвижения**: замена тела `admit_confluence_of_modal_rewrite`
структурным вычислением общего редукта переводит ранее допущенные точки вызова
из `audit = {diakrisis-16.10}` в `audit = {}`, монотонно сужая границу доверия.

### Diakrisis 16.10 (`D_conv`) — Канонический представитель фактора {#diakrisis-16-10-dconv-quotient-canonical-representative}

**Утверждение**: разрешимый выбор канонического представителя для
`Quotient(base, equiv)`, **строго ограниченный сходящимся фрагментом `D_conv`**
(Определение 16.3a, Теоремы 16.5 и 16.10).

**Важная граница**: этот мост НЕ ДОЛЖЕН ссылаться на Теорему 16.7. Теорема
16.7 доказывает обратное — общая эквивалентность `~_gauge` алгоритмически
неразрешима даже для конечно аксиоматизированных теорий (через
Новикова–Буна / Адяна–Рабина). Общие конечно аксиоматизированные и рекурсивно
перечислимые задания отклоняются с ошибкой
`QuotientSelectionError::UndecidableOutsideDConv` без изменения `BridgeAudit`.

**Предусловия (`ConvergentFragmentCert`)**: `check_d_conv_membership` и
`admit_quotient_canonical_representative` проверяют все три требования
Определения 16.3a перед записью `diakrisis-16.10-dconv`:

1. `presentation` — это `EquationalPresentation::GroundCongruenceClosure` либо
   сертифицированная `EquationalPresentation::ConvergentTrs` (ориентированные
   правила, непустой сертификат конфлюэнтности и фундированная мера
   завершимости), но никогда не `GeneralFinitelyAxiomatized` и не
   `RecursivelyEnumerable`.
2. `finite_skeleton_objects` — непустой конечный скелет объектов для
   `Syn_fin(α)`.
3. `gauge_orbit_bound` — положительная конечная верхняя оценка на
   `|Orb_D(α)|`.

**Где вызывается**: `admit_quotient_canonical_representative` и единая точка
входа `select_quotient_representative` при
`QuotientSelectionGate::ConvergentDConv`.

### Diakrisis 16.7 / 16.6 — Свидетель общей калибровочной эквивалентности {#diakrisis-16-7-16-6-general-gauge-equivalence-witness}

**Утверждение**: вне `D_conv` общая эквивалентность `~_gauge` алгоритмически
неразрешима (Теорема 16.7) и не более чем `Σ₁`-полуразрешима посредством
проверки явного конечного сертификата эквивалентности (Теорема 16.6).

**Проверка (`GaugeEquivalenceWitness`)**: вызывающая сторона вне `D_conv`
передаёт `GaugeEquivalenceWitness` с концами `(lhs, rhs)`, непустыми
`forward_morphism` / `inverse_morphism` и обратимыми 2-клеточными свидетелями
`left_round_trip_cell` / `right_round_trip_cell` (недоказанные образования
`CoreTerm::PathTy` и несовпадающие концы `Refl(_)` отклоняются с ошибкой
`QuotientSelectionError::InvalidGaugeWitness` без изменения `BridgeAudit`).

**Где вызывается**: `admit_general_gauge_equivalence_with_witness` и
`select_quotient_representative` при
`QuotientSelectionGate::ExplicitGaugeWitness`, с записью
`BridgeId::GeneralGaugeEquivalenceWitness` (`diakrisis-16.7-witness`).

### Diakrisis 14.3 — Единица/коединица когезивного сопряжения {#diakrisis-14-3-cohesive-adjunction-unit-counit}

**Утверждение**: естественность единицы/коединицы для тройного когезивного
сопряжения `(∫ ⊣ ♭ ⊣ ♯)`.

**Почему заблокировано препринтом**: требуется для свёртки `Flat(Sharp(x))` и
`Sharp(Flat(x))` на соответствующей стороне сопряжения. Доказательство
содержится в Diakrisis 14.3.

**Где вызывается**: `admit_cohesive_adjunction_unit_counit` (не подключено в
`canonical_form`; зарезервировано для переписываний когезивного сопряжения).

### Diakrisis A-3 — τ-свидетель K-Eps-Mu {#diakrisis-a-3-k-eps-mu-τ-witness}

**Утверждение**: построение `τ`-свидетеля для `σ_α / π_α` в правиле
естественности `K-Eps-Mu` (Предложение 5.1 [C] / MSFS `(O-AC2)` / Аксиома A-3).
Конкретно: для заданных 2-функтора `M` и артикуляции `α` строится естественная
эквивалентность `τ : ε ∘ M ≃ A ∘ ε`.

**Почему заблокировано препринтом**: свидетель объединяет морфизм `Code_S` с
естественностью `Perform_{ε_math}` через Аксиому A-3. Препринт содержит полное
построение; механизация внутри ядра ожидается.

**Где вызывается**: `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final`
записывает `EpsMuTauWitness` (`diakrisis-A-3`) для нетождественных канонических
квадратов естественности после успешного прохождения разрешимых структурных
проверок.

**Покрытие разрешимых проверок**: проверки сохранения глубины, сохранения
свободных переменных и инвариантности относительно β-нормализации разрешимы и
не вызывают мост — они покрывают базовый разрешимый фрагмент и тождественные
подслучаи `K-Adj-Unit/Counit`.

### Diakrisis 131.L4 — Расширенное отражение Дрейка {#diakrisis-131-l4-extended-drake-reflection}

**Утверждение**: отражение Дрейка `κ_n → κ_n` на произвольных недостижимых
уровнях `n ≥ 3`, выше точной границы `κ_2` из Теоремы 134.T.

**Почему заблокировано препринтом**: Теорема 134.T устанавливает, что универсума
`κ_2` достаточно для модели `(∞,2)`-стеков; Лемма 131.L4 распространяет
замкнутость относительно отражения Дрейка на более высокие уровни башни `κ`
посредством многошагового подъёма, который остаётся немеханизированным в ядре.

**Где вызывается**: `verum_kernel::universe_ascent::check_universe_ascent_v2`
допускает это для любого подъёма с участием `KappaN(n)` при `n ≥ 3` или
многошаговых переходов `κ_s → κ_t` при `t > s + 1`.

## API `BridgeAudit` {#bridgeaudit-api}

Журнал аудита представлен типом `verum_kernel::diakrisis_bridge::BridgeAudit`.
Его интерфейс:

`BridgeAudit` — непрозрачный сборщик аудита со следующими операциями:

| Операция | Действие |
|---|---|
| `new()` | Создаёт пустой журнал аудита. |
| `record(bridge, context)` | Фиксирует допущение `bridge` в `context`. Идемпотентно на парах `(bridge, context)`. |
| `admits()` | Возвращает записанные элементы `BridgeAdmit` в порядке добавления. |
| `is_decidable()` | Возвращает `true` тогда и только тогда, когда журнал аудита пуст (допущения мостов не фиксировались). |
| `bridges()` | Возвращает отсортированный список уникальных идентификаторов `as_audit_str()`, записанных в этом журнале. |

**Инвариант идемпотентности**: `record(bridge, ctx)` идемпотентно на парах
`(bridge, context)`. Один и тот же мост, вызванный из одной и той же точки,
фиксируется единожды.

**Инвариант разрешимости**: `audit.is_decidable() == audit.admits().is_empty()`.
Запуск, завершившийся внутри разрешимого фрагмента, оставляет журнал пустым.

## Инвариант строгого усиления {#strict-stronger-invariant}

Любая проверка с расширением мостов **строго сильнее** базового разрешимого
фрагмента:

> ∀ пара `p`, принятая базовой разрешимой проверкой, также принимается
> проверкой с мостами при пустом аудите (`audit.is_decidable() == true`).

Пары, требующие допущения моста, порождают **непустые журналы аудита**.
Граница доверия монотонно сужается по мере замены мостов структурными
алгоритмами внутри ядра.

## Рабочий процесс аудитора {#auditor-workflow}

Внешние аудиторы используют `verum audit --bridge-admits` (JSON версии схемы 1)
для перечисления всех теорем в корпусе, опирающихся на допущение моста. Чистый
запуск выводит:

```
scanned files: N
theorems with bridge-admits: 0
  (decidable corpus — every theorem proves within the decidable fragment)
```

Непустой след:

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

## Граница экспорта внешних доказательств {#foreign-proof-export-boundary}

`verum export` в настоящее время **отклоняет** внешние цели доказательств
(`lean`, `coq`, `agda`, `dedukti` и `metamath`) до создания или изменения
выходных файлов (код возврата `106`), поскольку точная трансляция проектов с
сохранением утверждений ещё не включена. Требования к допуску и текущие
активные цели (`typed-ir` и `owl2-fs`) см. в разделе
[Экспорт доказательств](proof-export.md).

Во внутренних компонентах рендеринга `verum_codegen::proof_export` допущения
мостов представлены как явные предположения целевого уровня, а не скрытые
выводы:

| Целевой рендерер | Представление допущения моста |
|---|---|
| Lean 4 | `axiom diakrisis_16_10 : ...` |
| Coq | `Axiom diakrisis_16_10 : ...` |
| Agda | `postulate diakrisis-16-10 : ...` |
| Dedukti | `diakrisis_16_10 : ...` (символ без тела) |
| Metamath | `$a` утверждение аксиомы на соответствующей метке |

Пока экспорт во внешние системы доказательств не обеспечит полное сохранение
утверждений и воспроизведение в целевом проверщике, `verum audit --bridge-admits`
остаётся авторитетным журналом аудита допущений мостов.

## Продвижение моста до структурного алгоритма {#v3-promotion-roadmap}

Когда мост Diakrisis становится механизируемым, его перевод во внутренний
алгоритм ядра представляет собой локализованное изменение:

1. Заменить тело `admit_<bridge>` структурным алгоритмом.
2. Механизм `BridgeAudit` не меняется — каждая точка вызова, ранее
   регистрировавшая допущение, завершается без вызова `audit.record`.
3. Обходчик `verum audit --bridge-admits` сообщает `0` для закрытого моста.
4. Последующие журналы аудита и любой будущий экспортёр внешних доказательств
   больше не несут допущения моста для этого правила.

Граница доверия сужается монотонно.

## Отчёты аудита {#audit-reports}

Аудит допущений мостов выводит машиночитаемый JSON (`schema_version: 1`) в
стандартный поток вывода при запуске с `--format json` (который можно
перенаправить в файл, например `audit-reports/bridge-admits.json`). Пример:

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

Использование в CI:

```yaml
- name: Bridge-admit footprint must not grow
  run: |
    verum audit --bridge-admits --format json > audit-reports/bridge-admits.json
    # Сравнить с базовым состоянием; завершить ошибкой, если счётчик любого моста вырос.
    python3 scripts/audit-bridge-diff.py \
      --baseline baseline/bridge-admits.json \
      --current  audit-reports/bridge-admits.json
```

## См. также {#see-also}

- [Доверенное ядро](trusted-kernel.md) — справочник базовых K-правил
- [Честность доказательств](proof-honesty.md) — аудит тел теорем по всему корпусу
- [Экспорт доказательств](proof-export.md) — поддерживаемые цели экспорта, отказ от внешних целей доказательств и границы сертификатов
- [Аксиомы фреймворков](framework-axioms.md) — атрибуция `@framework(name, "citation")`
