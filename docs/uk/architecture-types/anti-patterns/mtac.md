---
sidebar_position: 5
title: "Модально-часові антипатерни (AP-027 .. AP-032)"
description: "Смуга MTAC: часова несуперечність, контрфактична крихкість, пропущений спряжений функтор, порушення універсальної властивості, фантомна еволюція, Йонеда-нееквівалентний рефакторинг."
slug: "/uk/docs/architecture-types/anti-patterns/mtac"
locale: "uk"
canonicalId: "architecture-types/anti-patterns/mtac"
canonicalSha256: "fd3e684d0a69595b"
---

# Модально-часові антипатерни (AP-027 .. AP-032) {#modal-temporal-anti-patterns-ap-027-ap-032}

Смуга 3 охоплює архітектурні дефекти в **модально-часовому архітектурному
численні** (згідно зі специфікацією §20–§23). Патерни в цій смузі потребують
додаткових вхідних даних понад `Shape` кога — зокрема полів
[`DiagnosticContext`](../../reference/glossary): `temporal_samples`,
`counterfactual_pairs`, `refactorings_without_adjoint`,
`claimed_universal_property` / `uniqueness_witness`, `declared_evolutions`
та `yoneda_observer_diff`.

Отже, ці патерни спрацьовують на фазі **bundle**, коли перевірка аудиту
має доступ до повного проєкту разом із модально-часовими вибірками,
наданими тестовим стендом аудиту.

Ця сторінка перефразовує предикат кожного запису з
`crates/verum_kernel/src/arch_anti_pattern.rs`. Загальну структуру
каталогу див. в [Огляді антипатернів](./overview.md). Самі примітиви MTAC
описано на [сторінці архітектури MTAC](../mtac.md).

---

## AP-027 — TemporalInconsistency {#ap-027}

**Серйозність:** error · **Фаза:** bundle · **Смуга:** mtac

**Предикат.** `forall (t1, shape1), (t2, shape2) ∈
DiagnosticContext.temporal_samples.
shape1.foundation == shape2.foundation`. На кожній парі вибраних часових
точок (коли надано принаймні дві вибірки) фундамент кога мусить залишатися
стабільним.

**Чому це важливо.** Інваріант MTAC `Always(Φ)` вимагає, щоб `Φ`
виконувався в кожній майбутній часовій точці. Стабільність фундаменту є
канонічним прикладом цього для архітектури: ког, який у момент `t₀` має
HoTT, а в момент `t₁` — Cubical, має два різні метатеоретичні фундаменти,
і будь-яка теорема, цитована через часову межу, втрачає свою
метатеоретичну силу.

**Діагностика.**
```text
ATS-V-AP-027 [error] in cog `my_app.alpha`:
  Foundation drifts across time samples (detected at "future")
  An MTAC `Always(Φ)` invariant requires the foundation to be stable across
  all time points. This cog's temporal samples show foundation drift
  between time points.
```

**Виправлення.** Або узгодьте фундамент уздовж усієї траєкторії
(зберігайте один фундамент у всіх часових вибірках), або оголосіть явний
міст фундаментів через `@arch_corpus(foundation_bridges: [...])` чи
`@framework(bridge_corpus, ...)`.

---

## AP-028 — CounterfactualBrittleness {#ap-028}

**Серйозність:** warning · **Фаза:** bundle · **Смуга:** mtac

**Предикат.** `forall pair ∈
DiagnosticContext.counterfactual_pairs.
!pair.stability_invariants.is_empty()`. Кожна оголошена пара
контрфактичних рішень мусить вказувати принаймні один інваріант
стабільності, який оцінюється для базового й альтернативного рішень.

**Чому це важливо.** Контрфактична крихкість — це архітектурний аналог
ствердження стабільності за відсутності свідчень: підміна рішення з
порожнім списком `stability_invariants` нічого не стверджує про те, що
зберігається при виборі альтернативного рішення.

**Виправлення.** Заповніть `stability_invariants` у кожній
`CounterfactualPair` (наприклад, `[ArchProposition.PublicApiUnchanged,
ArchProposition.FoundationStable]`) і перевірте, що кожен перелічений
інваріант виконується за обох рішень через контрфактичний оцінювач.

---

## AP-029 — MissedAdjoint {#ap-029}

**Серйозність:** warning · **Фаза:** bundle · **Смуга:** mtac

**Предикат.** `DiagnosticContext.refactorings_without_adjoint.is_empty()`.
Кожен оголошений рефакторинг мусить мати оголошену обернену спряжену пару
(через `AdjunctionWitness` у [`core.architecture.mtac`](../mtac.md)).

**Чому це важливо.** Рефакторинги — це функтори `F: Old → New`.
Рефакторинг без свого правого спряженого `G: New → Old` неможливо
скасувати — архітектура втрачає опціональність. Кожен канонічний
рефакторинг (`Inline ⊣ Extract`, `Specialise ⊣ Generalise`,
`Decompose ⊣ Compose`, `Strengthen ⊣ Weaken`) є спряженою парою;
оголошення лише однієї половини порушує дисципліну оборотності.

**Виправлення.** Поєднайте кожен рефакторинг із його спряженим аналогом у
[`AdjunctionWitness`](../adjunctions) (`forward_name`, `backward_name`,
`preserved` та `gained`), або явно позначте еволюцію як необоротну
(`Reversibility.Irreversible`).

---

## AP-030 — UniversalPropertyViolation {#ap-030}

**Серйозність:** error · **Фаза:** bundle · **Смуга:** mtac

**Предикат.** `DiagnosticContext.claimed_universal_property.is_some() ⇒
DiagnosticContext.uniqueness_witness.is_some()`. Кожне заявлене
твердження про єдиність за універсальною властивістю мусить
супроводжуватися свідком.

**Чому це важливо.** Твердження універсальної властивості («це єдиний ког,
що задовольняє X») сильніші за екзистенційні твердження; без свідка
єдиності ког не може слугувати Йонеда-канонічною моделлю.

**Виправлення.** Або надайте `uniqueness_witness` поряд із твердженням
універсальної властивості, або послабте твердження до екзистенційного.

---

## AP-031 — PhantomEvolution {#ap-031}

**Серйозність:** warning · **Фаза:** bundle · **Смуга:** mtac

**Предикат.** `forall e : ArchEvolution ∈
DiagnosticContext.declared_evolutions.
!e.trigger.is_empty() ∧ e.trigger != "never"`. Кожен оголошений шлях
еволюції мусить містити конкретний здійсненний тригер, а не порожній
рядок чи `"never"`.

**Чому це важливо.** Фантомна еволюція — це шлях еволюції, який
архітектура *оголошує* із тригером, що ніколи не спрацює. Це вводить в
оману рецензентів-людей та автоматизовані інструменти, змушуючи вважати,
що шлях оновлення існує, хоча система ніколи не досягне тригера.

**Виправлення.** Або задайте конкретну умову тригера в записі
`ArchEvolution`, або приберіть оголошення еволюції.

---

## AP-032 — YonedaInequivalentRefactor {#ap-032}

**Серйозність:** error · **Фаза:** bundle · **Смуга:** mtac

**Предикат.** `forall (observer, equivalent) ∈
DiagnosticContext.yoneda_observer_diff. equivalent == true`, і (за
перевіркою замикання AT-3 `check_yoneda_canonical_roster_complete_v`)
кожен заявлений вердикт `equivalent: true` у `yoneda_verdicts_claimed`
мусить охоплювати всіх п'ятьох канонічних спостерігачів (`EndUser`,
`PeerCog`, `Stakeholder`, `Auditor`, `Adversary`).

**Чому це важливо.** За архітектурним принципом Йонеди дві архітектури є
Йонеда-еквівалентними тоді й лише тоді, коли проєкція кожного канонічного
спостерігача збігається (див. [`core.architecture.yoneda`](../operationalisation.md#2-10-core-architecture-yoneda)).
Рефакторинг, заявлений як Йонеда-еквівалентний, який водночас змінює
проєкцію будь-якого спостерігача — або пропускає канонічних спостерігачів
у перевірці — є некоректним твердженням про еквівалентність.

**Виправлення.** Або оновіть рефакторинг так, щоб усі п'ять канонічних
спостерігачів (`observer_full_canonical_roster()`) узгоджувалися, або
понизьте твердження до слабшого структурного відношення та повідомте
зачеплених спостерігачів.

---

## Див. також {#see-also}

- [Огляд каталогу антипатернів](./overview.md) — сторінка-покажчик із
  повною таблицею на 46 записів і смугою чесності доведень (AP-041..AP-046).
- [Ядро повноважень і композиції (AP-001..AP-010)](./classical.md)
- [Онтологія меж / життєвого циклу / повноважень + гігієна артикуляції CVE (AP-011..AP-026 + AP-033..AP-040)](./articulation.md)
- [Сторінка архітектури MTAC](../mtac.md) — модально-часові примітиви,
  які розширює ця смуга.
- [Спряження](../adjunctions.md) — формальне підґрунтя для AP-029
  `MissedAdjoint`.
- [Контрфактичні міркування](../counterfactual.md) — формальне підґрунтя
  для AP-028 `CounterfactualBrittleness`.
