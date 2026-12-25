---
sidebar_position: 20
title: "Tọa độ MSFS (Framework, ν, τ)"
description: "Tài liệu Verum: Tọa độ MSFS (Framework, ν, τ)."
locale: "vi"
canonicalId: "verification/msfs-coord"
canonicalSha256: "4b79b71dc914b354"
slug: "/vi/docs/verification/msfs-coord"
---

# Tọa độ MSFS — Dàn `(Framework, ν, τ)` cho các Định lý {#msfs-coordinate-framework-ν-τ-lattice-for-theorems}

> Mọi định lý trong Verum đều có một tọa độ MSFS chuẩn tắc
> `(Framework, ν, τ)`: định lý phụ thuộc vào những nền tảng Rich nào,
> sống ở tầng ν Diakrisis nào, và chứng minh của nó có tính nội hàm
> (τ=1) hay ngoại diên (τ=0). Tọa độ được tính tại thời điểm kiểm toán
> và chiếu định lý vào 2-stack phân loại `𝔐` của MSFS.


---

## 1. Bộ phân loại MSFS {#1-the-msfs-classifier}

`𝔐` là không gian mô-đun của các hệ hình thức — 2-stack phân loại
của MSFS ([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)):
các điểm của nó là các lớp tương đương Morita của *nền tảng Rich*
(các lý thuyết hình thức thỏa mãn (R1)–(R5)), và các k-cấu xạ của nó là
các diễn giải trung thực cùng các tương đương tự nhiên có thể chứng minh.

Một định lý T có một *tọa độ* `(Fw, ν, τ)` trong `𝔐`:

- **Fw** — dấu vết khung: tập các tiên đề `@framework(name, citation)`
  mà T phụ thuộc vào. Được tính bằng cách duyệt CoreTerm của T
  và trích xuất mọi nút `FrameworkAxiom`.
- **ν** — số thứ tự phân tầng độ sâu Diakrisis: mức độ lặp M
  trong suy luận của T. Hữu hạn đối với các chứng minh quy nạp thông thường;
  ω đối với các chứng minh viện dẫn hạ tầng ∞-phạm trù;
  ω·n+k đối với các chứng minh hợp thành nhiều phụ thuộc tầng ω.
- **τ** — cờ nội hàm: `true` (nội hàm, lát cắt MLTT)
  đối với các chứng minh tôn trọng sự bằng nhau nội hàm; `false`
  (ngoại diên, lát cắt ETT) đối với các chứng minh phụ thuộc vào sự sụp đổ
  đại số toán tử hoặc theo định nghĩa (ví dụ tái dựng Connes,
  phân loại Petz).

Tọa độ được tính và hiển thị thông qua:

```bash
verum audit --coord src/   # đầu ra văn bản thuần
verum audit --coord --format json src/   # thân thiện với CI
```

---

## 2. Kiểu Ordinal {#2-the-ordinal-type}

ν là một *số thứ tự đếm được*; `core.theory_interop.coord` cung cấp một
bản mã hóa bao phủ mọi thứ dưới ε₀ — nhiều hơn rất nhiều so với
những gì bộ sáu chuẩn (six-pack) cần. Bản mã hóa là tiền tố dạng chuẩn Cantor
chuẩn tắc dưới ε₀:

```verum
@derive(Clone)
public type Ordinal is {
    omega_coefficient: Int,   // 0 ⇒ hữu hạn; 1 ⇒ ω; 2 ⇒ ω·2; …
    finite_offset:     Int,   // phần dư cộng
};
```

Cặp `(omega_coefficient, finite_offset)` mã hóa số thứ tự
`ω·omega_coefficient + finite_offset`, do đó:

| Số thứ tự | `omega_coefficient` | `finite_offset` |
|---|---|---|
| 0 | 0 | 0 |
| 1, 2, 3, … | 0 | 1, 2, 3, … |
| ω | 1 | 0 |
| ω + 1, ω + 2 | 1 | 1, 2 |
| ω·2 | 2 | 0 |
| ω·2 + 1 | 2 | 1 |
| ω·n + k | n | k |

Các hàm tạo:

```verum
ord_zero()                   // 0
ord_finite(n)                // n
ord_omega()                  // ω
ord_omega_plus(k)            // ω + k
ord_omega_times(n)           // ω · n
ord_omega_times_plus(n, k)   // ω·n + k
```

Phép so sánh `ord_lt(a, b)` là thứ tự từ điển trên cặp —
trung thành tuyệt đối với quan hệ thứ tự `<` lên tới ε₀:
`ω·a₁ + b₁ < ω·a₂ + b₂  ⇔  a₁ < a₂ ∨ (a₁ = a₂ ∧ b₁ < b₂)`.
`ord_max` trả về cực đại từ điển; `ord_eq` là bằng nhau cấu trúc.

Cùng bản mã hóa đó nằm trong `<implementation>
commands/audit.rs::CliOrdinal` để thư viện chuẩn `.vr` và CLI
khớp nhau từng byte về cách biểu diễn ν. Bản mã hóa dùng chung là
nguồn chân lý duy nhất.

---

## 3. Bảng ν bộ sáu chuẩn {#3-the-standard-six-pack-ν-table}

`core.theory_interop.coord::known_ordinal` cung cấp bảng tra cứu
được tuyển chọn `(framework, ν)` cho bộ sáu chuẩn VVA
([bề mặt kiểm chứng](framework-axioms.md)) cộng thêm phân khớp Actic
trung tính:

| Khung | ν | Luận giải |
|---|---|---|
| `actic.raw` | 0 | Không có nền tảng; phần tử trung tính của dàn. |
| `lurie_htt` | ω | Đầy đủ hóa ∞-phạm trù, hạ tầng tầng ω. |
| `schreiber_dcct` | ω + 2 | ∞-topos gắn kết mở rộng `lurie_htt` với `∫ ⊣ ♭ ⊣ ♯` (thêm hai hình thái). |
| `connes_reconstruction` | ω | Biểu diễn ∞ đại số toán tử; cùng độ sâu với Lurie HTT. |
| `petz_classification` | 2 | Metric ma trận hữu hạn chiều; giải tích bị chặn. |
| `arnold_catastrophe` | 2 | Bộ phân loại dạng chuẩn đối chiều ≤ 4; đối chiều bị chặn. |
| `baez_dolan` | ω + 1 | n-phạm trù với giả thuyết ổn định hóa. |
| `owl2_fs` | 1 | Phân mảnh khả quyết SROIQ DL; bậc nhất với độ sâu hình thái bị chặn. |

Các khung do người dùng định nghĩa rơi về `(0, nội hàm)`. Bảng này
được *tuyển chọn* — các khung cộng đồng yêu cầu thêm mục thông qua
quy trình đăng ký `@framework` chuẩn.

---

## 4. Cờ τ {#4-the-τ-flag}

τ tách biệt các nền tảng *nội hàm* (Per Martin-Löf — kiểu là
mệnh đề, bằng nhau là đường dẫn) khỏi các nền tảng *ngoại diên*
(Bishop — kiểu là tập hợp, bằng nhau là khả quyết). Nhân của Verum
là τ=1 (nội hàm, nền tảng lập phương CCHM); một gói tiên đề khung
là τ=1 nếu phần thân của nó nói về cấu trúc nội hàm
(tương đương, đường dẫn, đồng luân) và τ=0 nếu nó nói về
cấu trúc ngoại diên (đại số toán tử, phép chiếu không gian Hilbert,
metric ma trận bị chặn).

| Khung | τ | Ghi chú |
|---|---|---|
| `actic.raw` | ngoại diên | Ngoại diên tầm thường — không có nền tảng. |
| `lurie_htt` | nội hàm | Tựa phạm trù, tương đương ∞-phạm trù. |
| `schreiber_dcct` | nội hàm | Các nguyên thủy ∞-topos gắn kết là đường dẫn. |
| `connes_reconstruction` | ngoại diên | Sụp đổ theo định nghĩa bộ ba phổ. |
| `petz_classification` | ngoại diên | Các hàm đơn điệu toán tử được quyết định sai khác bằng nhau theo định nghĩa. |
| `arnold_catastrophe` | nội hàm | Dạng chuẩn thảm họa tôpô. |
| `baez_dolan` | nội hàm | Hạ tầng n-phạm trù mang tính nội hàm. |
| `owl2_fs` | nội hàm | Cây cú pháp DL mang thông tin đường dẫn nội hàm. |

Hàm `coord_of(α)` trả về `(α.framework, ν, τ)` —
trực tiếp từ bảng tra cứu.

---

## 5. Phép chiếu `theorem_coord` {#5-the-theoremcoord-projection}

Một định lý thường phụ thuộc vào **nhiều** tiên đề khung.
`theorem_coord` chiếu một danh sách tọa độ MSFS lên
cận trên trong dàn `(Set<Framework>, Ordinal, TauFlag)`:

```verum
public type MsfsTheoremCoord is {
    frameworks: List<Text>,    // đã sắp xếp, loại bỏ trùng lặp
    ordinal:    Ordinal,       // cận trên đúng của các phụ thuộc
    tau:        Bool,          // ∧ (nội hàm khi và chỉ khi mọi phụ thuộc đều nội hàm)
};

public fn theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord;
```

Ngữ nghĩa lý thuyết dàn:

- **`frameworks`** — hợp tập hợp của tên khung theo từng tiên đề.
  Danh sách này là *dấu vết*: định lý cư trú trong những nền tảng Rich nào.
- **`ordinal`** — cận trên đúng (cực đại từ điển) của các số thứ tự theo từng tiên đề.
  Một định lý viện dẫn `lurie_htt` (ω) và `petz_classification` (2)
  có ν = ω; một định lý viện dẫn `schreiber_dcct` (ω+2) và `lurie_htt`
  (ω) có ν = ω+2.
- **`tau`** — *hội*: một định lý là nội hàm chỉ khi
  mọi phụ thuộc đều là nội hàm. Chỉ một phụ thuộc ngoại diên cũng
  lật toàn bộ định lý sang ngoại diên — tính ngoại diên là
  phần tử *hấp thụ* của phép hội τ, phản ánh sự kiện siêu lý thuyết rằng
  một tiên đề ngoại diên trong bất kỳ ngữ cảnh nào đều buộc thành phần
  tiêu thụ nó đi vào lát cắt ngoại diên.

Các định lý không có phụ thuộc hạ xuống `(∅, 0, nội hàm)` —
phần tử đáy của dàn, khớp với mức cơ sở chỉ có nhân.

### 5.1 Ví dụ minh họa {#5-1-worked-example}

```verum
mount core.action.articulation;
mount core.theory_interop.coord;

let mut deps: List<MsfsCoord> = List.new();
deps.push(coord_of(articulation_new("lurie_htt", "Lurie 2009", "yoneda")));
deps.push(coord_of(articulation_new("schreiber_dcct", "Schreiber 2013", "shape")));
deps.push(coord_of(articulation_new("petz_classification", "Petz 1996", "monotone")));

let agg: MsfsTheoremCoord = theorem_coord(deps);

// sup trên { ω, ω+2, 2 } = ω+2
assert(ord_eq(agg.ordinal.clone(), ord_omega_plus(2)));

// petz_classification là ngoại diên ⇒ toàn bộ định lý là ngoại diên
assert(!agg.tau);

// Ba khung được ghi nhận.
assert(agg.frameworks.len() == 3);
```

---

## 6. CLI `verum audit --coord` {#6-the-verum-audit-coord-cli}

`verum audit --coord` duyệt mọi dấu `@framework(name, "citation")`
trong dự án (định lý, bổ đề, hệ quả, tiên đề) và
chiếu từng khung duy nhất sang tọa độ `(Framework, ν, τ)` của nó.
Đầu ra văn bản thuần nhóm theo khung với tiêu đề ν / τ;
đầu ra JSON phát ra cặp có cấu trúc `(omega_coefficient, finite_offset)`
để các thành phần tiêu thụ có thể sắp xếp theo thứ tự từ điển mà không cần
phân tích lại biểu diễn Unicode.

```bash
$ verum audit --coord
         --> Computing MSFS coordinate (Framework, ν, τ) per theorem

MSFS coordinate (Framework, ν, τ) per theorem
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 4 theorem-level marker(s) across 4 framework(s):

  ▸ connes_reconstruction  ν=ω  τ=extensional  (1 marker)
    · axiom spectral_reconstruction  —  Connes-Chamseddine 2008  (src/lib.vr)

  ▸ lurie_htt  ν=ω  τ=intensional  (1 marker)
    · axiom yoneda_full  —  Lurie 2009 — HTT 6.2.2.7  (src/lib.vr)

  ▸ petz_classification  ν=2  τ=extensional  (1 marker)
    · axiom monotone_metrics  —  Petz 1996  (src/lib.vr)

  ▸ schreiber_dcct  ν=ω+2  τ=intensional  (1 marker)
    · axiom cohesive_modalities  —  Schreiber arXiv:1310.7930  (src/lib.vr)
```

Đầu ra JSON (đã rút gọn):

```json
{
  "schema_version": 1,
  "frameworks": [
    {
      "framework": "lurie_htt",
      "ordinal": "ω",
      "ordinal_omega_coefficient": 1,
      "ordinal_finite_offset": 0,
      "tau": true,
      "usages": [
        {
          "item_kind": "axiom",
          "item_name": "yoneda_full",
          "citation": "Lurie 2009 — HTT 6.2.2.7",
          "file": "src/lib.vr"
        }
      ]
    }
  ]
}
```

Cặp có cấu trúc `(ordinal_omega_coefficient, ordinal_finite_offset)`
giúp bảng điều khiển sắp xếp `{ω, ω+2, 2, 0}` chính xác mà không cần
phân tích các ký tự Unicode.

---

## 7. Ba phép toán tương tác lý thuyết {#7-the-three-theory-interop-operations}

`core.theory_interop.core` cung cấp ba phép toán từ bề mặt kiểm chứng:

```verum
public fn load_theory(T: TheoryDescriptor) -> Articulation;        // §10.1
public fn translate(source, target, partial)                       // §10.2
    -> Result<ArticulationFunctor, ObstructionReport>;
public fn check_coherence(translations: List<ArticulationFunctor>) // §10.3
    -> Result<DescentWitness, CoherenceFailure>;
```

### 7.1 `load_theory` — Nhúng Yoneda {#7-1-loadtheory-yoneda-embedding}

Tải một lý thuyết ngoài `T` (các tiên đề + chữ ký + phạm trù mô hình
tùy chọn) và đăng ký nó thành một Articulation thông qua phép nhúng Yoneda
`y: T → PSh(T)`. Phép nhúng là hoàn toàn trung thực, vì vậy
Articulation đã đăng ký tương đương phạm trù với lý thuyết đầu vào.

### 7.2 `translate` — Mở rộng Kan {#7-2-translate-kan-extension}

Tính một hàm tử bộ phận `F₀: source.generators → target` rồi tính
mở rộng Kan trái theo điểm `Lan F₀`. Trả về một
`ArticulationFunctor` (nhân chứng) hoặc một `ObstructionReport`
với độ đo `Obs(F) ∈ [0, 1]`.

Ngưỡng phán quyết §10.2 (được cung cấp trong
`core.theory_interop.coord::TranslationVerdict`):

| Khoảng | Phán quyết | Tiếp nhận? |
|---|---|---|
| `Obs(F) == 0` | Nhân chứng tương đương Morita | có |
| `(0, 0.05]` | Phép dịch mạnh | có |
| `(0.05, 0.20]` | Phép dịch trung bình | có |
| `(0.20, 0.50]` | Phép dịch yếu | có |
| `(0.50, 1]` | Không thể dịch (từ chối) | không |

```verum
let verdict: TranslationVerdict = verdict_of(0.10);
match verdict {
    Moderate => print("translation admitted with caveats"),
    _        => panic("expected Moderate"),
}
assert(verdict_admits(Moderate));
assert(!verdict_admits(Untranslatable));
```

### 7.3 `check_coherence` — Hạ thớ Čech {#7-3-checkcoherence-čech-descent}

Xây dựng biểu đồ đối đơn hình của các giao điểm từng cặp từ một
danh sách phép dịch và xác minh điều kiện đối chu trình trên các
giao điểm bộ ba. Trả về một `DescentWitness` (thành công) hoặc một
`CoherenceFailure` (kèm theo đối chu trình cụ thể bị lỗi).

Đây là **phép toán hạ thớ** cho phép một *mạng lưới* các phép dịch lý thuyết
hình thành một bức tranh nhất quán toàn cục: các phép dịch đồng nhất
trên các giao điểm bộ ba, do đó chúng dán lại thành một lát cắt toàn cục duy nhất.

---

## 8. Nơi tra cứu trong mã nguồn {#8-where-to-look-in-the-codebase}

| Bề mặt | Mã nguồn |
|--------|----------|
| §10.1 `load_theory` (Yoneda) | `core/theory_interop/core.vr` |
| §10.2 `translate` (Mở rộng Kan) và `TranslationVerdict` | `core/theory_interop/core.vr`, `core/theory_interop/coord.vr` |
| §10.3 `check_coherence` (Hạ thớ Čech) | `core/theory_interop/core.vr` |
| §10.4 `coord_of(α)` phép chiếu theo từng phân khớp | `core/theory_interop/coord.vr` |
| §10.4 `theorem_coord` cận trên đa khung | `core/theory_interop/coord.vr` |
| `verum audit --coord` đầu ra văn bản thuần + JSON | mô-đun `audit` |
| Kiểu `Ordinal` có cấu trúc (dạng chuẩn Cantor) | `core/theory_interop/coord.vr` |
| API `register_framework_coord` cho khung do người dùng định nghĩa | `core/theory_interop/coord.vr` |

`verum self-verify --corpus-coord` được bao phủ về mặt chức năng bởi
`verum audit --coord`; cả hai tên đều phát ra cùng một tạo tác.

---

## 9. Đọc thêm {#9-further-reading}

- [Tiên đề khung](framework-axioms.md) — hệ thống `@framework(name, citation)`
  tạo ra các Articulation được tiêu thụ tại đây.
- [Thư viện chuẩn đối ngẫu OC / DC](actic-dual.md) — phía lấy phụ thuộc
  làm trung tâm của tính đối ngẫu; nguồn của `Articulation` và `Enactment`.
- [Vệ sinh phân khớp](articulation-hygiene.md) — vệ sinh bề mặt
  cho các cấu trúc tự tham chiếu tương tác với tầng tiên đề khung.
- [Nhân tin cậy](trusted-kernel.md) — các quy tắc nhân
  (`K-FwAx`, `K-Refine`) tiêu thụ các tiên đề khung.
- 
- Đặc tả MSFS — định nghĩa 2-stack mô-đun `𝔐` và phép chiếu
  `(Fw, ν, τ)` mà API của mô-đun này tuân theo. Tài liệu thượng nguồn
  (bản tiền ấn Sereda, MSFS) là tài liệu tham chiếu chuẩn tắc cho bốn tầng
  `L_Fnd ⊋ L_Cls ⊋ L_Cls_top ⊋ L_Abs` và chứng minh AFN-T rằng `L_Abs == ∅`.
