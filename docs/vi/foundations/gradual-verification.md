---
sidebar_position: 3
title: Kiểm chứng tiệm tiến
description: Thang mười ba chiến lược từ khẳng định lúc chạy đến chứng chỉ chứng minh được kiểm chứng chéo và kiểm tra tính nhất quán.
locale: "vi"
canonicalId: "foundations/gradual-verification"
canonicalSha256: "71d51791d7047b02"
slug: "/vi/docs/foundations/gradual-verification"
---

# Kiểm chứng tiệm tiến {#gradual-verification}

Kiểm chứng trong Verum là một **phổ liên tục**, không phải một chế độ bật/tắt.
Một chương trình đơn lẻ thường trải dài qua nhiều trong số mười ba chiến lược —
`runtime` cho các nguyên mẫu, `formal` cho logic nghiệp vụ, `certified` cho
một trang mã bắt buộc phải đúng tuyệt đối nếu không tên lửa sẽ rơi khỏi bầu trời.

Trang này giải thích các nấc thang, ngữ nghĩa, chi phí của từng bậc và khi nào
nên bước lên một nấc cao hơn.

## Bắt đầu nhanh {#quick-start}

Kết hợp một kiểu tinh chỉnh, một hậu điều kiện hàm được kiểm tra, và một định lý được giải trừ bằng SMT trong cùng một mô-đun thực thi được:

```verum
/// Gradual verification: combine ordinary runtime checks with an SMT-discharged contract in one file.
type BoundedIndex is Int{>= 0 && < 1024};

fn next_slot(idx: BoundedIndex) -> Int
    ensures result >= 1 && result <= 1024
{
    idx + 1
}

theorem slot_stays_positive(idx: Int)
    requires idx >= 0 && idx < 1024
    ensures idx + 1 >= 1 && idx + 1 <= 1024
{
    proof by auto
}

fn main() {
    let n = next_slot(9);
    assert_eq(n, 10);
    print(f"gradual verification ok: next_slot(9) = {n}");
}
```

## Nguyên lý: ý định, không phải backend {#principle-intent-not-backend}

`@verify(...)` nhận vào một **chiến lược**, không phải tên của một bộ giải.
Trình biên dịch điều phối tới một bộ điều hợp đơn lẻ, tổ hợp nhiều bộ giải,
tổng hợp chương trình, hoặc tìm kiếm chiến thuật thuần túy thông qua bộ định tuyến
quyền năng dựa trên hình dạng mục tiêu. Khi phiên bản tương lai bổ sung một backend
tốt hơn, các chú thích của bạn không cần thay đổi.

```verum
@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0 && from.balance >= amount
    where ensures  from.balance == old(from.balance) - amount
    where ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

Thuộc tính `@verify(formal)` mang nghĩa «hãy dùng bất kỳ phương pháp nào hiệu quả».
Bộ định tuyến khảo sát lý thuyết của nghĩa vụ chứng minh — số học số nguyên tuyến tính,
mảng không lượng từ, vector bit — và chọn bộ điều hợp tương ứng.

Xem [verification/smt-routing](/vi/docs/verification/smt-routing) để biết các
quy tắc điều phối.

## Mười ba chiến lược {#the-thirteen-strategies}

Phép liệt kê ngay trong ngữ pháp (`grammar/verum.ebnf`):

```ebnf
verify_attribute = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

### `runtime` {#runtime}

**Ý định**: «kiểm tra lúc chạy».

- `assert`, `requires`, `ensures` và các vị từ tinh chỉnh trở thành
  **panic lúc chạy**.
- Không dùng SMT. Không chứng minh tĩnh.
- Chi phí: từ nano-giây đến micro-giây cho mỗi lời gọi; phép kiểm tra được
  lược bỏ khi dùng `debug_assert` ở bản dựng phát hành (release).
- Sử dụng: nguyên mẫu, mã thăm dò, đường dẫn nóng nơi bất biến chưa được
  xác định đầy đủ.

```verum
@verify(runtime)
fn experimental(x: Int) -> Int
    requires x > 0
    where ensures  result > 0
{
    x * 2                // requires + ensures được kiểm tra lúc chạy
}
```

### `static` {#static}

**Ý định**: «kiểm tra những gì hệ thống kiểu có thể kiểm tra».

- Luồng dữ liệu: trạng thái khả biến không dùng tới, đọc giá trị chưa khởi tạo,
  khớp mẫu còn thiếu nhánh.
- CBGR: phân tầng tham chiếu (xem [language/cbgr](/vi/docs/language/cbgr)).
- Định kiểu tinh chỉnh khi vị từ thuộc phần SMT gốc và khả quyết (decidable).
- Không chạy bộ giải cho các nghĩa vụ không tầm thường — chúng trở thành các
  phép kiểm tra lúc chạy.
- Chi phí: chỉ ở thời điểm biên dịch; chọn bật qua `@verify(static)`,
  `[verify].default_strategy = "static"`, hoặc `verification = "static"`
  trong một hồ sơ dựng.
- Sử dụng: mọi nơi mà các phép kiểm tra tĩnh của trình biên dịch đã đủ.

```verum
@verify(static)
fn safe_div(a: Int, b: Int { self != 0 }) -> Int {
    a / b                // không cần phép kiểm tra chia cho không
}
```

### `formal` {#formal}

**Ý định**: «chứng minh mọi nghĩa vụ bằng bộ máy SMT».

- Tất cả các mục tiêu có thể giải trừ bằng SMT đều được gửi tới bộ giải.
- Bộ giải chạy với thời gian chờ đã cấu hình (`[verify].solver_timeout_ms`
  mặc định là 10 000 ms trong `verum.toml`; `verum verify --timeout` mặc
  định là 120 s trên CLI).
- Các mục tiêu không thỏa mãn được trở thành lỗi biên dịch kèm phản ví dụ.
- Chi phí: 10 ms – 10 s cho mỗi nghĩa vụ.
- Sử dụng: logic nghiệp vụ, bất biến miền nghiệp vụ, các hàm quan trọng trong
  dịch vụ thông thường.
- Đây là **nấc khởi đầu được khuyến nghị**. Nó thu được phần lớn lợi ích của
  kiểm chứng mà không kéo chậm thời gian biên dịch.

```verum
@verify(formal)
fn balance_after_debit(balance: Money, debit: Money) -> Money
    requires debit >= 0 && balance >= debit
    where ensures  result == balance - debit
    where ensures  result >= 0
{
    balance - debit
}
```

### `proof` {#proof}

**Ý định**: «đây là chứng minh theo chiến thuật của tôi — hãy kiểm tra lại nó».

Trước đây là bí danh của `formal`; ngày nay là một chiến lược **riêng biệt**:

- Người dùng cung cấp khối chiến thuật `proof { … }`; nhân tin cậy sẽ
  kiểm tra lại khối đó.
- Thời gian soạn của người dùng không giới hạn, kết quả được kiểm tra cơ giới;
  chấp nhận quy nạp và mọi thứ mà chỉ riêng SMT không với tới được
  (ν = ω + 1 — nấc đầu tiên vượt trội hơn SMT thuần túy).
- Sử dụng: các định lý (khác với khế ước của mã), bất kỳ mục tiêu nào cần quy nạp
  hoặc phân rã bổ đề.

### `fast` {#fast}

**Ý định**: «chứng minh nhanh nhất có thể; hạ phần còn lại xuống kiểm tra lúc chạy».

- SMT với ngưỡng thời gian chờ ngắn (`0,3×` giá trị cơ sở `[verify].solver_timeout_ms`).
- Các nghĩa vụ hết giờ sẽ âm thầm bị hạ cấp xuống kiểm tra lúc chạy.
- Trình biên dịch ghi lại thời gian kiểm chứng và phân tích chi phí (xem
  `verum verify --profile --show-cost`).
- Chi phí: biên dịch nhanh hơn 3× so với `formal`; không tốn thêm chi phí lúc chạy
  cho các nghĩa vụ đã chứng minh, tốn chi phí nhỏ cho các nghĩa vụ bị hạ cấp.
- Sử dụng: vòng lặp phát triển tương tác, CI trên các nhánh, mã ít trọng yếu
  nơi thời gian dựng là nút thắt lớn nhất.

Đánh đổi: bạn có thể gộp nhầm mã mà chiến lược chặt chẽ hơn sẽ từ chối. Hãy chạy
`@verify(formal)` trên nhánh chính trước khi phát hành.

### `complexity_typed` {#complexitytyped}

**Ý định**: «giải trừ các nghĩa vụ thời gian đa thức bên trong một lý thuyết số học bị chặn».

- Kiểm chứng số học bị chặn (bounded-arithmetic): nghĩa vụ được định tuyến qua
  tầng `V_0` / `V_1` / `S^1_2` / `V_NP` / `V_PH` / `IΔ_0` được chọn ở mức pragma.
- Nằm chặt chẽ giữa `fast` và `formal` trên thang kiểm chứng (ν = 3).
- Ngân sách CI ≤ 30 s; UNKNOWN hạ cấp thành chấp nhận bảo thủ, tương tự `fast`.
- Sử dụng: mã nhạy cảm với độ phức tạp nơi bản thân *cận tài nguyên* là một phần
  của khế ước (đảm bảo thời gian đa thức, chứng minh tính khả thi).

### `thorough` {#thorough}

**Ý định**: «tung toàn bộ khả năng vào mục tiêu theo kiểu song song».

- Cho các bộ điều hợp bộ giải khả dụng và một chiến lược tìm kiếm chiến thuật
  chạy đua song song với nhau.
- Nhánh nào đóng được mục tiêu đầu tiên sẽ thắng.
- Các chiến lược thất bại được thử lại với tập chiến thuật, tập bổ đề và
  heuristic khác nhau.
- Đòi hỏi kỷ luật đặc tả đầy đủ: bắt buộc có các mệnh đề `decreases`,
  `invariant`, `frame` (ν = ω · 2).
- Chi phí: biên dịch chậm hơn 2× so với `formal`; không tốn thêm chi phí lúc chạy.
- Sử dụng: các mục tiêu khó mà `formal` không đóng được; các mô-đun nặng về
  kiểm chứng; lượt siết chặt trước phát hành.

### `reliable` {#reliable}

**Ý định**: «hai bộ giải độc lập phải đồng thuận».

Trước đây là bí danh của `thorough`; ngày nay là một chiến lược **riêng biệt**:

- Chạy `thorough`, sau đó yêu cầu **các bộ máy kiểm chứng độc lập**
  cùng trả về UNSAT đồng thuận; mọi bất đồng sẽ bị hạ thành UNKNOWN
  (ν = ω · 2 + 1).
- Chi phí: ≈ 2× `thorough`.
- Sử dụng: các kết quả có độ tin cậy được trích dẫn — cổng rà soát mã,
  phòng ngừa lỗi trong bộ giải, kiểm tra chéo trước khi lên `certified`.

### `certified` {#certified}

**Ý định**: đòi hỏi bằng chứng có thể kiểm tra độc lập cho một phát biểu chính xác.

Chỉ riêng tên chiến lược không tự cung cấp bằng chứng đó. Hãy kiểm tra loại
bằng chứng thực tế và kết quả của trình kiểm tra trong báo cáo. Sự đồng thuận giữa
các bộ giải, một vỏ bọc chứng chỉ cấu trúc, hay bản ghi nguồn gốc mã nguồn đều
không phải là một biểu thức chứng minh gốc (native proof term). Lệnh
`verum check --export-proofs` hiện không xuất ra kho lưu trữ chứng chỉ ngoại lai
tổng quát.

Các [hồ sơ phát lại chứng minh gốc](/vi/docs/tooling/native-proof-replay)
cung cấp một lộ trình kiểm tra cụ thể cho các phán đoán được chấp nhận của chúng.
Các hồ sơ mã nguồn chính xác của chúng phân biệt giữa định lý logic phụ thuộc và
khế ước thân hàm hữu hạn. Để phát lại thành công, phát biểu thực tế và chứng chỉ
phải vượt qua cả hai thuật toán gốc theo nền tảng và giới hạn đã chọn. Các phát
biểu chưa được hỗ trợ và tình trạng cạn kiệt tài nguyên được báo cáo tường minh
là không thành công.

[Xuất chứng minh dự án ra hệ thống ngoài](/vi/docs/verification/proof-export)
vẫn chưa khả dụng cho tới khi toàn bộ phát biểu nguồn đã định kiểu và chứng minh
có thể được truyền tải trọn vẹn qua phép dịch. Một nhãn kiểm chứng không tự xác lập
chứng nhận quy chuẩn hay sự tương ứng giữa mã nguồn đã chứng minh và hành vi thực thi.

### `coherent_static`, `coherent_runtime`, `coherent` {#coherentstatic-coherentruntime-coherent}

**Ý định**: «không chỉ kiểm chứng phát biểu (α) mà còn kiểm chứng tính nhất quán
của nó với hành vi lúc chạy (ε)».

Họ chiến lược `coherent` kiểm tra hai tạo tác đối chiếu lẫn nhau —
chứng chỉ α tĩnh và vế ε (khẳng định hành vi lúc chạy được gắn tại
`@enact(epsilon = ...)`):

- **`coherent_static`** — vế α được kiểm chứng theo kiểu `certified`,
  vế ε được giải trừ thông qua khẳng định ε *ký hiệu*; không có bộ giám sát
  lúc chạy. Thời gian đa thức; ngân sách CI ≤ 60 s (ν = ω·2 + 3).
- **`coherent_runtime`** — vế α ở mức `certified`, vế ε được kiểm tra lúc chạy
  thông qua tầng giám sát ε lúc chạy (lưu ý rằng `verum audit --coherent` hiện
  báo cáo trạng thái đang chờ xử lý trong khi việc kiểm chứng quy tắc nhất quán
  đầy đủ tại nhân đang được hoàn thiện). Giới hạn theo vết thực thi; ngân sách
  CI ≤ 5 min (ν = ω·2 + 4).
- **`coherent`** — dạng nghiêm ngặt: **cả** phần diễn đạt α lẫn tọa độ ε
  đều được giải trừ ở thời điểm biên dịch và nhân tin cậy kiểm tra lại cả hai
  chứng chỉ. Thời gian mũ đơn; ngân sách CI ≤ 30 min (ν = ω·2 + 5).

Được hậu thuẫn bởi cơ chế nhất quán `verum_kernel::eps_mu` (xem
[Đối ngẫu Actic](../verification/actic-dual.md) và
[kiểm chứng tiệm tiến trong mục kiểm chứng](../verification/gradual-verification.md)).
Sử dụng: các kho chứng minh và nhân hệ thống nơi một phát biểu được chứng minh tĩnh
phải khớp một cách chứng minh được với ngữ nghĩa thực thi, chứ không chỉ cùng tồn tại
bên cạnh nó.

### `synthesize` {#synthesize}

**Ý định**: «đừng kiểm tra cài đặt của tôi; hãy sinh ra một cài đặt từ đặc tả».

- Xem đặc tả như một bài toán tổng hợp chương trình.
- Tạo ra một thân hàm thỏa mãn một cách chứng minh được các mệnh đề `requires` /
  `ensures` / chữ ký kiểu đã cho.
- Hữu ích cho mã đại số đơn giản, bảng tra cứu, máy trạng thái vốn quá tẻ nhạt
  để viết bằng tay.
- Chi phí: bị chặn theo độ sâu tìm kiếm — khoảng 5× `formal` cho các trường hợp thực tế.
- Sử dụng: sinh mã khuôn mẫu, các bài toán «tôi biết mình muốn gì, chưa cần biết
  cách làm ra nó».

```verum
@verify(synthesize)
fn maximum(xs: &List<Int>) -> Int
    requires xs.len() > 0
    where ensures  result == max_of(xs)
    where ensures  xs.contains(&result)
{
    // thân hàm được trình biên dịch tổng hợp
}
```

Bộ máy tổng hợp có giới hạn; các mục tiêu tổng hợp phức tạp (có lượng từ tồn tại
hoặc đệ quy) hiện sẽ thất bại. Nên ưu tiên tự viết mã và dùng `formal` trừ khi
hàm thực sự mang tính cơ giới.

## Mặc định khi không có chú thích `@verify` {#default-without-a-verify-annotation}

Các hàm không có chú thích tuân theo mặc định của hồ sơ dự án đang hoạt động và
tệp kê khai: các hồ sơ `application` và `systems` mặc định dùng **`runtime`**
trong cả `dev` và `release`, trong khi hồ sơ `research` mặc định dùng
**`formal`** (`dev` / `test`) và **`certified`** (`release`). Riêng biệt,
`[verify].default_strategy` trong `verum.toml` mặc định là **`"formal"`** (với
`solver_timeout_ms = 10000`).

Để cấu hình tường minh các mặc định kiểm chứng trên toàn dự án:

```toml
# verum.toml
[verify]
default_strategy = "formal"
solver_timeout_ms = 10000
```

## Một sự kết hợp thực tế {#a-realistic-mixture}

```verum
// Đường dẫn nóng, chứng minh chặt chẽ
@verify(certified)
public fn verify_signature(msg: &[Byte], sig: &Signature, pk: &PublicKey) -> Bool
    where ensures result => pk.verifies(msg, sig)
{ ... }

// Logic nghiệp vụ; SMT phát huy toàn lực
@verify(formal)
public fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0
    where ensures  from.balance + to.balance == old(from.balance + to.balance)
{ ... }

// Mã thông thường — tuân theo mặc định của hồ sơ đang hoạt động
public fn format_duration(d: Duration) -> Text { ... }

// Mã nguyên mẫu; sẽ tinh chỉnh sau
@verify(runtime)
fn experimental_retry_policy(attempt: Int) -> Duration { ... }
```

Mọi chú thích đều tường minh. Khi rà soát mã nguồn, bạn có thể quét các nhãn
chiến lược và đặt câu hỏi «tại sao hàm này vẫn còn ở `runtime`?» hoặc
«hàm này có xứng đáng lên `certified` không?».

## Tiến lên các nấc thang cao hơn {#moving-up-the-ladder}

Việc nâng cấp hoàn toàn **mang tính cơ học**:

1. Bắt đầu ở `runtime`. Viết các khẳng định. Kiểm thử.
2. Kiểm tra `verum verify --profile --show-cost` (hoặc `verum verify --ladder`) —
   công cụ sẽ báo cáo thời gian theo từng hàm, phân tích chi phí và kết luận chiến lược.
3. Chú thích các bất biến nóng bằng kiểu tinh chỉnh hoặc mệnh đề `ensures`.
4. Nâng cấp lên `@verify(formal)`; trình biên dịch phát ra các nghĩa vụ SMT.
5. Với phần mã tối quan trọng, nâng tiếp lên `@verify(thorough)` hoặc
   `@verify(certified)`.

Ở mỗi bước **mã nguồn không thay đổi** — chỉ có mức độ đảm bảo thay đổi.

## Tóm tắt chi phí {#costs-summary}

| Chiến lược        | Thời gian biên dịch so với nền | Chi phí lúc chạy          |
|-------------------|--------------------------------|---------------------------|
| `runtime`         | tương đương                    | kiểm tra panic mỗi lần gọi|
| `static`          | tương đương (mức nền)          | bằng không                |
| `fast`            | +5–15% mỗi hàm                 | một số kiểm tra panic     |
| `complexity_typed`| bị chặn (ngân sách CI ≤ 30 s)  | bằng không (UNKNOWN hạ cấp như `fast`) |
| `formal`          | +20–50% mỗi hàm                | bằng không                |
| `proof`           | thời gian viết chiến thuật của người dùng; nhân kiểm tra lại rất nhanh | bằng không |
| `thorough`        | +50–150% mỗi hàm               | bằng không                |
| `reliable`        | ≈2× `thorough` (hai bộ giải)   | bằng không                |
| `certified`       | +200–500% mỗi hàm              | bằng không                |
| `coherent_static` | đa thức (ngân sách CI ≤ 60 s)  | bằng không                |
| `coherent_runtime`| ngân sách CI ≤ 5 min           | bộ giám sát ε trên đường dẫn có vết |
| `coherent`        | trường hợp xấu nhất mũ đơn     | bằng không                |
| `synthesize`      | +500%+ mỗi hàm                 | bằng không                |

So với mức nền hoàn toàn không kiểm chứng. Con số thực tế phụ thuộc vào độ
phức tạp của mục tiêu; hãy dự trù gần 10× cho các dự án tinh chỉnh tốt và
100× cho các trường hợp bệnh lý hiếm gặp.

## Kiểm chứng tiệm tiến *không* có nghĩa là gì {#what-gradual-does-not-mean}

Kiểm chứng tiệm tiến không phải là «trả nhiều tiền hơn để nhận thêm một ít».
Việc giải trừ bằng SMT **hoàn toàn miễn phí lúc chạy** — các nghĩa vụ đã được
chứng minh bị xóa bỏ hoàn toàn.

Thứ bạn phải trả là thời gian biên dịch và chi phí tư duy để viết ra bất biến.
*Thành phẩm* — tệp nhị phân — thường **nhỏ hơn** khi chứng minh được nhiều hơn,
vì các phép kiểm tra dư thừa lúc chạy biến mất.

Tiệm tiến cũng không phải là một **sự liên tục về mức tin cậy**: một hàm `runtime`
không được một bên gọi `formal` tin cậy bán phần. Chính chú thích `formal` của
bên gọi có nghĩa là «hãy chứng minh các nghĩa vụ của bạn»; nếu một phần đến từ
hàm được gọi `runtime`, bộ giải sẽ coi chúng như các tiên đề — điều này được đánh
dấu rõ ràng trong đầu ra chứng minh và trong bất kỳ chứng chỉ `.vproof` đã
được chi tiết hóa nào (được kiểm tra lại qua `verum check-proof`).

## Tương tác giữa các chiến lược `@verify` qua ranh giới lời gọi {#interaction-with-verify-strategies-across-call-boundaries}

Khi một hàm `@verify(formal)` gọi một hàm `@verify(runtime)`:

- Mệnh đề `ensures` của hàm được gọi trở thành một **giả định lúc biên dịch**
  trong ngữ cảnh của hàm gọi.
- Mệnh đề `requires` của hàm được gọi vẫn phải được giải trừ tại điểm gọi
  (theo chiến lược của hàm gọi).

Đây là điểm duy nhất mà các chiến lược không hoàn toàn cộng tính theo nghĩa chặt —
nhưng đó là mặc định đúng đắn. Nó cho phép kiến trúc «lõi hình thức, vỏ lúc chạy»
vận hành trơn tru: các hàm lớp vỏ dùng `runtime`, không chứng minh gì, nhưng chữ ký
của chúng cung cấp dữ kiện cho các chứng minh ở lớp lõi.

## Công cụ hỗ trợ {#tooling}

- **`verum check`** — kiểm tra kiểu và chạy các kiểm tra tĩnh dưới cấu hình đang
  hoạt động.
- **`verum check -Z verify.default_strategy=formal`** (hoặc
  **`verum build --verify formal`**) — tạm thời ghi đè chiến lược kiểm chứng
  mặc định từ CLI.
- **`verum verify --profile` / `--show-cost` / `--ladder`** — báo cáo thời gian
  kiểm chứng theo từng hàm, phân tích chi phí và kết luận của thang 13 chiến
  lược (truyền `--export <PATH>` để lưu JSON).
- **[Phát lại chứng minh gốc](/vi/docs/tooling/native-proof-replay)** — kiểm tra
  một phán đoán gốc chính xác hoặc một khai báo mã nguồn được hỗ trợ dưới một
  hồ sơ tường minh.

Xem [tooling/cli](/vi/docs/tooling/cli) để biết đầy đủ bề mặt lệnh.

## Xem thêm {#see-also}

- **[Nguyên lý kỹ thuật](/vi/docs/foundations/principles)** — nguyên lý 4.
- **[verification/gradual-verification](/vi/docs/verification/gradual-verification)** —
  cơ chế tổ hợp các chiến lược.
- **[verification/smt-routing](/vi/docs/verification/smt-routing)** —
  cách bộ định tuyến chọn backend.
- **[verification/proofs](/vi/docs/verification/proofs)** — một ví dụ hoàn chỉnh
  nâng cấp một hàm dọc theo thang kiểm chứng.
- **[language/proof-dsl](/vi/docs/language/proof-dsl)** — các chứng minh ở mức
  định lý hậu thuẫn cho các chiến lược `formal` / `certified`.
