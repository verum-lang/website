---
sidebar_position: 11
title: Danh mục chiến thuật
description: "Tài liệu Verum: Danh mục chiến thuật."
locale: "vi"
canonicalId: "tooling/tactic-catalogue"
canonicalSha256: "ba2483b3f0e466ad"
slug: "/vi/docs/tooling/tactic-catalogue"
---

# `verum tactic` — Danh mục bộ tổ hợp chiến thuật cấp công nghiệp {#verum-tactic-industrial-grade-tactic-combinator-catalogue}

Trang này là tài liệu tham chiếu đầy đủ cho hệ thống chiến thuật của Verum — được viết cho nhà phát triển chưa từng chứng minh một định lý nào trước đây. Chúng ta bắt đầu từ các nguyên lý gốc (chiến thuật *là gì*? tại sao chúng ta cần chúng?), xây dựng mô hình tư duy ngăn xếp mục tiêu, và chỉ sau đó mới đi sâu vào 15 bộ tổ hợp chuẩn cùng các định luật đại số của chúng.

Khi đọc xong, bạn sẽ nắm được:

- Mục tiêu chứng minh là gì và Verum biểu diễn nó như thế nào.
- Tại sao các chứng minh được xây dựng từng chiến thuật một, với nhân chứng minh kiểm tra mọi bước.
- 15 bộ tổ hợp chuẩn kết hợp với nhau để tạo nên mọi chứng minh trong Verum.
- 12 định luật đại số mà trình đơn giản hóa chứng minh sử dụng để chuẩn hóa các biểu thức chiến thuật.
- Cách `verum tactic list / explain / laws` cung cấp danh mục này một cách lập trình được.

Nếu bạn đã quen thuộc với Coq / Lean / Isabelle, có thể lướt thẳng xuống mục **[15 bộ tổ hợp chuẩn](#the-15-canonical-combinators)**. Nếu bạn chưa từng viết chứng minh, hãy bắt đầu tại đây.

---

## Bắt đầu nhanh {#quick-start}

Giải tỏa hai định lý đồng nhất thức đại số với `proof by auto` trong cùng
mô-đun với một `fn main()` có thể chạy được:

```verum
theorem add_zero_left(x: Int): 0 + x == x {
    proof by auto
}

theorem mul_one_right(x: Int): x * 1 == x {
    proof by auto
}

fn main() {
    assert_eq(0 + 19, 19);
    assert_eq(19 * 1, 19);
    print("tactic-catalogue ok");
}
```

## Chiến thuật là gì? {#what-is-a-tactic}

Một **định lý** là một khẳng định: "với mọi số nguyên `x`, nếu `x > 0` thì `succ(x) > 0`". Một **chứng minh** là kiến thiết biện minh cho khẳng định đó.

Trong một ngôn ngữ lập trình không có hỗ trợ chứng minh, khẳng định chỉ là một dòng chú thích. Trong Verum, bạn viết định lý song hành cùng chứng minh của nó, và **nhân chứng minh** — phần lõi nhỏ, đáng tin cậy của Verum — chỉ chấp nhận chứng minh nếu mọi bước suy diễn đều hợp lệ. Khi nhân chấp nhận, định lý trở thành một phần của kho chứng minh mãi mãi và không một chỉnh sửa nào trong tương lai có thể làm suy yếu nó.

Nhưng làm thế nào để bạn *xây dựng* chứng minh? Bạn có thể tự tay viết toàn bộ biểu thức chứng minh — từng ràng buộc biến, từng bước nâng cấp kiểu, từng lời gọi quy tắc nhân. Với một định lý dài một dòng thì điều này ổn; nhưng với một kho chứng minh thực thụ thì không thể viết nổi. Một định lý Verum điển hình tạo ra hàng chục lượt áp dụng quy tắc nhân ở tầng bên dưới.

Một **chiến thuật** (`tactic`) là một chỉ dẫn nhỏ có nghĩa là "chạy bước chứng minh này trên mục tiêu hiện tại." Ví dụ:

- `intro` — "nếu mục tiêu là `forall x. P(x)`, hãy đưa `x` vào và rút gọn mục tiêu thành `P(x)`."
- `apply succ_pos` — "bổ đề `succ_pos` chứng minh một điều có kết luận khớp với mục tiêu của tôi; hãy dùng nó."
- `auto` — "hãy thử các bước tự động hóa chuẩn: đơn giản hóa, tính phản xạ, các thủ tục quyết định, v.v."

Bạn viết chứng minh dưới dạng **chuỗi các chiến thuật**. Nhân chứng minh duyệt qua từng chiến thuật, xác minh tác động của nó, và hoặc chấp nhận (mục tiêu được giải tỏa) hoặc từ chối (một thông báo lỗi cho bạn biết điều gì đã sai). Bạn không bao giờ phải trực tiếp tạo các biểu thức nhân — các chiến thuật làm việc đó thay bạn.

```verum
@verify(formal)
public theorem succ_pos(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        intro                    // đưa x và giả thiết x > 0 vào ngữ cảnh
        apply add_pos_pos        // succ(x) = x + 1; cả hai số hạng đều dương
        auto                     // giải tỏa mọi mục tiêu tầm thường còn sót lại
    };
```

Ba chiến thuật → định lý được nhân chấp nhận. Không hề thấy bất kỳ biểu thức chứng minh thô nào.

---

## Mô hình ngăn xếp mục tiêu {#the-goal-stack-model}

Khi nhân bắt đầu kiểm tra một chứng minh, nó đưa ra cho bạn một **mục tiêu** (`goal`): định lý bạn đang cố gắng chứng minh (mệnh đề `ensures` kết hợp với ngữ cảnh cục bộ — các biến, giả thiết, bổ đề trong phạm vi).

Mỗi chiến thuật thực hiện một trong ba việc:

1. **Đóng mục tiêu** — nhân đánh dấu chứng minh hoàn tất cho mục tiêu này. Không còn việc mới.
2. **Thay thế mục tiêu bằng một mục tiêu nhỏ hơn** — ví dụ `intro` trên `P -> Q` rút gọn mục tiêu thành `Q` (với `P` được chuyển vào ngữ cảnh giả thiết).
3. **Tách mục tiêu thành nhiều mục tiêu** — ví dụ `split` trên `A ∧ B` sinh ra hai mục tiêu: `A` và `B`. Mỗi mục tiêu phải được giải tỏa riêng rẽ.

Vì vậy tại bất kỳ thời điểm nào, trạng thái chứng minh của bạn là một **ngăn xếp các mục tiêu đang mở**. Phần thân chứng minh phải kết thúc với ngăn xếp rỗng. Nếu một chiến thuật đóng được một trong ba mục tiêu, bạn còn lại hai mục tiêu; chiến thuật tiếp theo tác động lên phần tử đỉnh của ngăn xếp.

Đây là nền tảng cho các **bộ tổ hợp tập trung (focus combinators)** bên dưới (`all_goals`, `index_focus`, `named_focus`, `per_goal_split`): chúng cho phép bạn hướng sự chú ý trải khắp ngăn xếp mục tiêu đang mở thay vì chỉ ở đỉnh ngăn xếp.

---

## "Được nhân kiểm tra" có nghĩa là gì? {#what-does-kernel-checked-mean}

Verum tuân theo **nguyên lý LCF**: chỉ một phần lõi nhỏ (nhân chứng minh) được tin cậy để kiến thiết các biểu thức chứng minh. Mọi chiến thuật, dù khéo léo đến đâu, cuối cùng đều phát ra một lời gọi quy tắc nhân để nhân kiểm tra. Nếu nhân từ chối, chiến thuật thất bại — không có cách nào để ghi nhận một chứng minh sai lệch.

Điều này có nghĩa là:

- Một chiến thuật do người dùng định nghĩa bị lỗi có thể thất bại rõ ràng, nhưng không thể tạo ra một định lý sai.
- Một bước chứng minh do LLM sinh ra (xem **[Giao thức chiến thuật LLM](/vi/docs/tooling/llm-tactic)**) được nhân kiểm tra lại; ảo giác của LLM không thể làm ô nhiễm kho chứng minh.
- Một trình tự động hóa cấu hình sai (`auto` trả về biểu thức sai) bị bắt ngay tại ranh giới, không phải sau khi chứng minh đã được ghi nhận.

Nhân có kích thước nhỏ (một tập cố định gồm các quy tắc suy diễn — 17 quy tắc định kiểu và chuyển đổi trong trình kiểm tra gốc khả chuyển `proof_checker`, 25 quy tắc được kiểm toán hiển thị qua `verum audit --kernel-rules`, và 38 biến thể định kiểu trong `verum_kernel::proof_tree::KernelRule`; xem **[Nhân tin cậy](/vi/docs/verification/trusted-kernel)**). Mọi thứ bạn đọc trong trang này đều nằm **bên ngoài** nhân: chiến thuật, bộ tổ hợp, trình đơn giản hóa, bộ tìm kiếm chứng minh. Nhân không quan tâm chiến thuật nào đã tạo ra một biểu thức; nó chỉ kiểm tra xem biểu thức đó có đúng dạng hợp lệ hay không. Sự tách biệt này chính là yếu tố giữ cho ranh giới tin cậy của Verum chặt chẽ.

---

## Tại sao lại dùng bộ tổ hợp? {#why-combinators}

Một tập nhỏ các chiến thuật xử lý từng mục tiêu riêng lẻ, nhưng bạn cần kết hợp chúng: "làm cái này, rồi làm cái kia"; "thử cái này, nếu hỏng thì quay về cái kia"; "lặp lại cái này cho đến khi mục tiêu ngừng thay đổi"; "làm cái này trên mọi mục tiêu còn lại". Những phép kết hợp này chính là các **bộ tổ hợp** (`combinators`).

Verum cung cấp đúng 15 bộ tổ hợp chuẩn vì chúng bao phủ mọi mẫu kết hợp mà không trùng lặp và không có khoảng trống:

| Nhu cầu | Bộ tổ hợp |
|---|---|
| chạy hai chiến thuật theo thứ tự | `seq` (`a ; b`) |
| thử `a`; nếu thất bại, thử `b` | `orelse` (`a \|\| b`) |
| thử nhiều phương án, giữ phương án đầu tiên thành công | `first_of` (`first { … }`) |
| chạy một chiến thuật tới điểm bất động | `repeat` |
| tương tự nhưng giới hạn theo số lần | `repeat_n` |
| thử một chiến thuật; không làm gì nếu thất bại | `try` |
| cam kết đóng hoàn toàn mục tiêu | `solve` |
| chiến thuật luôn thành công mà không làm gì | `skip` |
| chiến thuật luôn thất bại | `fail` |
| chạy một chiến thuật trên mọi mục tiêu đang mở | `all_goals` |
| tập trung vào mục tiêu đang mở thứ i | `index_focus` |
| tập trung vào một mục tiêu theo nhãn | `named_focus` |
| chia các nhánh một-đối-một qua các mục tiêu đang mở | `per_goal_split` |
| đưa vào một sự kiện trung gian theo kiểu tiến tới | `have` |
| áp dụng một bổ đề với các đối số tường minh | `apply_with` |

Cùng nhau, chúng tạo thành một đại số nhỏ và hoàn chỉnh. Trình đơn giản hóa chứng minh sử dụng các định luật đại số bên dưới để chuẩn hóa các biểu thức chiến thuật trước khi nhân nhìn thấy chúng — `skip ; t` trở thành `t`, `(t || u) || v` trở thành `t || (u || v)`, v.v.

---

## Ví dụ hoàn chỉnh từ đầu đến cuối {#end-to-end-worked-example}

Hãy chứng minh một định lý từ đầu chỉ sử dụng các bộ tổ hợp chuẩn.

Khẳng định: **với mọi số nguyên x, nếu x dương, thì x + 1 cũng dương**.

```verum
mount core.proof.tactics.*;          // đưa các chiến thuật chuẩn vào phạm vi

@verify(formal)
public theorem succ_pos_explicit(x: Int)
    requires x > 0
    ensures x + 1 > 0
    proof by {
        // Bước 1: đưa giả thiết `x > 0` vào ngữ cảnh cục bộ
        // dưới dạng một giả thiết có tên `h`.
        intro h

        // Bước 2: viết lại mục tiêu bằng số học đơn giản.
        // `linarith` là thủ tục quyết định cho số học tuyến tính
        // trên số nguyên — nó thấy `h : x > 0` và chứng minh
        // `x + 1 > 0`.
        linarith
    };
```

Hai chiến thuật. Nhân chứng minh duyệt qua chúng:

- `intro h` — thấy `forall x. x > 0 -> x + 1 > 0` (mục tiêu đã được trau chuốt); đưa `x` vào và ràng buộc `x > 0` thành `h`; mục tiêu mới: `x + 1 > 0`.
- `linarith` — thấy mục tiêu `x + 1 > 0` với `h : x > 0` trong phạm vi; chạy thủ tục quyết định số học tuyến tính; tạo ra một chứng minh đóng; ngăn xếp mục tiêu lúc này rỗng.

Chứng minh hoàn tất. Nhân phát ra chứng chỉ, hàm băm bao đóng được ghi lại (xem **[Bộ đệm gia tăng](/vi/docs/tooling/incremental-cache)**), và định lý trở thành một phần vĩnh viễn của kho chứng minh.

Nếu bạn viết sai chiến thuật — chẳng hạn `apply some_nonsense_lemma` — nhân sẽ tạo ra một từ chối có cấu trúc cho bạn biết bước nào thất bại và tại sao. Xem **[Sửa chữa chứng minh](/vi/docs/tooling/proof-repair)** để tìm hiểu động cơ gợi ý có cấu trúc giúp biến những lần từ chối đó thành các bản sửa khả thi.

---

## 15 bộ tổ hợp chuẩn {#the-15-canonical-combinators}

Danh mục này là **nguồn chân lý duy nhất** cho hệ thống chiến thuật của Verum. Tính năng tự động hoàn thành trên IDE, trình tạo tài liệu, trình đơn giản hóa chứng minh và việc ghim hình dạng trên CI đều đọc từ đây. Lệnh con `verum tactic` cung cấp danh mục này một cách lập trình được.

### Phân loại {#categories}

15 bộ tổ hợp được nhóm thành 5 phân loại khái niệm:

| Phân loại | Thành viên | Vai trò |
|---|---|---|
| **identity** | `skip`, `fail` | Phần tử đơn vị cho `seq` / `orelse` (tính trung hòa đại số). |
| **composition** | `seq`, `orelse`, `first_of` | Kết hợp nhiều chiến thuật thành một. |
| **control** | `repeat`, `repeat_n`, `try`, `solve` | Điều khiển luồng ước lượng (vòng lặp, thất bại mềm, bảo vệ giải tỏa toàn phần). |
| **focus** | `all_goals`, `index_focus`, `named_focus`, `per_goal_split` | Hướng sự chú ý trên ngăn xếp mục tiêu đang mở. |
| **forward** | `have`, `apply_with` | Suy diễn tiến (forward chaining) theo phong cách Lean / SSReflect. |

`verum tactic list --category <C>` lọc theo phân loại; `verum tactic explain <name>` cung cấp tài liệu đầy đủ cho một bộ tổ hợp đơn lẻ.

### Nhóm đơn vị (`identity`) {#identity}

#### `skip` {#skip}

Chiến thuật đơn vị. Luôn thành công, giữ nguyên trạng thái chứng minh không đổi. Phần tử đơn vị cho `seq`: `skip ; t ≡ t ≡ t ; skip`.

Bạn sẽ không bao giờ viết `skip` đứng một mình, nhưng nó đóng vai trò trụ cột trong các bộ tổ hợp có điều kiện:

```verum
if has_hypothesis(h) { intro } else { skip }
```

Nếu `h` nằm trong phạm vi, `intro` chạy; ngược lại câu lệnh điều kiện thu gọn thành không tác vụ (no-op).

#### `fail` {#fail}

Chiến thuật luôn thất bại. Phần tử đơn vị cho `orelse`: `fail || t ≡ t`. Buộc người dùng phải cung cấp một nhánh thành công trong các chuỗi nơi việc trôi qua thành "không làm gì" sẽ là một lỗi:

```verum
first { specialised_tactic; fail }
//      ^^^^^^^^^^^^^^^^^^  ^^^^
//      PHẢI đóng mục tiêu; không có dự phòng.
```

### Nhóm kết hợp (`composition`) {#composition}

#### `seq` (`t1 ; t2`) {#seq-t1-t2}

Kết hợp tuần tự: chạy `t1`, sau đó chạy `t2` trên mọi mục tiêu con sinh ra. Có tính kết hợp; trình đơn giản hóa chuẩn hóa về kết hợp phải.

```verum
intro ; split ; auto
```

Lệnh này chạy `intro`, sau đó trên mỗi mục tiêu đang mở chạy `split`, rồi trên mỗi mục tiêu thu được chạy `auto`.

#### `orelse` (`t1 || t2`) {#orelse-t1-t2}

Lựa chọn: thử `primary`; nếu thất bại, thử `fallback`. Thành công đầu tiên sẽ thắng. Được dùng nhiều trong các chuỗi điều phối:

```verum
ring || nlinarith
```

`ring` nhanh nhưng chỉ xử lý các đồng nhất thức vành; `nlinarith` chậm hơn nhưng tổng quát hơn. Thử `ring` trước; khi thất bại, quay về phương án sau.

#### `first_of` (`first { t1; t2; … }`) {#firstof-first-t1-t2}

Lựa chọn thành công đầu tiên trên một danh sách. Tương đương với `orelse` lồng nhau nhưng dễ đọc hơn khi có từ ba phương án trở lên. Dạng một phần tử thu gọn thành: `first_of([t]) ≡ t`.

```verum
tactic pick_solver() {
    first { refl; assumption; auto; smt }
}

// Cũng chấp nhận dạng danh sách ngăn cách bằng dấu phẩy:
tactic pick_solver_list() {
    first [ refl, assumption, auto, smt ]
}
```

### Nhóm điều khiển (`control`) {#control}

#### `repeat` {#repeat}

Lặp không giới hạn. Dừng ở điểm bất động hoặc khi phần thân thất bại / không tạo ra tiến triển. Tính dừng được đảm bảo bởi bộ phát hiện "mục tiêu không đổi" của trình quản lý trạng thái chứng minh — bất kỳ chiến thuật nào không làm tiến trạng thái sẽ dừng vòng lặp.

```text
repeat { simp ; rewrite_with(assoc) }
```

Lệnh này tiếp tục đơn giản hóa và viết lại cho đến khi biểu thức ổn định.

#### `repeat_n` (`repeat_n(count, body)`) {#repeatn-repeatn-count-body}

Lặp có chặn; chạy `body` tối đa `count` lần. Hai lối tắt đại số mà trình đơn giản hóa khai thác:

- `repeat_n(0, t) ≡ skip` — không lần lặp nào thì không thể thực hiện công việc gì, nên thu gọn luôn.
- `repeat_n(1, t) ≡ t` — một lần lặp chính là phần thân; chi phí vòng lặp chỉ quan sát được từ `n ≥ 2`.

#### `try` (`try { t }`) {#try-try-t}

Thất bại mềm (soft-fail). Chạy `body`; nếu thất bại, trạng thái chứng minh không đổi và `try` vẫn thành công. Khử đường cú pháp (desugar) thành `t || skip`.

```verum
try { norm_num } ; auto
```

Chạy `norm_num` nếu áp dụng được; ngược lại giữ nguyên trạng thái và đi tiếp. Hữu ích như một tiền tố "có thì tốt".

#### `solve` (`solve { t }`) {#solve-solve-t}

**Bộ bảo vệ giải tỏa toàn phần.** Chạy `body`; nếu bất kỳ mục tiêu nào vẫn mở, làm THẤT BẠI toàn bộ chiến thuật. Đây là giao ước mạnh nhất mà một bộ tổ hợp có thể khai báo: nó cam kết đóng hoàn toàn mục tiêu đang tập trung.

```verum
solve { intro ; auto }   // cam kết đóng hoàn toàn mục tiêu
```

Định luật đại số: `solve { skip } ≡ fail` bất cứ khi nào danh sách mục tiêu vẫn khác rỗng. Hãy dùng `solve` ở các lá chứng minh nơi bạn kỳ vọng giải tỏa hoàn toàn — nếu phần "tự động hóa" của bạn vô tình bỏ sót một mục tiêu mở, `solve` sẽ làm lỗi lộ diện ngay thay vì để chứng minh lặng lẽ thành công một nửa.

### Nhóm tập trung (`focus`) {#focus}

#### `all_goals` (`all_goals { t }`) {#allgoals-allgoals-t}

Áp dụng `body` lên từng mục tiêu đang mở một cách độc lập. Thất bại nếu `body` thất bại trên bất kỳ mục tiêu nào. Thường đi cặp với các chiến thuật phân nhánh:

```verum
split ; all_goals { auto }
```

Sau khi `split` tạo ra hai mục tiêu (`A` và `B`), `all_goals { auto }` chạy `auto` trên mỗi mục tiêu.

`all_goals { skip } ≡ skip` — áp dụng `skip` cho mọi mục tiêu về mặt vận hành là một lệnh không tác vụ.

#### `index_focus` (`i: t`) {#indexfocus-i-t}

Tập trung vào mục tiêu thứ `i` (đánh số từ 1). Chỉ chạy `body` trên mục tiêu đó; các mục tiêu khác được giữ nguyên để xử lý sau.

```text
split ; 1: { auto } ; 2: { ring }
```

Sau khi `split` tạo ra hai mục tiêu, chạy `auto` trên mục tiêu đầu tiên và `ring` trên mục tiêu thứ hai.

#### `named_focus` (`case label => t`) {#namedfocus-case-label-t}

Tập trung vào mục tiêu mang nhãn `label`. Nhãn mục tiêu đến từ các bước đưa vào như `intro_as` / `case`.

```text
destruct h ;
  case left  => { auto } ;
  case right => { contradiction }
```

Khi `destruct h` tạo ra hai mục tiêu có tên (`left` và `right`), mỗi nhánh xử lý chỉ chạy trên nhánh mang nhãn tương ứng của nó.

#### `per_goal_split` (`[t1; t2; t3]`) {#pergoalsplit-t1-t2-t3}

Phân phối các nhánh qua các mục tiêu đang mở theo tỷ lệ một-đối-một. Thất bại nếu số lượng mục tiêu khác với số lượng nhánh — sự khớp chặt chẽ này là có chủ đích: âm thầm bỏ qua một nhánh khi số mục tiêu ít hơn dự kiến sẽ che giấu lỗi logic.

```verum
split ; [ auto ; ring ]
```

Nhánh đầu tiên xử lý mục tiêu thứ nhất, nhánh thứ hai xử lý mục tiêu thứ hai. Nếu `split` tạo ra ba mục tiêu thay vì hai, chiến thuật sẽ thất bại ngay lập tức.

### Nhóm suy diễn tiến (`forward`) {#forward}

Các bộ tổ hợp theo kiểu suy diễn tiến đưa vào các sự kiện trung gian mà phần còn lại của chứng minh có thể trích dẫn theo tên. Điều này tương phản với suy diễn lùi (`intro` / `apply`), vốn làm việc ngược từ mục tiêu.

#### `have` (`have h : T := { proof }`) {#have-have-h-t-proof}

Đưa giả thiết vào theo kiểu suy diễn tiến. Chứng minh `T` thông qua `proof`, ràng buộc nó thành `h`, và tiếp tục với mục tiêu ban đầu.

```text
have h : x > 0 := { norm_num } ; rewrite_with(h)
```

Sau bước này, `h` là một giả thiết bạn có thể trích dẫn về sau trong chứng minh. Thất bại nếu `proof` không giải tỏa được `T` — tên được ràng buộc chỉ đi vào phạm vi khi thành công.

#### `apply_with` (`apply X with [a, b, …]`) {#applywith-apply-x-with-a-b}

Áp dụng bổ đề với khởi tạo tường minh. Dùng khi suy diễn kiểu không thể tự chọn đúng nhân chứng (witness). Các đối số được thay thế vào các biến kiểu của bổ đề theo thứ tự khai báo; số lượng không khớp sẽ thất bại ngay lập tức.

```text
apply add_comm with [a, b]
```

Về tinh thần tương đương với `apply add_comm; instantiate(a); instantiate(b)`, nhưng gọn trong một dòng.

---

## 12 định luật đại số {#the-12-algebraic-laws}

Trình đơn giản hóa chứng minh khai thác các đồng nhất thức này để chuẩn hóa biểu thức chiến thuật trước khi ước lượng. Hiểu rõ chúng rất hữu ích khi bạn đọc hoặc gỡ lỗi một biểu thức chứng minh — trình đơn giản hóa có thể đã viết lại những gì bạn viết.

| Định luật | Phát biểu |
|---|---|
| `seq-left-identity` | `skip ; t                     ≡ t` |
| `seq-right-identity` | `t ; skip                     ≡ t` |
| `seq-associative` | `(t ; u) ; v                  ≡ t ; (u ; v)` |
| `orelse-left-identity` | `fail \|\| t                  ≡ t` |
| `orelse-right-identity` | `t \|\| fail                  ≡ t` |
| `orelse-associative` | `(t \|\| u) \|\| v            ≡ t \|\| (u \|\| v)` |
| `repeat-zero-is-skip` | `repeat_n(0, t)               ≡ skip` |
| `repeat-one-is-body` | `repeat_n(1, t)               ≡ t` |
| `try-equals-orelse-skip` | `try { t }                    ≡ t \|\| skip` |
| `solve-of-skip-fails-when-open` | `solve { skip }               ≡ fail (when goals open)` |
| `first-of-singleton-collapses` | `first_of([t])                ≡ t` |
| `all-goals-of-skip-is-skip` | `all_goals { skip }           ≡ skip` |

Mỗi định luật đều được gắn khóa tới các bộ tổ hợp tham gia trong lược đồ JSON bên dưới.

:::note{title="&quot;Đúng&quot; có nghĩa là gì đối với các định luật này"}
Tám trong số mười hai định luật có một vị từ chuyên biệt (`check_andthen_left_identity` và các hàm cùng nhóm trong `crates/verum_smt/src/tactic_laws.rs`) quyết định chúng dựa trên tính bằng nhau về mặt cấu trúc của cây bộ tổ hợp; bốn định luật còn lại được kiểm tra thông qua `normalize()`. Một bộ kiểm thử đơn vị bao phủ chúng trên các chiến thuật nguyên thủy, và hai trong số đó ghim chính bảng kiểm kê — rằng `SIMPLIFIER_APPLIES` có đúng mười hai mục, và mọi định luật trong danh mục đều xuất hiện trong đó — để một định luật không thể âm thầm trở thành dạng "chỉ có trong tài liệu".

Chúng được kiểm tra như **các đồng nhất thức quy tắc viết lại trên đại số bộ tổ hợp**, ở đúng tầng mà trình đơn giản hóa tiêu thụ chúng. Chúng không được kiểm chứng bằng máy dưới dạng các phép tương đương ngữ nghĩa trên trạng thái chứng minh: các bộ tổ hợp chiến thuật hiện chưa có kho chứng minh phía Verum, và `core/proof/tactics/` không chứa `theorem` nào.
:::

---

## Giao diện CLI {#cli-surface}

```bash
verum tactic list    [--category <C>] [--format plain|json]
verum tactic explain <name>           [--format plain|json]
verum tactic laws                     [--format plain|json]
```

### `verum tactic list` {#verum-tactic-list}

In ra mọi bộ tổ hợp trong danh mục chuẩn kèm bản tóm tắt ngữ nghĩa trên một dòng. Đầu ra JSON đi kèm lược đồ ổn định:

```json
{
  "schema_version": 1,
  "count": 15,
  "entries": [
    {
      "name": "solve",
      "category": "control",
      "signature": "solve(body: Tactic)",
      "semantics": "Total-discharge guard. Runs `body`; if any open goal remains, the whole tactic FAILS.",
      "example": "solve { intro ; auto }   // commits to fully closing the goal",
      "doc_anchor": "tactic-solve",
      "laws": ["solve-of-skip-fails-when-open"]
    }
  ]
}
```

Khi không có `--category`, `count` luôn là 15. Khi có `--category <C>`, `count` là lực lượng (số phần tử) của phân loại đó. Năm phân loại cộng lại bằng 15.

### `verum tactic explain <name>` {#verum-tactic-explain}

Tài liệu đầy đủ cho một bộ tổ hợp đơn lẻ: chữ ký, ngữ nghĩa, ví dụ, các định luật đại số mà bộ tổ hợp này tham gia (với biểu diễn `lhs ≡ rhs` và lý giải), cùng `doc_anchor` ổn định được trình tạo tài liệu sử dụng.

```bash
$ verum tactic explain seq
seq — composition category
─────────────────────────

Signature : seq(first: Tactic, then: Tactic)
Semantics : Sequential composition: run `first`, then run `then`
            on every resulting subgoal.

Example:
    intro ; split ; auto

Algebraic laws:
  • seq-left-identity
      skip ; t ≡ t
  • seq-right-identity
      t ; skip ≡ t
  • seq-associative
      (t ; u) ; v ≡ t ; (u ; v)

Doc anchor: #tactic-seq
```

Các tên không xác định tạo ra mã thoát khác 0:

```text
unknown tactic 'X' — run `verum tactic list` for the full catalogue
```

### `verum tactic laws` {#verum-tactic-laws}

12 định luật đại số chuẩn dưới dạng một danh sách có cấu trúc. Mọi định luật được tham chiếu từ một mục bộ tổ hợp BẮT BUỘC phải xuất hiện trong bảng kiểm kê này — danh mục là nguồn chân lý duy nhất cho cả trình tạo tài liệu lẫn trình đơn giản hóa chứng minh.

```json
{
  "schema_version": 1,
  "count": 12,
  "laws": [
    {
      "name": "seq-left-identity",
      "lhs": "skip ; t",
      "rhs": "t",
      "rationale": "skip is the left identity for sequential composition...",
      "participants": ["skip", "seq"]
    }
  ]
}
```

---

## Cây `mount` của thư viện chuẩn {#standard-library-mount-tree}

Thư viện chuẩn Verum cung cấp tám mô-đun theo chủ đề nằm dưới `core.proof.tactics`. Mỗi mô-đun xuất các khai báo `tactic` bọc các bộ tổ hợp chuẩn dưới những tên gọi chuyên biệt theo miền:

```verum
mount core.proof.tactics.basic;        // refl, assumption, trivial, exact, by_axiom
mount core.proof.tactics.arithmetic;   // omega, linarith, nlinarith, ring, field, norm_num
mount core.proof.tactics.logical;      // intro, intro_as, split, left, right, witness,
                                       // auto, smt, blast, by_contradiction
mount core.proof.tactics.structural;   // induction, destruct, destruct_as, case, cases,
                                       // induction_on
mount core.proof.tactics.rewrite;      // simp, simp_with, rewrite, rewrite_reverse,
                                       // unfold, fold, change, symm, trans, congr
mount core.proof.tactics.combinators;  // skip, fail, seq, orelse, repeat_n,
                                       // repeat_until_done, first_of, all_goals,
                                       // focus, try_tactic, solve, case_focus,
                                       // per_goal_split
mount core.proof.tactics.forward;      // have, apply_with
mount core.proof.tactics.meta;         // quote, unquote, goal_intro, hypotheses_intro
```

Một câu lệnh `mount` dạng glob sẽ đưa toàn bộ thư viện vào phạm vi:

```verum
mount core.proof.tactics.*;
```

Với mỗi chiến thuật được bọc, bộ tổ hợp nền tảng được tài liệu hóa ngay trên trang này; đối với chính các hàm bọc, xem tài liệu tham chiếu từng mô-đun tại **[Tham chiếu → Chiến thuật](/vi/docs/reference/tactics)**.

---

## Tự kết hợp các bộ tổ hợp của riêng bạn {#composing-your-own-combinators}

Các chiến thuật do người dùng định nghĩa bằng `tactic` là công dân hạng nhất — chúng có thể nhận các chiến thuật khác làm đối số và gọi bất kỳ bộ tổ hợp nào từ danh mục:

```verum
// Lối tắt chuyên biệt miền: thử ring, rồi linarith, rồi auto.
tactic algebra_try() {
    first { ring; linarith; auto }
}

// Biến thể giải-hoặc-thất-bại của auto.
tactic auto_solve() {
    solve { auto }
}

// Áp dụng bổ đề với tối đa hai đối số được suy diễn.
tactic apply_or_apply_with(lem: Tactic) {
    apply(lem) || try { apply_with(lem, []) }
}
```

Trình đơn giản hóa áp dụng 12 định luật đại số cho mọi biểu thức chiến thuật trước khi thực thi, vì vậy `algebra_try() ; skip` tự động thu gọn thành `algebra_try()`.

---

## Sử dụng trong CI {#ci-usage}

Ghim hình dạng của danh mục là cổng kiểm tra CI tiêu chuẩn:

```bash
# Chặn mọi commit trong tương lai thêm / xóa một bộ tổ hợp mà không
# cập nhật phần còn lại của bộ công cụ.
verum tactic list --format json | jq '.count' | grep -q '^15$'
verum tactic laws --format json | jq '.count' | grep -q '^12$'
```

Điều này bắt được lớp lỗi trong đó bề mặt chiến thuật tiến hóa mà các đường ống trình đơn giản hóa hoặc tài liệu không được cập nhật tương ứng.

---

## Tóm tắt mô hình tư duy {#mental-model-summary}

- Một **chiến thuật** là một chỉ dẫn nhỏ cho một bước chứng minh.
- Một **thân chứng minh** là chuỗi các chiến thuật đưa ngăn xếp mục tiêu đang mở về rỗng.
- **Nhân chứng minh** xác minh mọi bước; các chiến thuật bên ngoài nhân không thể kiến thiết ra các định lý sai.
- Một **bộ tổ hợp** kết hợp các chiến thuật: tuần tự, lựa chọn, lặp, tập trung, suy diễn tiến.
- Verum cung cấp 15 bộ tổ hợp chuẩn và 12 định luật đại số, tất cả đều được phơi bày qua `verum tactic`.
- Danh mục là nguồn chân lý duy nhất — IDE / tài liệu / trình đơn giản hóa / CI đều đọc từ đó.

---

## Tham chiếu chéo {#cross-references}

- **[Kiểm chứng → DSL chiến thuật](/vi/docs/verification/tactic-dsl)** — cú pháp bề mặt và ngữ nghĩa ở cấp độ macro để *viết* các chiến thuật tùy chỉnh.
- **[Kiểm chứng → Chứng minh](/vi/docs/verification/proofs)** — văn phạm thân chứng minh và cách các chiến thuật liên hệ với nhân chứng minh.
- **[Tham chiếu → Chiến thuật](/vi/docs/reference/tactics)** — tham chiếu đầy đủ từng chiến thuật cho mọi `tactic` trong `core.proof.tactics.*`.
- **[Trình tạo bài báo tự động](/vi/docs/tooling/auto-paper)** — sử dụng trường `doc_anchor` cho các siêu liên kết ổn định xuyên định dạng.
- **[Soạn thảo chứng minh](/vi/docs/tooling/proof-drafting)** — khi bế tắc ở một mục tiêu, hãy hỏi động cơ gợi ý xem nên áp dụng chiến thuật nào tiếp theo.
- **[Sửa chữa chứng minh](/vi/docs/tooling/proof-repair)** — khi nhân từ chối một chiến thuật, hãy hỏi động cơ sửa chữa để nhận các bản sửa có cấu trúc được xếp hạng.
- **[Giao thức chiến thuật LLM](/vi/docs/tooling/llm-tactic)** — vòng lặp đóng-khi-thất-bại theo phong cách LCF cho phép LLM đề xuất chiến thuật mà không làm tổn hại ranh giới tin cậy của nhân chứng minh.
- **[Bộ đệm gia tăng](/vi/docs/tooling/incremental-cache)** — một khi chứng minh được chấp nhận, hàm băm bao đóng của nó được lưu đệm để các lần chạy sau bỏ qua bước kiểm tra lại của nhân chứng minh.
