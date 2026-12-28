---
sidebar_position: 20
title: "Tọa độ MSFS (Framework, ν, τ)"
description: "Tài liệu Verum: Tọa độ MSFS (Framework, ν, τ)."
locale: "vi"
canonicalId: "verification/msfs-coord"
canonicalSha256: "c10ad16c124fab5f"
slug: "/vi/docs/verification/msfs-coord"
---

# Tọa độ MSFS — Dàn `(Framework, ν, τ)` cho các Định lý {#msfs-coordinate-framework-ν-τ-lattice-for-theorems}

> Mọi định lý trong Verum đều có một tọa độ MSFS chuẩn tắc
> `(Framework, ν, τ)`: định lý phụ thuộc vào những nền tảng Rich nào,
> sống ở tầng ν Diakrisis nào, và chứng minh của nó có tính nội hàm
> (τ=1) hay ngoại diên (τ=0). Tọa độ được tính tại thời điểm kiểm toán
> và chiếu định lý vào 2-stack phân loại `𝔐` của MSFS.


---

## Bắt đầu nhanh {#quick-start}

Biểu diễn một bộ ba tọa độ số thứ tự hữu hạn và so sánh các vị trí tầng MSFS theo thứ tự từ điển:

```verum
/// Finite ordinal coordinate triple modeling an MSFS stratum position.
type Coord is { foundation: Int, stratum: Int, level: Int };

fn coord_le(a: &Coord, b: &Coord) -> Bool {
    if a.foundation != b.foundation { return a.foundation < b.foundation; }
    if a.stratum != b.stratum { return a.stratum < b.stratum; }
    a.level <= b.level
}

fn main() {
    let c0 = Coord { foundation: 0, stratum: 1, level: 0 };
    let c1 = Coord { foundation: 0, stratum: 2, level: 1 };
    assert(coord_le(&c0, &c1));
    print(f"msfs-coord ordered: ({c0.foundation},{c0.stratum},{c0.level}) <= ({c1.foundation},{c1.stratum},{c1.level})");
}
```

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
verum audit --coord               # đầu ra văn bản thuần
verum audit --coord --format json # thân thiện với CI
```

Lệnh duyệt mọi `.vr` bên dưới thư mục manifest của dự án hiện tại
(không chấp nhận đối số đường dẫn theo vị trí).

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

Cùng bản mã hóa đó nằm trong `crates/verum_cli/src/commands/audit.rs`
(`CliOrdinal`) để thư viện chuẩn `.vr` và CLI khớp nhau từng byte về
cách biểu diễn ν. Bản mã hóa dùng chung là nguồn chân lý duy nhất.

---

## 3. Bảng ν bộ sáu chuẩn {#3-the-standard-six-pack-ν-table}

`core.theory_interop.coord.coord_for_framework` (được tiêu thụ bởi
`core.theory_interop.coord.coord_of`) cung cấp bảng tra cứu
`(framework, ν, τ)` được tuyển chọn cho các gói nền tảng chuẩn
([bề mặt kiểm chứng](framework-axioms.md)) cộng thêm `owl2_fs` và phân
khớp Actic trung tính:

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

Các khung không xác định / do người dùng định nghĩa ánh xạ tới `MsfsCoordOrigin.Unregistered`
(và `"diakrisis"` ánh xạ tới `MsfsCoordOrigin.MetaClassifier`), mà với chúng
`coord_label()` trả về `Maybe.None` thay vì bộ mặc định `(0, intensional)`.
Danh mục được tuyển chọn trong `core/theory_interop/coord.vr` hiện
bao gồm 28 mục khung cộng thêm `"diakrisis"`.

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

Hàm `coord_of(α)` trả về một `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }`
trong đó `origin` là `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`;
gọi `coord_label(c)` để chiếu ra `Maybe<MsfsLabel>` (`{ ordinal, tau }`).

---

## 5. Phép chiếu `theorem_coord` {#5-the-theoremcoord-projection}

Một định lý thường phụ thuộc vào **nhiều** tiên đề khung.
`theorem_coord` gộp một danh sách tọa độ MSFS thành một
`MsfsTheoremCoord`:

```verum
public type MsfsLabel is {
    public ordinal: Ordinal,
    public tau:     Bool,      // true = nội hàm, false = ngoại diên
};

public type MsfsTheoremCoord is {
    dependencies:   List<MsfsCoord>,
    dependency_max: Maybe<MsfsLabel>,
};

public fn theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord;
public fn dependency_coords(t: MsfsTheoremCoord) -> List<MsfsCoord>;
public fn dependency_label(t: MsfsTheoremCoord) -> Maybe<MsfsLabel>;
```

Ngữ nghĩa lý thuyết dàn:

- **`dependencies`** (`dependency_coords`) — bảo toàn mọi `MsfsCoord`
  đầu vào theo đúng thứ tự cùng với `MsfsCoordOrigin` của nó.
- **`dependency_max.ordinal`** — cận trên đúng (cực đại từ điển) của các số thứ tự
  theo từng tiên đề khi mọi phụ thuộc đều có nhãn hợp lệ. Một định lý viện dẫn
  `lurie_htt` (ω) và `petz_classification` (2) có ν = ω; một định lý viện dẫn
  `schreiber_dcct` (ω+2) và `lurie_htt` (ω) có ν = ω+2.
- **`dependency_max.tau`** — *hội*: một định lý là nội hàm chỉ khi
  mọi phụ thuộc đều là nội hàm. Chỉ một phụ thuộc ngoại diên cũng
  lật toàn bộ định lý sang ngoại diên — tính ngoại diên là
  phần tử *hấp thụ* của phép hội τ.

Đầu vào rỗng — hoặc bất kỳ danh sách đầu vào nào chứa mục `Unregistered`,
`MetaClassifier`, hoặc số thứ tự không hợp lệ — sẽ trả về
`dependency_max: Maybe.None` (`"Empty inputs have no maximum"`).

### 5.1 Ví dụ minh họa {#5-1-worked-example}

```verum
mount core.action.articulation;
mount core.theory_interop.coord;

let mut deps: List<MsfsCoord> = List.new();
deps.push(coord_of(articulation_new("lurie_htt", "Lurie 2009", "yoneda")));
deps.push(coord_of(articulation_new("schreiber_dcct", "Schreiber 2013", "shape")));
deps.push(coord_of(articulation_new("petz_classification", "Petz 1996", "monotone")));

let agg: MsfsTheoremCoord = theorem_coord(deps);

// sup trên { ω, ω+2, 2 } = ω+2, và petz_classification là ngoại diên (tau = false)
match dependency_label(agg.clone()) {
    Maybe.Some(label) => {
        assert(ord_eq(label.ordinal, ord_omega_plus(2)));
        assert(!label.tau);
    },
    Maybe.None => panic("expected complete dependency label"),
}

// Ba phụ thuộc được ghi nhận.
assert(dependency_coords(agg).len() == 3);
```

---

## 6. CLI `verum audit --coord` {#6-the-verum-audit-coord-cli}

`verum audit --coord` duyệt mọi dấu `@framework(name, "citation")`
trong dự án (định lý, bổ đề, hệ quả, tiên đề) và
chiếu từng khung duy nhất sang tọa độ `(Framework, ν, τ)` của nó.
Đầu ra văn bản thuần nhóm theo khung với phần tóm tắt theo từng định lý;
đầu ra JSON (`schema_version: 3`) phát ra `parsed_files`,
`skipped_files`, `frameworks` (mỗi mục kèm `origin` và cặp có cấu trúc
`ordinal_omega_coefficient` / `ordinal_finite_offset`),
`per_theorem`, `malformed`, và `invalid_verify`:

```bash
$ verum audit --coord
         --> Computing MSFS coordinate (Framework, ν, τ) per theorem

Declared MSFS framework labels (Framework, ν, τ)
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
  "schema_version": 3,
  "parsed_files": 1,
  "skipped_files": 0,
  "frameworks": [
    {
      "framework": "lurie_htt",
      "origin": "catalogue",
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
  ],
  "per_theorem": [],
  "malformed": [],
  "invalid_verify": []
}
```

Cặp có cấu trúc `(ordinal_omega_coefficient, ordinal_finite_offset)`
giúp bảng điều khiển sắp xếp `{ω, ω+2, 2, 0}` chính xác mà không cần
phân tích các ký tự Unicode.

---

## 7. Ba phép toán tương tác lý thuyết {#7-the-three-theory-interop-operations}

`core.theory_interop.core` cung cấp ba phép toán tương tác lý thuyết cốt lõi:

```verum
public fn load_theory(
    registry: &mut TheoryRegistry,
    theory: Theory,
) -> Maybe<LoadedTheory>;                                    // §10.1

public fn translate(
    source: &LoadedTheory,
    target: &LoadedTheory,
    partial_map: &List<(Int, Int)>,
) -> Maybe<TranslationResult>;                               // §10.2

public fn check_coherence(
    registry: &TheoryRegistry,
    translation_pairs: &List<(Text, Text)>,
) -> CoherenceResult;                                        // §10.3
```

### 7.1 `load_theory` — Nhúng Yoneda {#7-1-loadtheory-yoneda-embedding}

Đăng ký một `Theory` có tên (các khẳng định và đồ thị phụ thuộc) vào một
`TheoryRegistry` và trả về `Maybe.Some(LoadedTheory)` với một handle sổ
đăng ký đơn điệu (trả về `Maybe.None` nếu tên rỗng hoặc đã được đăng ký
trước đó).

### 7.2 `translate` — Mở rộng Kan {#7-2-translate-kan-extension}

Tính các cận khẳng định bảo toàn/lạc quan và mức độ cản trở
`Obs(F) ∈ [0, 1]` từ một ánh xạ chỉ số khẳng định bộ phận `partial_map`
giữa `source` và `target`, trả về `Maybe.Some(TranslationResult)` (hoặc
`Maybe.None` khi chỉ số không hợp lệ hoặc trùng nguồn).

Ngưỡng phán quyết §10.2 (trong
`core.theory_interop.coord.TranslationVerdict`):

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
    TranslationVerdict.Moderate => print("translation admitted with caveats"),
    _                           => panic("expected Moderate"),
}
assert(verdict_admits(TranslationVerdict.Moderate));
assert(!verdict_admits(TranslationVerdict.Untranslatable));
```

### 7.3 `check_coherence` — Hạ thớ Čech {#7-3-checkcoherence-čech-descent}

Kiểm tra các phép dịch từng cặp đã đăng ký liệt kê trong `translation_pairs`
đối chiếu với `registry` và xác minh tính nhất quán tam giác/hợp thành
trên các phần chồng lấn, trả về một `CoherenceResult` kèm theo các vi phạm
được ghi nhận và mức độ cản trở.

Đây là **phép toán hạ thớ** cho phép một *mạng lưới* các phép dịch lý thuyết
hình thành một bức tranh nhất quán toàn cục: các phép dịch đồng nhất
trên các giao điểm bộ ba, do đó chúng dán lại thành một lát cắt toàn cục duy nhất.

---

## 8. Nơi tra cứu trong mã nguồn {#8-where-to-look-in-the-codebase}

| Bề mặt | Mã nguồn |
|--------|----------|
| §10.1 `load_theory` | `core/theory_interop/core.vr` |
| §10.2 `translate` và `TranslationVerdict` | `core/theory_interop/core.vr`, `core/theory_interop/coord.vr` |
| §10.3 `check_coherence` | `core/theory_interop/core.vr` |
| §10.4 `coord_of(α)` và `msfs_coord(...)` | `core/theory_interop/coord.vr` |
| §10.4 `theorem_coord` cận trên đa khung | `core/theory_interop/coord.vr` |
| `verum audit --coord` đầu ra văn bản thuần + JSON | `crates/verum_cli/src/commands/audit.rs` |
| Kiểu `Ordinal` có cấu trúc (dạng chuẩn Cantor) | `core/theory_interop/coord.vr` |
| Trình trợ giúp bảo toàn ε(α) tự cảm sinh | `core/theory_interop/coord.vr` (`auto_induced_epsilon_coord`, `auto_induced_epsilon_coord_preserves`) |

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
- Đặc tả MSFS — định nghĩa 2-stack mô-đun `𝔐` và phép chiếu
  `(Fw, ν, τ)` mà API của mô-đun này tuân theo. Tài liệu thượng nguồn
  (bản tiền ấn Sereda, MSFS) là tài liệu tham chiếu chuẩn tắc cho bốn tầng
  `L_Fnd ⊋ L_Cls ⊋ L_Cls_top ⊋ L_Abs` và chứng minh AFN-T rằng `L_Abs == ∅`.
