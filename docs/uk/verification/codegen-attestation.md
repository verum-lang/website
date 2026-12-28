---
sidebar_position: 11
title: "Атестація кодогенерації — верифікована компіляція у стилі CompCert"
description: "Попрохідна атестація розв'язання ядром для шести проходів кодогенерації з відстеженням статусів Discharged, DischargedByFramework, AdmittedWithIou та NotYetAttested."
slug: "/uk/docs/verification/codegen-attestation"
locale: "uk"
canonicalId: "verification/codegen-attestation"
canonicalSha256: "9aa1cb8f725cb000"
---

# Атестація кодогенерації — верифікована компіляція у стилі CompCert {#codegen-attestation-compcert-style-verified-compilation}

Доведення `theorem T` є несуперечливим лише тією мірою, якою є
несуперечливим *компілятор*, що породив виконуваний бінарний файл. Конвеєр
верифікації Verum проводить доведення через `verum_kernel`; конвеєр
кодогенерації (VBC → LLVM → машинний код) проводить їх через шість канонічних
проходів. **Атестація кодогенерації** — це поверхня аудиту, яка *для кожного
проходу* відстежує, чи є інваріант збереження семантики проходу розв'язаним
ядром, прийнятим з опублікованим борговим зобов'язанням (IOU), чи
неатестованим (`NotYetAttested`).

Дисципліна наслідує **CompCert** (Leroy 2009), який прив'язує попрохідні
*теореми симуляції*, що доводять збереження спостережуваної поведінки кожною
фазою компілятора. Маніфест атестації Verum у
`verum_kernel::codegen_attestation` фіксує інваріант кожного проходу,
зобов'язання доведення та статус розв'язання, щоб проходи могли просуватися
індивідуально від прийнятих IOU до процитованих доведень у фреймворках або
доведень, розв'язаних ядром.

На цій сторінці задокументовано шість ідентифікаторів проходів, чотири статуси
атестації, запис `PassAttestation` і схему JSON, а також шлюз аудиту.

## Швидкий старт {#quick-start}

Змоделюйте попрохідний статус атестації, що фіксується на канонічних проходах кодогенерації Verum:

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

## 1. Шість канонічних проходів кодогенерації {#1-the-six-canonical-codegen-passes}

Конвеєр AOT-кодогенерації Verum проходить через шість канонічних проходів:

```text
   байткод VBC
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
   │  RegisterAllocation      │  загальний інваріант розподілу регістрів
   └──────────────────────────┘
        ↓
   ┌─[4]──────────────────────┐
   │  LinearScanRegalloc      │  лінійно-скановий розподілювач
   └──────────────────────────┘
        ↓
   ┌─[5]──────────────────────┐
   │  LlvmEmission            │  фінальна форма LLVM IR
   └──────────────────────────┘
        ↓
   ┌─[6]──────────────────────┐
   │  MachineCodeEmission     │  межа чорної скриньки LLVM
   └──────────────────────────┘
        ↓
   нативний бінарний файл
```

Кожен запис у `CodegenPassId` містить *інваріант симуляції*, який стверджує,
що прохід зберігає спостережувану поведінку, у парі з інтринзиком розв'язання
ядра з іменем `kernel_<pass_tag>_preserves_semantics` і модулем цитування у
`core/verify/codegen_soundness/<pass_tag>.vr`.

| Прохід | Тег | Реалізація | Інтринзик ядра |
|------|-----|----------------|------------------|
| VBC Lowering | `vbc_lowering` | `verum_codegen::llvm::vbc_lowering` | `kernel_vbc_lowering_preserves_semantics` |
| SSA Construction | `ssa_construction` | LLVM `mem2reg` (делеговано) | `kernel_ssa_construction_preserves_semantics` |
| Register Allocation | `register_allocation` | загальний інваріант | `kernel_register_allocation_preserves_semantics` |
| Linear-Scan Regalloc | `linear_scan_regalloc` | типовий розподілювач | `kernel_linear_scan_regalloc_preserves_semantics` |
| LLVM IR Emission | `llvm_emission` | хвіст конвеєра AOT | `kernel_llvm_emission_preserves_semantics` |
| Machine-Code Emission | `machine_code_emission` | бекенд LLVM (чорна скринька) | `kernel_machine_code_emission_preserves_semantics` |

Межа `MachineCodeEmission` є *переходом довіри* — після цієї точки робота
відбувається всередині LLVM, який перебуває поза TCB Verum. Тому атестація на
цьому проході є *межовим маркером* (корисне навантаження якого говорить «у цій
точці ми довіряємо LLVM»), а не внутрішнім доведенням розв'язання.

## 2. Чотири статуси атестації {#2-the-four-attestation-statuses}

`AttestationStatus` є псевдонімом типу для канонічного переліку
[`DischargeStatus`](./trusted-kernel.md), спільного з маніфестом `kernel_v0`.
Єдине джерело істини для кожного маніфесту Verum, що відстежує розв'язання
несуперечності.

`DischargeStatus` має чотири конструктори:

| Статус                  | Корисне навантаження | Значення |
|-------------------------|---------|---------|
| `Discharged`            | —       | Доведено внутрішньо ядром. |
| `DischargedByFramework` | `{ lemma_path, framework, citation }` — напр., `lemma_path = "core.verify.kernel_v0.lemmas.beta.church_rosser_confluence"`, `framework = "mathlib4"`, `citation = "Mathlib.Computability.Lambda.ChurchRosser"`. | Розв'язано зареєстрованим зовнішнім фреймворком. |
| `AdmittedWithIou`       | `{ iou }` — ідентифікатор пойменованого, але нерозв'язаного зобов'язання. | Явно визнана прогалина; не чиста для аудиту. |
| `NotYetAttested`        | —       | Атестацію не зафіксовано; довіра лише за рев'ю коду. |

| Статус | Чистий для аудиту | Значення |
|--------|:-----------:|---------|
| `Discharged` | Так | Прохід несе *розв'язане ядром* доведення симуляції. Відповідне зобов'язання доведення механізовано та повторно перевірено через довірену базу. |
| `DischargedByFramework` | Так | Боргове зобов'язання (IOU) проходу **розв'язано** перевіреним зовнішнім доведенням у зареєстрованому фреймворку (CompCert / Vellvm / Beringer-Stark / Poletto-Sarkar / Wang-Wilke-Leroy). Трійка цитування `(lemma_path, framework, citation)` закріплює конкретний зовнішній артефакт, який рецензент може незалежно перевірити. **Прийнятно для L4.** |
| `AdmittedWithIou { iou }` | Ні | Прохід прийнято з *пойменованим, але нерозв'язаним* IOU структурної властивості. Корисне навантаження `iou` називає відсутню лему — явно фіксує прогалину й не є прийнятним для L4 без закріпленого зовнішнього цитування або доведення ядра. |
| `NotYetAttested` | Ні | Прохід не має *жодної* атестації — довіра лише за рев'ю коду. |

### 2.1 Життєвий цикл розв'язання {#2-1-the-discharge-lifecycle}

```text
   NotYetAttested  →  AdmittedWithIou  →  DischargedByFramework  →  Discharged
   (без доведення)    (пойменований,       (розв'язано процитованим  (доведено,
                       але нерозв'яз. IOU)  зовнішнім доведенням)    перевірено ядром)
   довіра за          чесна прогалина з    прийнятне для L4         несучий паритет
   рев'ю коду         відсутньою лемою     делегування довіри       з CompCert
```

Кожен перехід зменшує поверхню розширення довіри на один рівень. Предикат
`is_audit_clean()` повертає `true` для двох крайніх правих станів; обидва є
прийнятними для L4, щоб отримати вердикт *clean* від шлюзу аудиту.

Кожен прохід у `verum_kernel::codegen_attestation::manifest()` має статус
`AdmittedWithIou` з конкретним літературним IOU (CompCert §5.2,
Beringer-Stark 2002 §3, George-Appel 1996 §6, Poletto-Sarkar 1999 §3,
Mössenböck-Pfeiffer 2002 §4, Vellvm POPL 2012 §4–5 та Wang-Wilke-Leroy
POPL 2020 §6) і відповідним оголошенням `core/verify/codegen_soundness/<tag>.vr`.
Підвищення до `DischargedByFramework` вимагає закріплення кожного зовнішнього
цитування у вигляді структурованої трійки `(lemma_path, framework, citation)`.

Як розібраний приклад записів `DischargedByFramework`, маніфест `kernel_v0`
фіксує свої шість правил, розв'язаних через фреймворк — `K-Pi-Form`,
`K-Lam-Intro`, `K-App-Elim`, `K-Beta`, `K-Eta` та `K-Sub` — із цитуваннями
`mathlib4` / `lean4_stdlib`. Див. [kernel_v0](./kernel-v0.md) §7.

## 3. Запис `PassAttestation` {#3-the-passattestation-record}

Кожен запис у `verum_kernel::codegen_attestation::manifest()` — це
`PassAttestation` із чотирма полями (при цьому `kernel_intrinsic` виводиться
через `pass.kernel_intrinsic_name()` і включається до JSON-звіту аудиту):

| Поле                | Роль |
|---------------------|------|
| `pass`              | Ідентифікатор `CodegenPassId` проходу кодогенерації, що атестується (`vbc_lowering`, `ssa_construction`, …). |
| `semantic_invariant`| Однорядкове формулювання спостережуваної поведінки, яку зберігає прохід. |
| `proof_obligation`  | Конкретна теорема симуляції або межове зобов'язання, необхідне для розв'язання інваріанта. |
| `status`            | Статус атестації (`AttestationStatus`, псевдонім для `DischargeStatus`). |

`proof_obligation` наводить формальну мету симуляції дослівно у звіті аудиту:

- **VBC Lowering**: для кожного коректно типізованого терма AST `e` та
  контексту обчислення `K`, `K[e] ⇓ v` тоді й лише тоді, коли
  `lower(K)[lower(e)] ⇓ lower(v)` в операційній семантиці VBC.
- **SSA Construction**: для кожної точки `alloca` `a`, піднятої в SSA-значення
  `v`, завантаження, над якими домінує визначальний запис `a`, після `mem2reg`
  обчислюються до `store(v)`.
- **Register Allocation**: покриття інтервалів / областей живості кожного
  віртуального регістра узгоджується з вхідним потоком даних у кожній точці
  програми.

Інваріанти та зобов'язання наводяться у виводі аудиту дослівно, щоб аудитори
могли перевіряти їх напряму без перекладу.

## 4. Шлюз аудиту — `verum audit --codegen-attestation` {#4-the-audit-gate-verum-audit-codegen-attestation}

`verum audit --codegen-attestation` читає `verum_kernel::codegen_attestation::manifest()`,
перехресно перевіряє, що кожен невідкладений (non-pending) запис має і
відповідний файл цитування `core/verify/codegen_soundness/<tag>.vr`, і
зареєстрований диспетчер інтринзика `kernel_<tag>_preserves_semantics`, виводить
текстове або JSON-зведення (`--format plain|json`) і записує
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

JSON-звіт фіксує поля `schema_version`, `kernel_version`, `pass_count`,
`attested_count`, `admitted_count`, `pending_count`,
`all_attested_claim_supported`, `vr_citations_missing`,
`dispatchers_missing`, `cross_check_passed` та повний масив проходів
(`pass`, `display_name`, `kernel_intrinsic`, `semantic_invariant`,
`proof_obligation`, `status`, `iou`). Відсутні файли цитувань `.vr` або
відсутні диспетчери ядра провалюють перехресну перевірку.

## 5. Діаграма делегування довіри {#5-the-trust-delegation-diagram}

Шар атестації кодогенерації розташовується *між* доведенням `theorem T` на
боці ядра та виконуваним бінарним файлом:

```text
   theorem T ─[ повторна перевірка ядром ]─► доведення прийнято
                                                   │
                                                   │ користувач викликає verum build
                                                   ▼
   байткод VBC програми T
                │
                │  шість проходів кодогенерації, кожен із яких
                │  несе атестацію збереження семантики
                ▼
                ┌──────────────────────────────────────────┐
                │  Discharged            → доведення ядра  │
                │  DischargedByFramework → цитоване довед. │
                │  AdmittedWithIou       → IOU вказано     │
                │  NotYetAttested        → лише рев'ю      │
                └──────────────────────────────────────────┘
                │
                ▼
   виконуваний бінарний файл, що операційно задовольняє T
```

Бінарний файл повністю верифікований тоді й лише тоді, коли розв'язано *кожен*
прохід. Інакше хроніка аудиту явно фіксує прогалину — які проходи розв'язані,
які делегують до процитованих фреймворків, які несуть IOU, а які покладаються
лише на рев'ю — тож межа довіри залишається перелічуваною.

## 6. Чому це важливо на практиці {#6-why-this-matters-in-practice}

Без атестації кодогенерації прогалина «ядро прийняло `T`, але LLVM міг
скомпілювати її неправильно» невидима для хроніки аудиту. Помилка, скажімо, у
побудові SSA тихо породила б бінарний файл, що порушує `T`, попри те що
`verum verify` повідомляє про успіх.

CompCert продемонстрував, що цю прогалину можна відстежувати й закривати
попрохідно для реалістичного компілятора C. Verum застосовує таку саму
дисципліну попрохідної атестації до конвеєра VBC → LLVM → машинний код.

Роль шлюзу аудиту — явний облік межі довіри: аудитори, які читають хроніку
бінарного файлу, зібраного Verum, бачать, які проходи мають розв'язані
доведення, які несуть пойменовані IOU, а які покладаються на рев'ю коду.

## 7. Пов'язані шлюзи аудиту механізації {#7-the-mechanisation-roadmap}

Відстеження механізації за областями міститься в модулях
`verum_kernel::mechanisation_roadmap` та `verum_kernel::codegen_attestation`
і доступне через три прапорці аудиту:

- `verum audit --htt-roadmap` — таблиця покриття механізації теорії вищих
  топосів Лурі (Lurie Higher Topos Theory: `Mechanised`, `Partial`,
  `SkeletonOnly`, `AxiomCited`, `Pending`).
- `verum audit --ar-roadmap` — таблиця покриття механізації локально
  представних категорій Адамека–Росіцького (Adámek-Rosický).
- `verum audit --codegen-attestation` — попрохідний трекер атестації
  кодогенерації (цей шлюз).

## 8. Перехресні посилання {#8-cross-references}

- [Довірене ядро](./trusted-kernel.md) — шар розв'язання ядра, на який
  спирається атестація кодогенерації.
- [Триядерна архітектура](./two-kernel-architecture.md) — диференційна
  перевірка ядра.
- [Вежа рефлексії](./reflection-tower.md) — шар мета-несуперечності.
- [Шлюзи несуперечності](./soundness-gates.md) — формалізація на рівні
  предикатів.
- [Протокол аудиту](../architecture-types/audit-protocol.md) — повний каталог
  шлюзів аудиту.
- [Архітектура → кодогенерація](../architecture/codegen.md) — конвеєр
  кодогенерації на рівні реалізації.
- [Архітектура → байткод VBC](../architecture/vbc-bytecode.md) — вхід для
  `VbcLowering`.
