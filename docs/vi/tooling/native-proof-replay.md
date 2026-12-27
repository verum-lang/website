---
sidebar_position: 21
title: Phát lại chứng minh gốc
description: "Tài liệu Verum: Phát lại chứng minh gốc."
locale: "vi"
canonicalId: "tooling/native-proof-replay"
canonicalSha256: "ef1fabdbd9761853"
slug: "/vi/docs/tooling/native-proof-replay"
---

# Phát lại chứng minh gốc {#native-proof-replay}

`verum_proof` là bản triển khai di động của trình kiểm tra biểu thức gốc của
Verum. Nhân trình biên dịch xuất lại bản triển khai này, nhờ đó các tích hợp
nhúng và các thành phần dùng trình biên dịch đều sử dụng cùng một bộ quy tắc.
Gói này không yêu cầu trình biên dịch, LLVM hay một bộ giải SMT.

## Bắt đầu nhanh {#quick-start}

Chạy bản tương ứng Verum thực thi được cho phán đoán đồng nhất đa hình được `verum_proof` kiểm tra theo hồ sơ `verum-native/1`:

```verum
/// Polymorphic identity — the executable counterpart to the `verum-native/1`
/// judgment `Pi(Type_0, Pi(x: Var 0, Var 1))`.
fn identity<A>(x: A) -> A {
    x
}

theorem additive_identity_right(n: Int)
    ensures n + 0 == n
{
    proof by auto
}

fn main() {
    assert_eq(identity(42), 42);
    assert_eq(identity("verum-native/1"), "verum-native/1");
    print(f"native proof term identity(42) = {identity(42)}");
}
```

## Phán đoán chính xác {#exact-judgment}

Hồ sơ `verum-native/1` chấp nhận một phán đoán đóng `term : statement`. Các biểu
thức của nó hỗ trợ hàm phụ thuộc, cặp phụ thuộc, các vũ trụ (universe) và kiểu
đồng nhất (identity type) cùng phép khử. Biến sử dụng chỉ số de Bruijn. Các biến
vũ trụ có tên là tham số hình thức; không có tiên đề biểu thức tùy ý nào được
nhập từ siêu dữ liệu.

Một phán đoán chứa một `statement` được cung cấp độc lập và một `certificate`
gồm `term`, `claimed_type` và `metadata` trơ. Phát biểu phải khớp chính xác với
kiểu được khẳng định sau khi giải mã. Cả trình kiểm tra thế (substitution
checker) lẫn trình kiểm tra chuẩn hóa theo ước lượng
(normalization-by-evaluation checker) đều phải chấp nhận. Việc kiểm tra bao gồm
tính hợp thức (well-formedness) của kiểu được khẳng định, chứ không chỉ so sánh
với kiểu được suy luận.

Ví dụ hoàn chỉnh này chứng minh rằng mọi kiểu trong vũ trụ đầu tiên đều có một
hàm đồng nhất:

```json
{
  "profile": "verum-native/1",
  "statement": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
  "certificate": {
    "term": {"Lam": [{"Universe": 0}, {"Lam": [{"Var": 0}, {"Var": 0}]}]},
    "claimed_type": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
    "metadata": {}
  }
}
```

Lưu nội dung này thành `identity.json`, sau đó chạy từ cây mã nguồn Verum:

```sh
cargo run -p verum_proof --features process --bin verum-proof < identity.json
```

Tiến trình xuất ra một báo cáo JSON duy nhất. Một báo cáo thành công có
`outcome: "accepted"`, `accepted: true`, `diagnostic: null`, hồ sơ logic và một
danh tính được suy ra từ chính xác các mã nguồn kiểm tra. Báo cáo cũng ghi lại
các giới hạn tiếp nhận đã chọn và, đối với phát lại cô lập, chính sách tiến
trình được yêu cầu cùng các trần hệ điều hành đã cài đặt. Khi thất bại, tiến
trình thoát với mã khác không. Danh tính của trình kiểm tra hỗ trợ khả năng tái
lập; nó không phải là chữ ký số hay chứng minh cho tính đúng đắn (soundness) của
trình kiểm tra.

## Đẳng thức theo định nghĩa {#definitional-equality}

Đối với hàm phụ thuộc, phép chuyển đổi so sánh hai vế tại cùng một đối số ràng
buộc mới. Ví dụ, nếu `g c` là một hàm, thì `λx. g ((λy. c) x) x` và `g c` bằng
nhau theo định nghĩa. Phép áp dụng bên trong rút gọn về `c`. Việc thay nó bằng
`x` giữ nguyên một phụ thuộc thực sự, nên tính phản xạ đơn thuần không thể thiết
lập đẳng thức đó cho `g` tùy ý. Hồ sơ nội hàm (intensional profile) chấp nhận
đẳng thức đầu tiên bằng tính phản xạ.

Các tham số vũ trụ chạy độc lập trên tập số tự nhiên. Hai biểu thức cấp độ bằng
nhau chính xác khi mọi phép gán đều cho chúng cùng một giá trị. Ví dụ,
`max(u, u + 1)` bằng `u + 1`. Các biểu thức `max(u, v)` và `u` khác nhau khi
`v > u`. Các độ lệch rút gọn vẫn giữ nguyên giá trị toán học của chúng qua ranh
giới số nguyên trên đường truyền.

## Ngoại diên tính của hàm {#function-extensionality}

Hồ sơ riêng `verum-native-funext/1` bổ sung ngoại diên tính của hàm phụ thuộc.
Một biểu thức `FunExt` cung cấp `function_type`, `lhs`, `rhs` và `pointwise`.
Đối với kiểu hàm Π(x : A). B(x), trình kiểm tra yêu cầu cả hai hàm đều có kiểu
đó và một chứng minh của Id(B(x), lhs(x), rhs(x)) với mọi x. Sau đó nó tạo ra
Id(Π(x : A). B(x), lhs, rhs). Miền xác định tùy ý và họ đối miền phụ thuộc đều
được hỗ trợ; việc kiểm thử hữu hạn nhiều đầu vào không thể cung cấp tiền đề này.

Trình kiểm chứng phải chọn tường minh nền tảng logic, và phán đoán phải nêu đích
danh hồ sơ chính xác đó:

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --foundation function-extensionality < extensional-judgment.json
```

Các bên gọi nhúng chọn `Foundation::FunctionExtensionality` thông qua
`process::replay_with_foundation`. Các API phát lại và chứng chỉ mặc định vẫn
giữ tính nội hàm. Siêu dữ liệu và tên hồ sơ được gửi lên tự thân không thể bật
nguyên lý bổ sung này. Một báo cáo thành công ghi lại hồ sơ đã chọn.

Các chứng minh ngoại diên tính giữ nguyên tính mờ đục: chúng không rút gọn về
tính phản xạ, ngay cả khi hai đầu mút giống hệt nhau. Quy tắc này không thêm sự
phản ánh đẳng thức (equality reflection) lẫn tính bất phân chứng minh (proof
irrelevance). Cả hai thuật toán gốc và trình kiểm tra Lean độc lập đều xác thực
tiền đề phụ thuộc. Cách phát biểu Lean trực tiếp sử dụng `funext`, mà kiểm toán
nền tảng của nó báo cáo `Quot.sound`. Đây là một giả định nền tảng tường minh,
không phải tiên đề đặc thù của dự án hay chứng minh cho tính đúng đắn của toàn
bộ trình kiểm tra. Quá trình tinh chế mã nguồn dưới `verum-source-pi-id/1` vẫn
giữ tính nội hàm; năng lực gốc này không bổ sung chiến thuật `funext` ở mức mã
nguồn.

## Khế ước hàm nguồn hữu hạn {#finite-source-function-contracts}

Hồ sơ tường minh `verum-source-finite/1` kết nối phần thân hàm thông thường với
các mệnh đề `requires` và `ensures` của chúng. Nó chấp nhận các giá trị Boolean
và các kiểu biến thể đóng không trường, biến cục bộ bất biến, khớp mẫu toàn phần
không điều kiện rào (unguarded), biểu thức điều kiện và các lời gọi phi chu
trình tới các hàm trợ giúp cục bộ, bao gồm cả hàm trợ giúp có khế ước. Các hàm
tạo phải được định danh đầy đủ bởi kiểu khai báo của chúng. Các toán tử bằng
nhau trong hồ sơ này so sánh giá trị Boolean; quan hệ giữa các biến thể có thể
dùng khớp mẫu.

Ví dụ, nhánh trong `publish` thiết lập điều kiện cần của `finish`:

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn publish(ready: Bool, accepted: Bool) -> Bool
    ensures result == (ready && accepted)
{
    if ready { finish(ready, accepted) } else { false }
}
```

Trình tạo chứng minh dịch từng thân hàm thực tế và ràng buộc giá trị tính được
của nó vào `result` trong các hậu điều kiện. Đối với mỗi hàm có khế ước, nó xây
dựng một chứng minh rằng, với mọi tổ hợp hàm tạo đầu vào, hội của các tiền điều
kiện kéo theo hội của các hậu điều kiện. Mỗi lời gọi tới một hàm trợ giúp có
tiền điều kiện đóng góp một chứng minh riêng rằng điều kiện đòi hỏi luôn đúng
bất cứ khi nào lời gọi đó thực thi. Các nghĩa vụ này bao gồm các lời gọi trong
khế ước cũng như các lời gọi trong thân hàm.

Nghĩa vụ tuân theo trình tự ước lượng: `if`, `match`, `&&` và `||` bảo vệ các
nhánh mà chúng lựa chọn; đối số hàm và biểu thức khởi tạo cục bộ vẫn được ước
lượng háo hức ngay cả khi giá trị của chúng không được dùng. Các mệnh đề khế ước
tạo thành một phép hội đoản mạch có thứ tự. Một lời gọi dùng để ước lượng tiền
điều kiện không thể giả định chính tiền điều kiện đó hoặc một mệnh đề sau nó.
Một hàm trợ giúp không có `requires` phải tự chứng minh tính hợp lệ cho các lời
gọi của chính nó trên mọi đầu vào, ngay cả khi bên gọi truyền vào một đối số
hằng.

Quy nạp phụ thuộc toàn phần cung cấp mọi trường hợp đầu vào; cả hai trình kiểm
tra gốc đều xác thực các nhánh lá bằng phép rút gọn. Khế ước hàm trợ giúp, yêu
cầu lời gọi và khế ước của hàm được chọn tạo thành một bó chứng minh cặp phụ
thuộc cân đối duy nhất. Mọi thành phần đều phải được kiểm tra: `ensures true`
không thể che giấu một lời gọi không hợp lệ hay một lời hứa sai từ hàm trợ giúp.
Không một kết quả Boolean của máy chủ hay một trường trạng thái nghĩa vụ nào có
thể thay thế cho bằng chứng. Phát lại Lean độc lập kiểm tra cùng một chứng chỉ
đó, và bản dịch Lean trực tiếp kiểm tra các biểu thức chứng minh được phát ra.

Gửi ví dụ hoàn chỉnh dưới dạng `source` trong một yêu cầu với
`"profile": "verum-source-finite/1"` và `"declaration": "publish"`:

```sh
cargo build --locked -p verum_source_proof --bin verum-source-replay
target/debug/verum-source-replay --worker < request.json
```

Để kiểm tra xem các tiền điều kiện có chấp nhận bất kỳ đầu vào nào hay không,
hãy dùng `verum-source-replay --check-requires < request.json` với một worker hỗ
trợ tùy chọn này. Chọn `finish` trong ví dụ trên. Một nhân chứng (witness) phải
có `ready = true`. Đọc `implementation.requires_evidence.status` tách biệt với
phán quyết khế ước. Giá trị `inhabited` bao gồm một bộ đối số đã được kiểm tra,
`empty` chứng minh rằng không có bộ giá trị nào thỏa mãn, và `inconclusive` để
ngỏ câu hỏi. Chọn `publish` sẽ cho ra `unconditional` vì nó không có tiền điều
kiện đầu vào.

Một báo cáo thành công bao gồm phán đoán đóng, hàm đã dịch và kiểu của nó, mã
băm chính xác của mã nguồn/khai báo, và mã băm của các khai báo hàm trợ giúp và
kiểu mà chứng minh sử dụng. Các mục `implementation.obligations` của báo cáo
định vị từng thành phần trong bó theo chủ sở hữu, loại, và đối với nghĩa vụ lời
gọi, theo vùng mã nguồn lời gọi chính xác cùng hàm được gọi. Một thành phần thất
bại sẽ chỉ ra lời gọi hoặc khế ước hàm trong vùng mã nguồn chẩn đoán. Hàm được
chọn phải có hậu điều kiện tường minh. Các cấu trúc không được hỗ trợ sẽ bị từ
chối ngay cả trong đối số không dùng tới hoặc nhánh không thể chạm tới. Việc cạn
kiệt ngân sách đầu vào, chứng minh, tiến trình hoặc đầu ra đều là bất phân thắng
bại (inconclusive); nó không bao giờ thiết lập một chứng minh hay một phản ví
dụ.

Chạy `verum-source-replay --supervised < request.json` để theo dõi thời gian chạy và lượng bộ nhớ thường trú của tiến trình con. Dùng `--supervised --check-requires` để kiểm tra cả các tiền điều kiện. Trong biên nhận `verum-source-supervised/1`, trường `worker.requested` ghi các giới hạn được yêu cầu và `worker.installed` ghi các giới hạn mà hệ điều hành đã xác nhận. Nếu chưa có xác nhận, `worker.installed` có giá trị `null`.

Trước tiên, hãy đọc kết quả tổng thể trong `outcome`. Trình giám sát phân biệt giữa cạn tài nguyên (`resource_exhausted`), bị từ chối (`rejected`) và không được hỗ trợ (`unsupported`). Nếu chưa kiểm tra xong các tiền điều kiện thì kết quả không thể là `accepted`, ngay cả khi đã chứng minh được khế ước. Trường `report` chứa kết quả kiểm tra trực tiếp nếu có. Quá trình kiểm tra gốc diễn ra trong tiến trình kiểm tra mã nguồn nên `report.native.worker` có giá trị `null`. Để nhận biên nhận riêng cho lần kiểm tra gốc, hãy gửi `report.judgment` cho `verum-proof`.

[Mẫu thử chuyển tiếp](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/finite_transition.vr)
diễn đạt sự bảo toàn bất biến và tinh chế từng điểm dưới dạng các hàm Verum
thông thường.
[Mẫu thử lời gọi có khế ước](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr)
bổ sung các hàm trợ giúp lồng nhau và các lời gọi có rào chắn. Cả hai đều bao
gồm các kiểm tra thực thi trên mọi đầu vào thỏa mãn tiền điều kiện điểm vào của
chúng.

Chứng minh thiết lập các khế ước mã nguồn đã dịch dưới các tiền điều kiện tường
minh. Nó không chứng minh rằng các tiền điều kiện đó khả thỏa hay các khế ước
nắm bắt mọi yêu cầu dự định. Các định nghĩa hàm trợ giúp vẫn nằm trong phép tính
đã dịch; đây không phải là tái sử dụng chứng minh kiểu mô-đun mờ đục. Bộ tinh
chế mã nguồn thuộc về ranh giới tin cậy; quá trình hạ cấp trình biên dịch, hành
vi thực thi, quyền sở hữu heap, lập lịch và tính sống (liveness) đòi hỏi các lập
luận tương ứng riêng biệt. Hồ sơ này từ chối số học, biến đổi trạng thái, đệ
quy, lời gọi ngoài, và các khai báo có thuộc tính hoặc phụ thuộc ngữ cảnh. Các
đặc tả vòng tròn bị từ chối cùng với thân hàm đệ quy. Trong Studio, mở
**Execution options**, chọn **Finite function contract** dưới **Proof scope**,
và nhập tên hàm dưới **Proof declaration**. **Check a declaration** sử dụng
chính xác hồ sơ đó; **Logical theorem** chọn hồ sơ định lý nội hàm riêng biệt.
Các công cụ tác tử đã qua rà soát cũng chấp nhận cùng lựa chọn `proof_profile`
tường minh này.

## Quan sát khả nghịch và giá trị đọc {#reversible-observations-and-readouts}

Tổ hợp kiểm tra phát lại
`verification/certificates/check_adaptive_observation.py` kiểm tra các quy luật
phổ quát cho việc thêm một quan sát XOR trong khi vẫn giữ lại nguồn của nó, khôi
phục trạng thái ban đầu bằng cách áp dụng phép nâng hai lần, và vận chuyển một
giá trị đọc qua một phép tinh chế đã được chứng minh. Các phép đọc từng phần bảo
toàn trọn vẹn giá trị Option, kể cả sự vắng mặt. Một định lý tách thớ chứng minh
lý do vì sao một quan sát gộp các đích phân biệt lại không thể tái tạo cả hai
đích đó.

Các chứng minh này lượng từ hóa trên các kiểu và hàm tùy ý với các cấp độ vũ trụ
độc lập. Các quy luật nâng giá trị hàm sử dụng nền tảng ngoại diên tường minh;
các quy luật khác giữ tính nội hàm. Các mẫu đối chứng bác bỏ việc xóa bỏ nguồn,
tái tạo các bit tùy ý qua một phép đọc hằng, và bỏ sót bằng chứng bắt buộc. Mã
nguồn Lean tương ứng là `VerumExternalReplay/AdaptiveObservation.lean`. Không
một phép phát lại nào trong số này thiết lập bản dịch mã thời gian chạy, một
thanh ghi vật lý hữu hạn, chi phí thực thi hay các đảm bảo rủi ro thống kê.

## Nhân tử quan sát điều kiện theo hành động {#action-conditioned-observational-factors}

Mô-đun Lean phát lại
[ActionQuotient](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ActionQuotient.lean)
kiểm tra một phép chiếu từ các trạng thái cụ thể sang các trạng thái trừu tượng.
Khế ước `Factor` của nó bảo toàn kết quả của mọi hành động và mọi truy vấn, kể
cả trạng thái không xác định về mặt ngữ nghĩa. Các quy luật một bước này bảo
toàn hành vi dưới mọi chuỗi hành động hữu hạn. Tập trạng thái cụ thể có thể vô
hạn: một phép chiếu bộ đếm được chứng minh phổ quát vẫn có thể có không gian
trạng thái trừu tượng hữu hạn.

`check_sound` đòi hỏi độ bao phủ hoàn toàn các trạng thái cụ thể, hành động và
truy vấn. Một lần kiểm tra thành công trên các dòng lấy mẫu không cung cấp độ
bao phủ đó. Đối với miền vô hạn, khế ước cần một chứng minh phổ quát hoặc một sự
thu hẹp có cơ sở về một bất biến đóng. Việc cạn kiệt trình kiểm tra và tạm dừng
do tài nguyên vẫn là bất phân thắng bại; chúng không thể đại diện cho tính không
xác định về mặt ngữ nghĩa.

Một không gian trạng thái hữu hạn không hàm ý một đồng hồ hữu hạn tự trị. Một bộ
biến đổi một trạng thái có thể lặp lại một độ tuổi bên ngoài không bị chặn.
`Separating` bổ sung thêm yêu cầu rằng các trạng thái trừu tượng phân biệt phải
có hành vi tương lai phân biệt được; nó nhận diện các lớp hành vi trong ảnh của
phép chiếu, mà không chứng minh tính khả đạt của mọi trạng thái trừu tượng. Tính
chia hết của đồng hồ cần một hành động pha giao hoán và một đồng hồ thế giới
đóng đã được chứng minh. Việc liên hệ chu kỳ của nó với bậc của một nhóm đơn vị
đòi hỏi một lập luận riêng về nhóm và sự tương ứng triển khai.

[WorldDescent](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WorldDescent.lean)
đưa môi trường nguồn vào trong trạng thái cụ thể. Một nhân chứng yêu cầu bao phủ
toàn bộ thế giới đã khai báo, sự khớp nhau giữa các hành động đã hoàn tất với
các chuyển tiếp của nó, và bảo toàn mọi phép đọc. Do đó, nó vận chuyển mọi quan
hệ hành động của thế giới, kể cả các hành động đồng nhất, sang phía quan sát
viên. Sự phụ thuộc vào đầu vào bên ngoài có thể hợp lệ khi các đầu vào đó tôn
trọng khế ước này. Một phép đọc độ tuổi tuyệt đối không thể hạ xuống một pha lặp
lại nếu hai độ tuổi có cùng pha đó lại có giá trị đọc khác nhau. Tính chia hết
của đồng hồ bổ sung thêm yêu cầu về một phép tăng pha đã được chứng minh và tính
đóng thực sự của thế giới; một chu trình nội bộ trong chương trình tự thân không
cung cấp cả hai điều đó.

Đây là các chứng minh mô hình Lean. Chúng không chứng nhận một tệp thực thi tùy
ý, một biểu diễn học được, việc thu nhận trong một ngân sách hay sự tương ứng
với một thế giới bên ngoài. Chúng không phải là các chiến thuật chứng minh mã
nguồn bổ sung hay một lượt kiểm chứng tự động từ Rust sang Verum.

## Tái sử dụng bằng chứng thực thi {#reusing-execution-evidence}

Mô-đun Lean
[ReadEvidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadEvidence.lean)
chứng minh sự trùng khớp toàn bộ báo cáo cho mô hình thực thi hàm nguyên
thủy/lời gọi hữu hạn hiện có. Với cùng mã nguồn, ngữ nghĩa hàm nguyên thủy, giới
hạn và mức tiêu dùng ban đầu giống hệt nhau, các đầu vào chỉ cần khớp trên dấu
chân đầu vào bảo toàn của mô hình. Dấu chân đó bao gồm mọi toán hạng đầu vào của
từng lệnh, kể cả các lời gọi háo hức và các lệnh mà kết quả của chúng không được
sử dụng. Các đầu vào bị thiếu vẫn tách biệt với các giá trị hiện diện. Định lý
bảo toàn các điểm dừng, mọi thanh ghi được giữ lại, mức tiêu dùng và thông báo
chẩn đoán, chứ không chỉ riêng đầu ra được chọn.

Mô hình sử dụng bộ đo bị chặn đã chỉ định và không bao phủ các lệnh rẽ nhánh hay
gập (fold) gốc. Một vết chạy (trace) thời gian chạy ghi lại toàn bộ môi trường
đầu vào đòi hỏi sự trùng khớp chặt chẽ hơn so với những gì dấu chân này cung
cấp. Tái sử dụng ở tầng gốc cũng đòi hỏi quyền sở hữu ngữ nghĩa bất biến, các
kiểm tra giao diện và vòng đời đặc thù theo bên nhận, và việc chọn gốc thành
công. Tái sử dụng bằng chứng thực thi lịch sử không được tính là thực thi lại
chương trình: một bộ chuyển đổi phải hạch toán riêng công việc thực thi dùng
chung thực tế và công việc tiếp nhận của bên nhận. Các chứng minh này không cài
đặt một bộ nhớ đệm thời gian chạy hay chứng nhận một bộ chuyển đổi ngoại lai tùy
ý.

[ReadReuse](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadReuse.lean)
kết nối dấu chân này với ngữ nghĩa ràng buộc đầu vào hiện có. Chứng chỉ được
tính toán của nó chỉ có thể loại trừ trạng thái hoặc các cổng bên ngoài đã chọn
khi không có toán hạng đầu vào nào được thực thi háo hức tham chiếu đến chúng.
Một lệnh không sử dụng nhưng có thể thất bại vẫn đóng góp vào dấu chân. Một phép
đọc tại một lát cắt và truy vấn cố định có thể giữ nguyên giá trị trong khi một
cổng tiền tố đã lộ bị loại trừ thay đổi; các phép đọc phụ thuộc tiền tố không
thỏa mãn chứng chỉ đó. Các khe ràng buộc hợp lệ theo hàm tạo và độ rộng đầu vào
đã kiểm tra kéo theo việc ràng buộc thành công trong mô hình giá trị thuần túy;
thành công của phép ràng buộc không cần giả định riêng. Tất cả các cổng liên
quan phải khớp nhau, bao gồm cả việc một giá trị có hiện diện hay không. Với độ
rộng đầu vào bằng nhau, cùng giao diện và cùng ngân sách khởi đầu, mô hình cũng
bảo toàn toàn bộ kết quả tiếp nhận, báo cáo thực thi và ngân sách kết quả, kể cả
các lần từ chối. Hoàn tất thành công và đầu ra được chọn khi đó chứng minh cùng
một giá trị trong bản hạ cấp định kiểu thuần túy hiện có.

Mô hình ràng buộc này chiếu các giá trị; nó không thực thi mã nhân bản ngoại
lai. Một bản triển khai gốc có thể nhân bản mọi khe ràng buộc, kể cả các cổng
không dùng tới. Một bản triển khai `Clone` tùy ý của Rust có thể panic hoặc thay
đổi trạng thái quan sát được, và một ràng buộc `Copy` tự thân không ngăn cản một
bản triển khai `Clone` tùy biến. Do đó, tính độc lập về mặt lệnh không thiết lập
tính độc lập hoàn toàn cho lời gọi gốc. Việc nhân bản, so sánh giao diện, cấp
phát và các vết chạy được bắt giữ đòi hỏi sự tương ứng triển khai riêng của
chúng.

Điều này cho phép suy luận về việc chia sẻ một giá trị đọc thành công giữa các
ứng viên quan sát viên phân biệt. Mỗi ứng viên giữ nguyên miền cập nhật, lát
cắt, tên, giá và bằng chứng của riêng mình. Các giá trị đọc bằng nhau không
chuyển giao quyền năng `Reading` giữa các lát cắt, và một lỗi cập nhật về sau
thuộc về chính ứng viên của nó. Sự từ chối do tài nguyên không thể được lưu đệm
như tính không xác định về mặt ngữ nghĩa. Định lý không cung cấp bộ nhớ đệm thời
gian chạy hay quyền bỏ qua bước tiếp nhận của bên nhận; việc triển khai tái sử
dụng vẫn đòi hỏi sự tương ứng về quyền sở hữu gốc và hạch toán.

## Miền hỗ trợ và các phép quét được giữ lại {#domain-support-and-retained-scans}

[DomainSupport](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainSupport.lean)
tách biệt các quy luật hỗ trợ tổng quát khỏi một mô hình chuyển tiếp ghi nhớ
(memo) hữu hạn được xuất ra. Các quy luật tổng quát bảo toàn miền hỗ trợ dưới
các đầu ra bằng nhau từng điểm, kết hợp các vị từ trường hợp riêng lẻ bằng phép
hội, và ghép nối một phép quét tích lũy từng phần với phần hậu tố còn lại của
nó. Việc tái sử dụng đòi hỏi một khóa miền chính xác và một mục được giữ lại có
giá trị là miền hỗ trợ của cùng các đầu ra con bất biến.

Phép giao **các miền hỗ trợ trường hợp** khác với phép giao các tập bit miền.
Một tập bit đầu ra `3` giao với cả miền `1` và miền `2`, trong khi hai miền đó
có giao rỗng. Việc thay thế hai kiểm tra hỗ trợ bằng một kiểm tra giao miền duy
nhất sẽ loại bỏ nhầm một trường hợp hợp lệ.

Phép phát lại `synarc-domain-support-native-v1` đã đóng băng kiểm tra các bước
ghi nhớ một ngôi được bắt giữ, các thay đổi số lượng ô cục bộ, các lần từ chối
có tính phí và các trạng thái tiếp nối. Nó giữ phạm vi của định dạng xuất đó; nó
không chứng nhận các thiết kế trình tạo thay thế. Tổng số cho các làn trình tạo
không được ghi lại được kiểm tra về tính nhất quán số học, chứ không được tái
tạo từ thực thi. Mẫu đối chứng chủ sở hữu ngoại lai của nó liên quan đến ranh
giới làm phẳng (flatten) hiện có. Các quan sát hữu hạn và các quy luật đại số
tổng quát này không thiết lập hành vi lập lịch, hành vi cấp phát hay một phép
tinh chế phổ quát cho mã Rust.

Bộ chuyển đổi `synarc-domain-incidence-native-v2` kiểm tra một biểu diễn khác:
các nhóm bất biến gồm các vị trí hàm tạo gốc, được đánh khóa theo miền đối số
chính xác.
[DomainIncidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainIncidence.lean)
chứng minh rằng việc gom nhóm bảo toàn mọi vị trí được đánh khóa cùng số bội của
nó. Kế hoạch được bắt giữ phải bằng cách gom nhóm chính tắc của các vị trí gốc
đã tiêu thụ, bao gồm cả thứ tự của chúng. Phép phát lại mở rộng kiểm tra các mặt
nạ trường hợp từng phần và toàn phần, việc bỏ qua nhóm rỗng, các phần tiếp nối
con thuộc sở hữu, các lần từ chối có tính phí và các thay đổi ô được giữ lại cục
bộ.

Bản xuất này mô tả các hàm tạo một ngôi. Nó ghi lại các con trỏ mở rộng và số
lượng ô, nhưng không ghi lại nội dung của vùng cấp phát (slab) do Rust nối thêm.
Do đó, các quan sát đó không chứng minh thao tác ghi công bố, hành vi có số ngôi
cao hơn hay các bản triển khai trình tạo thay thế. Các quy luật gom nhóm tổng
quát và các quan sát gốc hữu hạn giữ nguyên các phạm vi phân biệt này.

## Cam kết nối thêm và quan sát bàn giao {#append-commitment-and-handoff-observations}

[Bộ chuyển đổi bàn giao nối thêm](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_append_handoff_export.py)
kiểm tra các định dạng quan sát tường minh `synarc-causal-constructor-native-v4`
và `synarc-causal-constructor-native-v5`. Nó xác minh rằng chỉ mục danh mục được
cam kết trước khi một biểu thức được trao ra ngoài, rằng một giao dịch đang chờ
vẫn giữ danh tính và các con trỏ lập lịch thông thường của nó, và rằng các bước
bị từ chối bảo toàn mọi trường ảnh chụp (snapshot) đã ghi lại. Chủ sở hữu và các
đầu ra được phát ra phải khớp với cùng lượt đến đã được bộ lập chỉ mục quan sát
trước đó. Tính bằng nhau của ảnh chụp sử dụng dữ liệu chính xác, chứ không dùng
tính bằng nhau của mã băm tóm tắt hay một cờ thành công do trình tạo cung cấp.

[Các quy luật bàn giao tổng quát](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/AppendHandoff.lean)
phát biểu các điều kiện của hàm bàn giao được chiếu. Định dạng cũ hơn ghi lại
một cờ `append_ready` mà không có con trỏ cần thiết để suy ra nó. Định dạng mới
hơn xuất ra cả con trỏ đánh thức thô và chủ sở hữu danh mục đang chờ.
[Mô hình đánh thức](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WakeHandoff.lean)
của nó suy ra trạng thái sẵn sàng từ chỉ mục đang chờ, độ dài danh mục đã cam
kết và quá trình duyệt hàm tạo đã hoàn tất. Phép phát lại kiểm tra việc đặt lại
con trỏ khi cam kết, mọi lượt thăm có trả phí và cập nhật hàm tạo, cùng toàn bộ
chuỗi lượt thăm có thứ tự trước khi bàn giao. Quy nạp chứng minh rằng một chuỗi
hoàn tất sẽ thăm chính xác các chỉ mục hàm tạo theo đúng thứ tự, không bỏ sót
hay lặp lại lượt thăm nào.

Chủ sở hữu đang chờ phải khớp với cùng lượt đến đã được lập chỉ mục và chủ sở
hữu được phát ra. Trong quá trình lập chỉ mục, mục đăng hiển thị của một hàm tạo
có thể thay đổi vì đó là một phép tra cứu vào ngân hàng mục đăng đang tăng
trưởng. Phép phát lại kiểm tra phép tra cứu đó đối với ngân hàng đã ghi lại tách
biệt với các trường hàm tạo được giữ lại.

Cả hai định dạng đều mô tả các quan sát hữu hạn đã đóng băng. Phép phát lại giữ
lại các danh tính mã nguồn, nhị phân, bản xuất và biên nhận, đồng thời kiểm tra
các mẫu đối chứng đột biến độc lập. Nó không tạo ra chứng chỉ Verum gốc và cũng
không chứng minh các lần thực thi tùy ý của Rust. Trạng thái thời gian chạy ẩn,
hành vi cấp phát, ngữ nghĩa biểu thức và sự tương ứng triển khai phổ quát đòi
hỏi bằng chứng bổ sung. Thành công cho bản xuất bị chặn này không hàm ý rằng các
kiểm thử khác của cùng trình tạo đều đạt. Các bản triển khai trình tạo đã thay
đổi vẫn là các mục tiêu kiểm chứng riêng biệt.

[Chứng minh gộp suy ra từ mã nguồn](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/check_constructor_merge.py)
đi xa hơn các quan sát này đối với phương thức `merge` thực tế của hàm tạo. Nó
biên dịch các khai báo phương thức và kiểu không thay đổi từ các mã nguồn gốc
được giữ lại. Siêu dữ liệu rustdoc được kiểm tra đối chiếu với các nhân chứng
trường và biến thể vét cạn được biên dịch với cấu hình MIR gốc: `cfg(doc)` ngầm
định của rustdoc không được làm thay đổi bố cục được chấp nhận. MIR của phương
thức được chọn phải giữ nguyên không đổi khi các nhân chứng này hiện diện. Lean
kiểm tra đẳng thức toàn bộ bản ghi cho các đầu vào tùy ý và các trường được giữ
lại. Cùng mô hình đánh thức đó chấp nhận một khung được giữ lại tùy ý, nên chứng
minh kết nối phép đặt lại của bản triển khai với mô hình khi điều kiện cho phép
của nó thỏa mãn. Không có tiền đề nào giả định rằng các trường không bị chạm tới
đã được bảo toàn.

Hồ sơ vé sinh (birth-ticket) cũng trích xuất phương thức getter `idle` dùng
chung thực tế. Kết quả của nó là cờ ngủ tường minh; một tên pha tự thân không
thiết lập tính đủ điều kiện. Chứng minh ghép nối getter đó với phép đặt lại và
bảo toàn trọn vẹn khung vé xây dựng, vé được chấp nhận, vé đang hoạt động, heap
và bộ (tuple). Đây là kết quả hàm nguyên thủy theo từng lượt thăm. Sự hoàn tất
của vòng lặp đánh thức Rust bao quanh vẫn là một nghĩa vụ tương ứng riêng biệt.

Các trường mang quyền sở hữu vẫn giữ nguyên là các giá trị tùy ý, thay vì các
vật thế container rỗng. Giao diện đầu (frontend) từ chối các thao tác trên các
trường không được diễn giải và giữ lại các lệnh ghi đứng trước một panic số học
có kiểm tra. Các đột biến ngữ nghĩa đã biên dịch phải tạo ra phản ví dụ. Chứng
minh hàm nguyên thủy này giả định một tham chiếu độc quyền hợp lệ và tin cậy
phần chọn lọc mã nguồn đã rà soát, trình biên dịch Rust và bộ dịch MIR, bao gồm
cả các kiểm tra siêu dữ liệu gốc của nó. Bộ chuyển đổi trích xuất thử nghiệm này
là công cụ kiểm chứng bên ngoài, không phải nhân chứng minh của Verum hay một
chứng chỉ Verum gốc. Nó chưa chứng minh phần lập chỉ mục heap, đếm tham chiếu,
vòng lặp đánh thức, bộ lập lịch hay mã máy bao quanh. Các kiểm tra cấp phát gốc
là các mẫu đối chứng hữu hạn riêng biệt; chúng không thiết lập các khẳng định
phổ quát đó.

## Giá trị dùng chung trong các bản xuất ngoại lai {#shared-values-in-foreign-exports}

[Bộ giải mã quan sát viên đã thu nhận](https://github.com/verum-lang/verum/blob/main/verification/external/lean/acquired_export_codec.py)
chấp nhận các cây giá trị lịch sử và định dạng đồ thị tường minh
`synarc.value-dag.v1`. Một `ValueDag` có gốc bằng không và một bảng nút khác
rỗng. Các nút con của cặp tham chiếu đến các chỉ mục nút số nguyên cục bộ; các
nút khác sử dụng các bộ giải mã lá nghiêm ngặt hiện có. Mọi nút đều phải khả
đạt. Chu trình, chỉ mục ngoại lai, chỉ mục Boolean, nút đồ thị lồng nhau và các
trường ngoài dự kiến đều bị từ chối. Tham chiếu xuôi và ngược đều hợp lệ khi đồ
thị phi chu trình.

Quá trình trích xuất sử dụng phép duyệt lặp và phát ra một ràng buộc Lean dùng
chung cho mỗi nút, tránh việc bung nở thành một cây lớn hơn theo cấp số nhân.
Chỉ mục nút và việc chia sẻ cấp phát không phải là danh tính ngữ nghĩa: chia sẻ
một lá và cấp phát hai lá bằng nhau có thể biểu diễn cùng một giá trị. Đẳng thức
giá trị được kiểm tra trong mô hình Lean, chứ không suy ra từ đẳng thức JSON.
Việc trích xuất gọn không chặn chi phí của các phép chuẩn hóa hay chứng minh
đẳng thức tiếp theo. Cụ thể, một đồ thị dùng chung sâu có thể vượt qua bước xác
thực cấu trúc trong khi định nghĩa Lean được phát ra của nó lại vượt quá ngân
sách đệ quy hoặc bộ nhớ. Một phép phát lại như vậy là bất phân thắng bại: việc
chấp nhận cấu trúc, xuất lại giống hệt từng byte và các chứng minh đẳng thức nhỏ
hơn thành công không thể thay thế cho kiểm tra ngữ nghĩa chưa hoàn tất.

Trình kiểm tra ranh giới đương nhiệm định kỳ xác thực mã hóa giá trị của từng
lát cắt trong khi kiểm tra ranh giới và phép chiếu quyền sở hữu của nó. Nó không
phát lại các chuyển tiếp giá trị của máy ảo (VM). Do đó, một kiểm tra cấu trúc
thành công không cung cấp chứng minh nào cho các chuyển tiếp đó hay cho bản
triển khai gốc hoàn chỉnh.

## Tiếp nối ngân hàng đếm chính xác {#exact-count-bank-continuation}

Mô-đun Lean
[CountBank](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBank.lean)
chứng minh rằng việc nối thêm các hàng được chấp nhận khớp với việc cộng các
ngân hàng đếm có nhãn của chúng. Nó kết nối các ngân hàng đó với bộ chấm điểm
phân loại hiện có, sao cho việc chấm điểm các bộ đếm đã gộp khớp với việc chấm
điểm các hàng đã nối ghép. Một thống kê toàn bộ các ô có thể đổi thứ tự; nhãn,
số bội và bảng chữ cái đã khai báo phải giữ nguyên chính xác. Miền hỗ trợ ô phân
biệt kết hợp bằng phép hợp tập hợp, chứ không bằng phép cộng lực lượng.

Các tỷ số cuối cùng là không đủ để tiếp nối: hai tiền tố có cùng điểm số có thể
cho điểm khác nhau sau cùng một quan sát kế tiếp. Mô hình bao gồm các phản ví dụ
cho trường hợp mất danh tính ô, bằng chứng trùng lặp và các bộ dự đoán được đặt
lại độc lập. Định lý tương ứng bước thành công của nó chấp nhận mọi biểu diễn
lưu trữ chứng minh được quy luật tra cứu-cập nhật.

[CountBankOwnership](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBankOwnership.lean)
bổ sung một phép kết nối có kiểm tra cho các bản tóm tắt của các khoảng quan sát
vật lý. Cả hai bản tóm tắt phải có cùng chủ sở hữu, xác định một sổ cái đầu vào
bất biến và phiên bản phân hoạch/bộ phân loại tương thích. Mọi khoảng đều phải
rời nhau, kể cả các khoảng đã có sẵn bên trong một trong hai đầu vào. Hai nhánh
chứa cùng một tiền tố khác rỗng bị từ chối; các giá trị bằng nhau tại các vị trí
vật lý khác nhau vẫn đóng góp riêng biệt. Phép tách có kiểm tra bác bỏ các lát
cắt nằm ngoài khoảng ban đầu, và việc kết nối các ngân hàng tiền tố/delta hợp lệ
khôi phục lại ngân hàng chưa tách.

Định lý kết nối được chấp nhận bảo toàn chính xác số đếm và số bội quan sát vật
lý khi các bản tóm tắt đầu vào tương ứng với sổ cái và bộ phân loại đó. Phép kết
nối giữ lại thứ tự khoảng được cung cấp; tính tương đương của bảng đếm không cho
phép đảo thứ tự các sự kiện vật lý hay coi việc phát lại là thực thi gốc. Một bộ
chuyển đổi ngoại lai phải thiết lập danh tính chủ sở hữu thực tế, sự tương ứng
đầu vào, xử lý tràn bộ đếm hữu hạn, thứ tự ưu tiên cấp phát và từ chối, cùng
vòng đời bằng chứng. Trạng thái thực thi đang chờ vẫn là một nghĩa vụ riêng
biệt. Đây là các quy luật phát lại Lean, không phải các chiến thuật chứng minh
mã nguồn Verum bổ sung hay một bộ nhớ đệm thời gian chạy.

Đối với giá trị cực đại chính xác trên các phân hoạch bảo toàn toàn bộ biểu đồ
tần suất kết quả, xem
[Cực đại KT số đếm cố định](../architecture/verification-pipeline.md#fixed-count-kt-maximum).
Các chứng chỉ gốc phổ quát và phép phát lại biểu thức Lean độc lập của nó tách
biệt với các kiểm tra bản xuất hữu hạn đóng băng và với các chứng minh cho bản
triển khai ngoại lai.

## Cập nhật điểm chính xác trực tuyến {#online-exact-score-updates}

[OnlineScore](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/OnlineScore.lean)
chứng minh các phép cập nhật tăng dần trực tiếp từ bộ chấm điểm phân loại hữu
hạn hiện có. Đối với một bảng chữ cái cố định có kích thước `K`, tổng ngữ cảnh
cũ `N` và số đếm ký hiệu được chọn cũ `n`, hệ số nhân KT là
`(2n + 1) / (2N + K)`. Hệ số nhân hợp lý cha thực nghiệm (empirical
parent-likelihood multiplier) là
`((n + 1)^(n + 1) / n^n) × (N^N / (N + 1)^(N + 1))`, với `0^0 = 1`. Hệ quả là
một quan sát đầu tiên có hệ số nhân hợp lý cha bằng một và hệ số nhân KT bằng
`1 / K`.

Cùng hệ số nhân đó có thể được phân tích thành `(n + 1) / (N + 1)` nhân với
`((n + 1) / n)^n` nhân với `(N / (N + 1))^N`. Đẳng thức chính xác và tính dương
của các chặng của nó đã được chứng minh. Số mũ bằng không sẽ bỏ qua chặng của nó
trước khi dựng cơ số: nếu không `n = 0` sẽ tạo ra mẫu số bằng không, và `N = 0`
tạo ra tử số bằng không mà một con trỏ tỷ số dương phải từ chối. Phép phân tích
nhân tử này đặc tả một giá trị, chứ không phải một chặn công việc số học hay lưu
trữ.

Cả hai điểm số đều giữ KT con ở tử số. Điểm nén nhân với hệ số KT của con được
chọn chia cho hệ số KT của cha nó; điểm dự đoán chia cho hệ số hợp lý cha để
thay thế. Các số đếm được chọn được đọc trước khi tăng. Định lý toàn bộ ngân
hàng bảo toàn mọi ô khác, và một con rỗng mới được cấp phát đóng góp giá trị một
trước quan sát đầu tiên của nó. Một quy luật nhiều hàng vận chuyển sự tương ứng
qua một phép cập nhật được chấp nhận hiện có, bảo toàn các mẫu số dương. Các lần
từ chối vẫn giữ tính dính thông qua ngữ nghĩa tiếp nối dùng chung; việc loại bỏ
một hàng bị từ chối không thể tạo ra một điểm số thành công.

Các quy luật hữu tỷ chính xác này cho phép một bản triển khai gốc tránh phải sao
chép toàn bộ ngân hàng chỉ để tính lại một điểm số. Chúng không loại bỏ các số
đếm được giữ lại, thiết lập một chặn bộ nhớ hay chứng nhận một cuộc di trú gốc.
Một bộ chuyển đổi phải bảo toàn bảng chữ cái đóng băng, liên kết con-tới-cha,
các số đếm cũ, số bội mẫu và hành vi tiếp nhận. Tràn số nguyên máy, chi phí số
học kích thước tùy ý, tạm dừng và cấp phát vẫn là các nghĩa vụ riêng biệt. Bộ so
sánh hữu hạn vẫn là một oracle xác thực độc lập.

[ExactPackets](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ExactPackets.lean)
chứng minh rằng toàn bộ số bội nhân tử có thể được gom nhóm thành các lũy thừa
hữu tỷ chính xác. Việc gom nhóm lại phải bảo toàn mọi nhân tử gốc và số bội của
nó. Các số mũ chung có thể được giản ước trong một thương khi nhân tử dùng chung
dương chặt; xác suất tuyệt đối vẫn tách biệt. Các quy luật này giả định một mô
hình cố định xuyên suốt phép tính. Các nhân tử xác suất bằng nhau không làm cho
các vị trí quan sát có thể hoán đổi cho nhau: các phép cập nhật ngân hàng đếm
phải giữ nguyên các khóa đầy đủ của chúng. Việc liệt kê gốc, giới hạn số nguyên,
chi phí thực thi và công bố sau khi hoàn tất thành công đòi hỏi các kiểm tra
tương ứng riêng biệt.

## Biên dịch chương trình và ngân sách tài nguyên {#program-translation-and-resource-budgets}

`verification/certificates/check_resource_transfer.py` kiểm tra các phép dịch
chính xác giữa các ngữ nghĩa chương trình từng phần. Các phép nhúng chương
trình, đầu vào và đầu ra có các kiểu độc lập. Phép hợp bảo toàn sự vắng mặt về
mặt ngữ nghĩa và các kết quả thành công; việc phản ánh một giá trị thành công cụ
thể đòi hỏi một phép nhúng đầu ra đơn ánh. Sự vắng mặt về mặt ngữ nghĩa tách
biệt với sự tạm dừng vận hành.

Một ánh xạ ngân sách đơn điệu vận chuyển một chặn chi phí tường minh. Các ánh xạ
ngân sách vô hướng chỉ hợp được với nhau khi cả hai khế ước đều dùng cùng ngữ
nghĩa chi phí tích lũy, bao gồm các khoản phí dịch, tìm kiếm, thu nhận thư viện
và thực thi được khẳng định. Một ánh xạ thu hẹp không thể biện minh cho việc
loại bỏ công việc đã trả phí.

Mô hình công việc đã trả phí riêng biệt mang một cặp `(A, B)`: công việc thu
nhận đã trả phí và ngân sách thực thi còn lại. Các bước kế tiếp với phụ phí `a`,
`b` và các ánh xạ thực thi `f`, `g` tạo ra `(A + a + b, g(f(B)))`. Công việc đã
trả phí không bao giờ giảm, và việc thực thi trong phạm vi ngân sách cuối cùng
cho một chặn vòng đời là `A + a + b + g(f(B))`. Cách hạch toán cộng tính này
không mô tả bộ nhớ đỉnh; mỗi chiều tài nguyên cần quy luật hợp của riêng nó.

Cả hai trình kiểm tra gốc và phép phát lại Lean độc lập đều kiểm tra các biểu
thức này. Mã nguồn tương ứng là `VerumExternalReplay/ResourceTransfer.lean`.
Việc vận chuyển tổn thất từng điểm đòi hỏi các tổn thất tương thích trên các kết
quả kết thúc chính xác. Một phép tổng hợp cố định của các tổn thất đó được bảo
toàn dưới nền tảng ngoại diên tính của hàm tường minh. Các khế ước này không
thiết lập các phép đo chi phí thời gian chạy, tìm kiếm tối ưu, xấp xỉ xác suất
hay tính hợp lệ thống kê. Các mẫu đối chứng sai hỏng bác bỏ phụ phí bị xóa, công
việc đã trả phí bị loại bỏ và việc thay thế sự vắng mặt bằng thành công.

## Quyền sở hữu cấp phát dùng chung {#shared-allocation-ownership}

`VerumExternalReplay/ResourceLedger.lean` là một mô hình Lean bên ngoài về hạch
toán cấp phát dùng chung. Một khe biểu thị một lần cấp phát; các bí danh làm
thay đổi số đếm tham chiếu của nó mà không nhân đôi khoản phí byte của nó. Lần
giải phóng cuối cùng gỡ bỏ khoản phí đó. Vùng lưu trữ thay thế cùng tồn tại với
vùng cấp phát cũ cho tới khi giải phóng, nên việc khôi phục (rollback) vẫn bảo
toàn mức đỉnh đã ghi lại. Trạng thái nhiễm độc (poison) chặn các lượt tiếp nhận
mới trong khi giữ nguyên quyền bí danh và giải phóng hiện có. Việc tiếp tục bảo
toàn danh tính tính toán được cung cấp khi các điều kiện tài khoản và dung lượng
của nó thỏa mãn.

`VerumExternalReplay/ResourceWake.lean` mô hình hóa việc tiêu thụ một lượt chờ
đủ điều kiện trước công việc được tiếp tục. Các thay đổi dung lượng về sau không
thể kích hoạt lại cổng đã tiêu thụ đó. Các lượt chờ cấp phát vẫn đang bị chặn và
các ranh giới chỉ có bằng chứng không đổi vẫn bị chặn. Trạng thái sẵn sàng không
đặt trước dung lượng hay đảm bảo tiến triển: một chủ sở hữu khác hoặc phần tiếp
nối được tiếp tục có thể tiêu thụ nó, đòi hỏi một lần từ chối mới.

`VerumExternalReplay/AdmissionRound.lean` tách biệt các lượt thăm đang xếp hàng
khỏi khe đang hoạt động. Khoản nợ toán học chính xác của nó có thể vượt quá một
từ máy một đơn vị mà không làm tràn quay vòng các bộ đếm được lưu. Các chứng
minh thiết lập việc hạch toán lượt thăm và các tổng chẩn đoán đã kiểm tra; độ
bao phủ chủ sở hữu FIFO vẫn là một nghĩa vụ riêng của bên gọi.

`VerumExternalReplay/PaidPrefix.lean` theo dõi danh tính chính xác kế tiếp trong
một tiền tố đóng băng gồm các thành viên chỉ nối thêm. Việc hoàn tất hàm ý một
lượt thăm có trả phí dương tới mọi danh tính đã bắt giữ. Các lượt thăm không trả
phí, trùng lặp và sai thứ tự không thể hoàn thành nghĩa vụ cho các danh tính
chưa thăm. Bên gọi gốc phải bảo toàn các danh tính đó và cung cấp các lượt điều
phối có trả phí thực tế; chứng minh không hàm ý tiến triển về mặt ngữ nghĩa hay
rằng bộ lập lịch cuối cùng sẽ điều phối từng thành viên.

Mô hình giữ tường minh giá trị tối đa của byte có thể biểu diễn. Bộ chuyển đổi
xuất gốc `verification/external/lean/check_resource_ledger_export.py` so sánh
các ảnh chụp tài khoản đóng băng với các thao tác đặt trước, cấp phát, tạo bí
danh và giải phóng đã được chứng minh. Nó kiểm tra hạn mức, số byte đang giữ,
mức đỉnh, phí theo lớp và số lượng đặt trước, giữ nguyên giá trị tối đa không
dấu 64-bit chính xác. Cổng kiểm tra hồi quy biên dịch lại mô hình một cách cô
lập, kiểm toán các tiên đề định lý và đòi hỏi sự từ chối về mặt ngữ nghĩa đối
với các quan sát bị chỉnh sửa. Việc cạn kiệt trình kiểm tra không được tính là
một khẳng định sai đã bị bác bỏ.

Đây là các quy luật mô hình và kiểm tra tương ứng hữu hạn, không phải các chứng
chỉ Verum gốc di động hay một chứng minh cho toàn bộ bản triển khai ngoại lai.
Các bộ đếm từ chối chẩn đoán, siêu dữ liệu trình cấp phát, lưu trữ tải trọng
lồng nhau, tổng bộ nhớ tiến trình và tính sống của bộ lập lịch nằm ngoài phép
chiếu hạch toán này. Thao tác mở hộp (unboxing) mô tả tải trọng sau khi vị từ
sẵn sàng của nó trả về; nó không giả định tính thuần khiết của hàm gọi lại. Các
thay đổi thời gian chạy mới đòi hỏi các bản xuất gắn với mã nguồn mới trước khi
khẳng định sự tương ứng.

## Chặn thông tin từ phân hoạch nhị phân hữu hạn {#bounding-information-from-a-finite-binary-partition}

`VerumExternalReplay/BinaryPartitionKT.lean` mô hình hóa dự đoán
Krichevsky–Trofimov nhị phân cố định với các xác suất hữu tỷ chính xác. Đối với
mọi phân hoạch hữu hạn các quan sát, nó chứng minh rằng hợp lý có điều kiện chia
cho hợp lý cha không vượt quá hệ số nhị thức `C(n, k)`, trong đó `n` đếm tất cả
các quan sát và `k` đếm các kết quả dương. Việc tách các kết quả vào các ô thuần
nhất đạt được cận này. Mô hình cũng chứng minh hệ thức truy hồi dự đoán và tính
dương của xác suất cha.

Chỉ riêng các kết quả dương không chặn được lượng thông tin thu được. Bốn quan
sát dương và bốn quan sát âm chia vào các ô thuần nhất cho tỷ số hợp lý là 70;
trộn cùng các số đếm đó vào hai ô cân bằng cho kết quả 18/35. Chi phí đặt tên
vẫn là một phần của phép so sánh: nhân một thừa số giá 20 với tám cái tên nâng
nó lên trên 70. Các phản ví dụ chính xác và các mẫu đối chứng từ chối ngữ nghĩa
kiểm tra các phân biệt này mà không dùng logarit dấu phẩy động.

Đây là các chứng minh mô hình toán học hữu hạn được kiểm tra bởi Lean. Chúng
không chứng minh một đảm bảo thống kê mọi lúc (anytime), sự tương ứng với một bộ
chấm điểm gốc, hay việc thu nhận thành công từ một vết chạy thời gian chạy mà
các số đếm thực tế của nó chưa được xuất ra. Thực thi gốc và các biểu thức chứng
minh Verum di động có các yêu cầu bằng chứng riêng biệt.

## Xây dựng số không dùng hằng số nguyên văn {#constructing-numbers-without-literals}

`verification/certificates/check_numeral_programs.py` kiểm tra phép lặp từng
phần: không lần lặp bảo toàn kết quả ban đầu, thêm một lần lặp áp dụng hàm kế
tiếp từng phần, và một kết quả không xác định vẫn giữ nguyên không xác định. Quy
nạp chứng minh rằng số không theo sau bởi các hàm kế tiếp biểu diễn mọi số tự
nhiên toán học. Cả hai trình kiểm tra gốc và phép phát lại Lean độc lập đều kiểm
tra phần lõi cấu trúc này.

`VerumExternalReplay/NumeralPrograms.lean` kết nối kết quả với các chương trình
thanh ghi được định kiểu nội tại hiện có và định lý hợp của chúng. Chương trình
đóng không có đầu vào và kiểu hằng số nguyên văn của nó là rỗng. Một diễn giải
bị chặn riêng biệt trả về một số chính xác khi nó khớp vào phạm vi đã khai báo;
hàm kế tiếp tại giá trị tối đa là không xác định. Đối với phạm vi không dấu
64-bit, điều này có nghĩa là tràn số bị từ chối, chứ không quay vòng về không
hay tạo ra một giá trị không bị chặn. Kết nối chương trình được định kiểu và số
học bị chặn là các định lý Lean, không phải các hàm nguyên thủy gốc bổ sung hay
chứng minh rằng một bộ liệt kê thời gian chạy phát ra mọi chương trình như vậy
trong thời gian hoặc bộ nhớ hữu hạn. `VerumExternalReplay/CheckedNumerals.lean`
kết nối hàm kế tiếp có kiểm tra của mô hình máy ảo quan sát viên với diễn giải
bị chặn đó, bao gồm phân loại tràn số, lỗi số ngôi và lỗi kiểu. Bộ giải mã xuất
thời gian chạy mở rộng chấp nhận tường minh lệnh này; bộ giải mã cũ vẫn giữ
nguyên từ vựng ban đầu của nó.

`verification/external/lean/check_numeral_export.py` kiểm tra các chương trình
số gốc đóng băng, các lời gọi lồng nhau và các báo cáo thực thi ranh giới đối
chiếu với mô hình VM. Phép so sánh bao gồm mọi thanh ghi được giữ lại, các bộ
đếm điều phối và lời gọi, hoàn tất hoặc từ chối, cùng vị trí và lý do dừng chính
xác. Nó cũng kiểm tra rằng cây chương trình gốc đã xuất và cây chương trình đã
giải mã khớp nhau. Các ví dụ đóng băng bao gồm các số đóng, số kế tiếp lớn nhất
có thể biểu diễn, tràn số, sai số ngôi và sai kiểu đối số; các báo cáo bị chỉnh
sửa phải thất bại khi kiểm tra bằng nhân. Đây là các kiểm tra tương ứng hữu hạn.
Giải mã byte di động, hạch toán ràng buộc và ô cú pháp, hành vi cấp phát và tính
đầy đủ của việc liệt kê thời gian chạy đòi hỏi bằng chứng riêng biệt.

## Lịch sử vật lý và lập lịch {#physical-histories-and-scheduling}

`verification/certificates/check_physical_transducers.py` kiểm tra các quy luật
phổ quát cho một máy trạng thái mà các quan sát vật lý cập nhật trạng thái và
các sự kiện dịch vụ giữ nguyên trạng thái không đổi. Việc xóa bỏ các sự kiện
dịch vụ bảo toàn toàn bộ trạng thái cuối cùng. Do đó, hai lịch sử có cùng các
quan sát vật lý theo thứ tự, bắt đầu từ cùng một trạng thái, tạo ra cùng một kết
quả. Tải trọng quan sát có thể giữ lại danh tính nguồn và các định danh sự kiện
vật lý; cả thứ tự lẫn danh tính tải trọng đều không bị loại bỏ.

Các biểu thức lượng từ hóa trên các kiểu trạng thái, quan sát và dịch vụ tùy ý ở
các cấp độ vũ trụ độc lập. Cả hai trình kiểm tra gốc và phép phát lại Lean độc
lập đều xác thực các chứng minh quy nạp. Các mẫu đối chứng bác bỏ việc thay đổi
trạng thái trong lúc phục vụ, xóa bỏ một quan sát và hoán đổi các quan sát. Mã
nguồn tương ứng là `VerumExternalReplay/PhysicalTransducers.lean`. Hiện tượng
lặp dịch vụ (service stuttering) là một phần của mô hình toán học này: việc áp
dụng định lý cho một thời gian chạy đòi hỏi bằng chứng riêng cho các chuyển tiếp
thực tế của nó, bao gồm hành vi dung lượng, tràn và từ chối. Nó không chứng nhận
một thuật toán hiệu chuẩn hay một đảm bảo thống kê.

## Thời gian vật lý thuộc sở hữu và khởi động lại {#owned-physical-time-and-restart}

`VerumExternalReplay/PhysicalClock.lean` mô hình hóa một đồng hồ điều phối với
các pha sẵn sàng, đang bay và chờ kết thúc. Một biên nhận phải khớp với gốc, hồi
(episode) và độ tuổi trước hành động của đồng hồ. Một bước được quan sát hoặc
một lần từ chối làm tăng độ tuổi thêm một; một điểm kết thúc đặt lại độ tuổi
trong khi giữ nguyên hồi cũ cho tới khi đóng kết thúc. Việc bàn giao không rõ
giữ quyền sở hữu ở trạng thái đang chờ. Việc công bố một mục nhật ký không làm
cho biên nhận thời gian chưa cam kết của nó trở thành thứ có thể vứt bỏ, và một
lượt điều phối không được theo dõi vẫn chặn việc khởi động lại khi đang chờ.
Khởi động lại bị từ chối bảo toàn đồng hồ và trạng thái cục bộ theo hồi của bên
gọi. Cạn kiệt hồi có kiểm tra không bao giờ quay vòng về không.

`verification/external/lean/check_physical_clock_export.py` so sánh các bàn giao
gốc đóng băng với các thao tác này. Nó kiểm tra tính liên tục của trạng thái,
các biên nhận được giữ lại, sự tiêu thụ, các gốc khởi động lại mới và trạng thái
khởi động lại được chiếu. Kho dữ liệu được giữ lại bao gồm thực thi thông thường
và các ranh giới số học được chèn có gắn nhãn tường minh tại chính xác giới hạn
không dấu 64-bit. Các kiểm thử hồi quy chứng minh kiểm toán các tiên đề và đòi
hỏi sự từ chối về mặt ngữ nghĩa đối với các quan sát bị chỉnh sửa.

Trình xuất Lean cung cấp bằng chứng tương ứng gốc hữu hạn. Các kiểm tra Rust gắn
với mã nguồn bổ sung thực thi các phương thức đồng hồ sản xuất thông qua
[Kani](https://model-checking.github.io/kani/usage.html), sử dụng các số nguyên
đủ độ rộng ký hiệu và các danh tính `Arc` thư viện chuẩn thực tế. Chúng kiểm tra
quyền sở hữu hàm nguyên thủy, bảo toàn khởi động lại bị từ chối, các gốc mới,
các biên nhận bị từ chối được giữ lại và tràn điểm kết thúc trên các đầu vào
được chấp nhận bởi các harness của chúng. Các trường hợp khả đạt bắt buộc rèn
luyện các ranh giới số học và nhánh từ chối; các điều kiện rào bị phá hỏng cố ý,
kiểm tra gốc và hành vi tràn phải tạo ra phản ví dụ.

[Kiểm thử hồi quy đồng hồ gốc](https://github.com/verum-lang/verum/blob/main/verification/external/kani/check_native_clock.py)
có thể thực thi cũng kiểm tra rằng việc tiêu thụ thành công giữ lại cạnh chính
xác trong `Applied`, rằng bằng chứng kết thúc không thể tạo ra một nút kế tiếp
tick, và rằng một khởi động lại được chấp nhận làm mất hiệu lực các điểm được
giữ lại từ gốc cũ. Các byte mã nguồn sản xuất của nó được đối khớp với cùng biên
nhận bản dựng gốc được sử dụng bởi kho vết chạy.

`verification/external/kani/rust_replay.py` giữ lại chính xác các byte mã nguồn,
các lựa chọn mã nguồn tường minh, các harness, danh tính chuỗi công cụ và kết
quả kiểm chứng thô. Nó từ chối các nghĩa vụ bị thiếu, các khẳng định khế ước
không thể chạm tới và các điều kiện phủ bắt buộc chưa thỏa mãn. Kết quả ký hiệu
bên ngoài này tách biệt với chứng chỉ nhân Verum hoặc Lean. Việc chọn lọc mã
nguồn và các giả định harness vẫn là các phần có thể rà soát của khế ước; một mã
băm mã nguồn không chứng minh rằng đặc tả là đầy đủ.

Các kiểm tra hàm nguyên thủy này sử dụng ngữ nghĩa Rust tuần tự và tin cậy trình
biên dịch, mô hình thư viện chuẩn/trình cấp phát và bộ giải. Chúng không kiểm
chứng các đan xen đồng thời, sự hợp thành hoàn chỉnh của bên gọi cấp cơ thể hay
tính xác thực khi bắt giữ. Kỷ luật affine của API biên nhận riêng tư được thực
thi bởi trình kiểm tra kiểu của Rust. Một lượt chạy mới được khai báo không
chứng nhận rằng thế giới bên ngoài đã đặt lại, và các quy luật này không thiết
lập một chu kỳ hữu hạn lẫn một biểu diễn nhân tử hữu hạn của thế giới đó.

## Chu kỳ quan sát viên qua các chuyển tiếp vật lý {#observer-cycles-across-physical-transitions}

[SourceCycle](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/SourceCycle.lean)
kết nối các mô hình quyền sở hữu quan sát viên và đồng hồ vật lý. Một nhân tử
pha hữu hạn phải tiến lên ở mỗi lượt cập nhật được chấp nhận trong bất biến của
nó và quyết định các phép đọc cho mọi truy vấn. Việc lặp lại một độ tuổi truy
vấn bên ngoài không thỏa mãn khế ước tự trị này. Nhân tử không nhất thiết phải
có chu kỳ cực tiểu hay chấp nhận mọi đầu vào có thể có.

Một bước ghép cặp ràng buộc cả hai biên nhận vào một danh tính điều phối được
giữ lại duy nhất, đầu vào thực tế, lát cắt quan sát viên chính xác, và chuyển
tiếp vật lý đã cam kết. Một nhịp (tick) bảo toàn độ lệch pha tương đối so với
trạng thái và độ tuổi được giữ lại của điểm neo. Độ tuổi vật lý không nhất thiết
phải bằng pha quan sát viên theo mô-đun chu kỳ. Một bước kết thúc vẫn cam kết
cập nhật quan sát viên, sau đó làm mất hiệu lực neo độ tuổi. Một lượt chạy mới
được chấp nhận làm thay đổi gốc đồng hồ và làm mất hiệu lực neo đó trong khi giữ
nguyên trạng thái quan sát viên; một lần khởi động lại bị từ chối bảo toàn cả
hai. Việc neo lại sử dụng pha thực tế của trạng thái được giữ lại và không thể
tự tạo ra pha không.

Đây là các quy luật mô hình có điều kiện phổ quát, với các mẫu đối chứng từ chối
ngữ nghĩa cho các nút kế tiếp giả mạo, các lượt điều phối ngoại lai, các lần cấp
phát cũ và các lần đặt lại bịa đặt. Bộ chuyển đổi gốc phải thiết lập rằng các
danh tính điều phối riêng tư xác thực cả hai biên nhận và đầu vào của chúng, và
rằng việc ước lượng quan sát viên thực tế triển khai nhân tử pha đó. Chỉ riêng
các ví dụ đóng băng không thể hoàn thành các nghĩa vụ đó. Các quy luật không
thiết lập một chu kỳ thế giới vật lý hay việc tự động phát hiện một nhân tử phù
hợp.

`verification/external/lean/check_source_cycle_export.py` kết nối các biên nhận
chuẩn bị và cam kết của VM gốc với lượt điều phối đã bắt giữ, biên nhận vật lý
đã tiêu thụ và chuyển tiếp đồng hồ đã áp dụng. Nó kiểm tra trọn vẹn các giá trị
vật mang (carrier) và báo cáo thực thi, danh tính cấp phát chính xác, kiểm tra
công khai, các nửa đang chờ, và bảo toàn khởi động lại. Một hành động sai không
thể trở thành một cặp hợp lệ chỉ vì một cập nhật tự trị tạo ra cùng giá trị kế
tiếp.

Đối với các chương trình hàm nguyên thủy và lời gọi từ vựng được hỗ trợ, bộ
chuyển đổi kiểm tra độc lập toàn bộ dấu chân đầu vào háo hức và chứng minh sự
trùng khớp thực thi dưới các thay đổi đối với các đầu vào bên ngoài bị loại trừ.
Một phép đọc bên ngoài không dùng tới vẫn ngăn cản chứng chỉ này. Chỉ riêng cờ
tự trị được xuất ra không cung cấp chứng minh nào. Lập luận sử dụng ngữ nghĩa
hàm nguyên thủy cố định và các ràng buộc hợp lệ độc lập; các hiệu ứng ngoại lai,
tính xác thực khi bắt giữ và độ bao phủ hoàn toàn của bên gọi vẫn là các nghĩa
vụ triển khai.

Phép phát lại thành viên bị trì hoãn suy ra các lượt cập nhật đã trôi qua từ
chuỗi cam kết đã ghi lại và kiểm tra bản tóm tắt bị chặn cùng chỉ mục vật mang
cuối cùng của nó. Nó không suy diễn lịch sử từ bản tóm tắt. Các biên nhận công
việc gốc phải bảo toàn khoản cấp của chúng; các báo cáo thực thi sử dụng các
ngân sách kiểm chứng tường minh, mà không khẳng định tái tạo lại khoản ghi nợ
tài nguyên gốc. Các tiền tố bị lược bỏ và các mẫu đối chứng tổng hợp vẫn là các
phạm vi bằng chứng tường minh.

[BoundedLasso](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/BoundedLasso.lean)
chứng minh cách một kết quả thành viên bị trì hoãn có thể đi theo một đồ thị
chuyển tiếp tất định đóng với một đường đi ban đầu và một chu trình lặp lại. Đối
với một vật mang có kích thước `N` mà trạng thái cuối cùng quay về chỉ mục `c`,
nó biểu diễn số lượt cập nhật `k` bất kỳ bằng `min(k, N)` và `k mod (N - c)`.
Quy luật vận chuyển bảo toàn đường đi ban đầu trước khi áp dụng mô-đun chu
trình, hoạt động từ mọi chỉ mục vật mang, và chứng minh phép hợp tăng dần chính
xác. Số học có rào chắn chặn các giá trị được lưu và tránh cộng hai số dư đủ độ
rộng.

Bản tóm tắt này biểu diễn một hàm chuyển tiếp, chứ không phải một lịch sử hay số
đếm cam kết duy nhất: các vòng chu trình hoàn chỉnh có thể có cùng bản tóm tắt.
Các kiểm tra quyền sở hữu và phiên bản thực tế vẫn phải cưỡng chế một lần tăng
cho mỗi lượt cập nhật đã cam kết. Chứng minh cung cấp một khế ước số học để vận
chuyển phân tích bị trì hoãn; nó không thiết lập tiến triển lập lịch gốc, sự
tương ứng triển khai hay một chu kỳ thế giới vật lý.

[Phép phát lại số học có trình biên dịch hậu thuẫn](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/README.md)
kết nối một bản triển khai vận chuyển gốc đóng băng với mô hình này. Nó biên
dịch mã nguồn Rust thực tế được chọn sang MIR, dịch các phép toán không dấu và
luồng điều khiển được hỗ trợ của nó, và kiểm tra số học kết quả bằng Lean. Chứng
minh bao phủ mọi trạng thái 64-bit thỏa mãn bất biến lasso và các số đếm đã trôi
qua logic tùy ý. Các rào chắn tràn số, kiểm tra chia cho không và lỗi thành viên
ban đầu vẫn được giữ tường minh. Các kiểm tra ranh giới gốc và các đột biến ngữ
nghĩa được biên dịch riêng bổ sung cho chứng minh phổ quát.

Bộ chuyển đổi này hỗ trợ một tập con vô hướng phi chu trình bị hạn chế và từ
chối các lệnh không được hỗ trợ. Trình biên dịch Rust, lựa chọn mã nguồn đã rà
soát và bộ dịch MIR vẫn là các thành phần giao diện đầu tin cậy; nhân Lean kiểm
tra chứng minh đã dịch. Kết quả bổ sung này chưa có chứng chỉ Verum gốc. Nó
không chứng nhận mã máy Rust, các chương trình ngoại lai tổng quát hay các bên
gọi đẩy tiến và tiêu thụ bản tóm tắt. Hết thời gian chờ và lỗi công cụ vẫn là
bất phân thắng bại, và không thể thỏa mãn một mẫu đối chứng từ chối ngữ nghĩa.

## Phân hoạch cấu trúc chính tắc {#canonical-construction-partitions}

`VerumExternalReplay/ArrivalSlabs.lean` phân hoạch mọi bộ hữu hạn khác rỗng các
ID lượt đến con theo ID lớn nhất của nó và vị trí đầu tiên đạt được giá trị lớn
nhất đó. Các vị trí đứng trước điểm neo nằm nghiêm ngặt dưới giá trị lớn nhất;
các vị trí sau nó có thể bằng giá trị lớn nhất. Bộ chọn kiến thiết chứng minh độ
bao phủ hoàn toàn và tính rời nhau cho số ngôi tùy ý, kể cả các cực đại lặp lại.

Một vị từ tiếp nhận chính xác, chẳng hạn như một chặn kích thước cây, bảo toàn
phân hoạch duy nhất này cho các bộ được chấp nhận. Điều này cho phép các vùng
Đề-các hữu hạn được lập lịch tăng dần mà không đòi hỏi một lớp kích thước hoàn
chỉnh trước. Các quy luật liên quan đến các ID bất biến và phân hoạch toán học;
chúng không thiết lập việc xử lý tràn gốc, tính công bằng của bộ lập lịch, các
chặn tài nguyên hay tính đúng đắn của các chương trình được sinh ra. Các bộ rỗng
đòi hỏi một trường hợp hàm tạo không ngôi riêng biệt.

[WeightedOrdinals](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WeightedOrdinals.lean)
chứng minh các hạng (rank) cho các khối lựa chọn thay thế có thứ tự và các từ
lệnh Đề-các. Một lựa chọn thay thế chiếm
`pool^arity × product(child cardinalities)` cái tên. Các lựa chọn thay thế hàm
nguyên thủy và lời gọi đã bắt giữ có trọng số con bằng một; một họ con rỗng làm
cho toàn bộ khối lựa chọn thay thế của nó rỗng. Việc chỉ chọn một tập con phẳng
vẫn giữ nguyên đầy đủ các cơ số có trọng số của danh mục ban đầu.

Các quy luật thiết lập độ bao phủ, tính đơn ánh và các chặn hạng, bước số học
`rank′ = rank × radix + digit`, và các khối độ dài tích lũy rời nhau bao gồm cả
lựa chọn đầu ra. Các địa chỉ đứng trước không cần phải được liệt kê. Các số đếm
con phải chính xác: các cận dưới bão hòa không xác định một số thứ tự. Việc áp
dụng các quy luật này cho một thời gian chạy còn đòi hỏi cùng danh mục bất biến,
quyền sở hữu nhân tử và thứ tự như việc liệt kê và mã hóa gốc của nó.

## Phục vụ FIFO với công việc có thể tiếp tục {#fifo-service-with-resumable-work}

`VerumExternalReplay/ResumableFifo.lean` mở rộng mô hình phục vụ FIFO dùng chung
với các vi bước giữ đầu hàng đợi. Các lượt đến được nối thêm vào cuối trong khi
chủ sở hữu được chọn vẫn ở đầu hàng đợi; một lượng tử hoàn tất sẽ gỡ bỏ chủ sở
hữu đó hoặc xếp lại nó vào sau các lượt đến đã được chấp nhận trước đó. Sự từ
chối công việc hoặc lưu trữ bảo toàn hàng đợi và không được tính là lượt phục vụ
hoàn tất.

Một chủ sở hữu đã có mặt trong một hàng đợi hữu hạn nhận được lượt phục vụ hoàn
tất trong phạm vi một lượng tử cho mỗi phần tử đứng trước ban đầu cộng với chính
nó, miễn là mỗi lượng tử xen giữa đều có một nhân chứng hoàn tất hữu hạn. Việc
áp dụng tiền đề này đòi hỏi bộ nhớ lưu trữ được giữ lại, các khoản cấp công việc
và lưu trữ cuối cùng dùng được, các đầu vào đóng băng hữu hạn và các hàm gọi lại
nguyên thủy kết thúc được. Các tiền tố tạm dừng tùy ý không cung cấp đảm bảo
phục vụ nào. Chặn này đếm số lượng tử hoàn tất; nó không cung cấp độ trễ cố
định, sự chấp nhận ứng viên được đảm bảo, lưu giữ không bị chặn trong bộ nhớ cố
định hay sự tinh chế Rust.

`VerumExternalReplay/WorkDrain.lean` chứng minh hạch toán cho một lượt thăm phục
vụ vòng ngoài sử dụng khoản cấp công việc hiện có của hàm gọi lại. Một khoản cấp
dương được truyền nguyên vẹn cho hàm gọi lại; công việc còn lại của nó không
được phép tăng lên. Nếu nó không tiêu tốn gì, bước bàn giao tiêu thụ một đơn vị.
Ngược lại không có phụ phí thêm. Chi phí lượt thăm chính xác là
`max(1, native work spent)`, với phần dư không âm và nhỏ hơn chặt. Khoản phí
vòng ngoài này không tính phí lại cho các thay đổi pha không trả phí bên trong
một hàm gọi lại.

Đối với mọi chuỗi hữu hạn được chấp nhận, chi phí lượt thăm cộng với phần dư
cuối cùng bằng khoản cấp ban đầu. Cả tổng của chúng lẫn số lượng lượt thăm đều
bị chặn bởi khoản cấp đó; việc ghép nối các vòng vẫn bảo toàn đẳng thức. Các
khoản cấp bằng không không chấp nhận lượt thăm nào. Chi phí quản trị có thể thay
đổi theo cách phân hoạch khoản cấp. Các quy luật số học này không thiết lập sự
kết thúc của hàm gọi lại, bảo toàn quyền sở hữu hay sự tương ứng triển khai gốc.

## Đặt trước bằng chứng trước khi tính toán {#reserving-evidence-before-computation}

Một tính toán bị trì hoãn phải giữ lại khai báo đã quyết định ngân sách bằng
chứng của nó. `verification/certificates/check_predeclared_evidence.py` kiểm tra
các quy luật mô hình cho các chỉ mục đặt trước tăng dần, đơn ánh, các lượt đặt
trước không đổi khi hoàn tất, và sự từ chối mà không hoàn lại một chỉ mục. Khai
báo là một giá trị bất biến: nó có thể chứa nguồn, gốc, điểm kết thúc hiệu
chuẩn, chữ ký, địa chỉ họ và tiêu chuẩn. Việc hoàn tất các tính toán theo một
thứ tự khác không gán cho chúng các chỉ mục đặt trước mới.

Các bộ đệm có thứ tự giữ lại lượt đặt trước và chuỗi hàng chính xác của chúng.
Việc nối thêm các lô hợp lại bằng phép ghép nối; tạm dừng giữ nguyên tiền tố
không đổi, và chuyển giao giữ lại tiền tố đó. Một bộ đệm xác thực riêng biệt bắt
đầu rỗng tại một ranh giới lựa chọn được cung cấp. Các quy luật cấu trúc này có
các biểu thức chứng minh di động được kiểm tra bởi cả hai trình kiểm tra gốc và
phép phát lại Lean độc lập.

`VerumExternalReplay/PredeclaredEvidence.lean` cũng chứng minh các quy luật tiếp
nhận và hạch toán rủi ro chính xác. Chuyển tiếp gắn với nguồn của nó từ chối các
nguồn ngoại lai, các số thứ tự hàng không tăng và dung lượng đã cạn. Quá trình
hiệu chuẩn ghi lại hàng đã tiêu thụ cuối cùng, nên các hàng thử nghiệm phải có
các số thứ tự lớn hơn chặt. Quá trình lựa chọn ghi lại số thứ tự vật lý kế tiếp:
bước xác thực chấp nhận số thứ tự đó và các số sau nó, trong khi giữ nguyên cùng
các kiểm tra nguồn, thứ tự và dung lượng. Phân bổ hữu tỷ
`1 / ((j + 1) * (j + 2))` có tổng khối lượng tiền tố hữu hạn không vượt quá một,
kể cả các tiền tố có các lượt đặt trước bị bỏ qua. Các mở rộng số học và tiếp
nhận này là các chứng minh Lean; chúng không phải là các hàm nguyên thủy số học
bổ sung trong trình kiểm tra biểu thức gốc.

`verification/external/lean/check_predeclared_export.py` kiểm tra các ảnh chụp
khai báo và lựa chọn đóng băng đối chiếu với các quy luật này. Nó so sánh danh
tính khai báo, các số thứ tự đã trả phí gốc, nguồn và gốc được giữ lại, các tiền
tố mẫu có thứ tự, dung lượng, đầu vào được lưu đệm so với đầu vào suy ra độc
lập, và việc tiếp nhận xác thực. Đối với một hàng tiền lựa chọn bị từ chối, nó
kiểm tra rằng các điều kiện rào nguồn, thứ tự và dung lượng thông thường sẽ chấp
nhận hàng đó, trong khi biên lựa chọn từ chối nó và bảo toàn bộ đệm. Hàng mới
đầu tiên phải vượt qua cùng các điều kiện rào đó khi biên lựa chọn được cưỡng
chế. Một chữ ký bị thiếu vẫn giữ nguyên là bị thiếu; các trường null khớp nhau
không thể thiết lập một chữ ký. Báo cáo liệt kê các nghĩa vụ chưa được kiểm
chứng, bao gồm văn bản chẩn đoán từ chối, các nguồn thay thế xuyên kỷ nguyên
(cross-epoch), ngữ nghĩa tiêu chuẩn và lực lượng ngữ pháp chính xác.

Việc áp dụng mô hình cho một chương trình đòi hỏi các nhân chứng được xuất ra
cho khai báo đóng băng thực tế, xuất xứ hàng, các lần từ chối tài nguyên và ranh
giới lựa chọn. Tự thân mô hình không thiết lập việc tiêu thụ một lần của một tài
nguyên thời gian chạy, tính độc lập thống kê, hay rằng quá trình xác thực đã bắt
đầu sau khi lựa chọn vật lý.

## Đầu vào không tin cậy và các giới hạn {#untrusted-inputs-and-limits}

Hãy sử dụng bộ chuyển đổi tiến trình cho các tạo tác không tin cậy. Nó khởi chạy
một tiến trình con mới trước khi phân tích cú pháp các biểu thức, xóa sạch các
biến môi trường kế thừa và thu hồi tiến trình con khi hoàn tất, gặp lỗi hoặc hết
thời gian chờ. Tiến trình cha xác thực hồ sơ logic, danh tính trình kiểm tra,
chính sách tài nguyên và tính nhất quán kết quả của worker. Siêu dữ liệu chứng
minh không thể chọn hoặc nới rộng ngân sách của trình kiểm chứng.

Chính sách tiếp nhận mặc định cho phép 1 MiB đầu vào, 65.536 nút biểu thức và vũ
trụ, và độ sâu cấu trúc logic là 128. Một kiểm tra phong bì JSON lặp chặn mức độ
lồng ghép vật lý trước khi giải mã; các chặn logic được kiểm tra riêng biệt.
`verum_source_proof` áp dụng cùng kiểm tra phong bì JSON ngăn xếp `O(1)` lặp
(`REPORT_JSON_NESTING_LIMIT` / `RECEIPT_JSON_NESTING_LIMIT`) kết hợp với các
chặn cấu trúc `AdmissionLimits` trong `SourceReport::decode_bounded` và
`SourceReport::decode_for`, nhờ đó các báo cáo chứng minh đã tuần tự hóa hợp lệ
và các biên nhận Studio được lưu giữ sâu hơn 128 container JSON đều giải mã sạch
trên các ngăn xếp thông thường mà không chạm giới hạn bộ phân tích cú pháp cố
định 128 container. Chính sách worker mặc định cho phép năm giây thời gian thực
(wall time), ba giây thời gian CPU, ngăn xếp 16 MiB, 64 KiB đầu ra và ngưỡng kết
thúc bộ nhớ 512 MiB. Đây là các giá trị mặc định của trình kiểm chứng, không
phải giới hạn về kích thước của các định lý toán học.

Bên gọi chọn chính sách một cách tường minh. Đối với ví dụ đồng nhất ở trên:

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --max-nodes 4096 --wall-ms 2000 < identity.json
```

CLI cũng chấp nhận `--max-bytes`, `--max-depth`, `--cpu-seconds`,
`--memory-bytes`, `--stack-bytes` và `--output-bytes`. Các tích hợp nhúng sử
dụng `process::replay_with_limits` với một giá trị `limits::ReplayLimits`. Phép
phát lại tin cậy trực tiếp sử dụng `admission::replay_with_limits` với
`limits::AdmissionLimits`. Các chính sách tường minh không bị kẹp âm thầm về các
giá trị mặc định. Các giới hạn hệ điều hành kế thừa có thể áp đặt các trần
nghiêm ngặt hơn, được worker ghi lại. Các cấu hình giới hạn tiến trình không
được hỗ trợ không lùi về phép phát lại không giới hạn.

Các báo cáo phân biệt `accepted`, `rejected`, `unsupported`,
`resource_exhausted` và `inconclusive`. Sự cạn kiệt ngân sách cấu trúc hoặc tiến
trình đã biết là `resource_exhausted`; worker không khả dụng, sập hoặc phản hồi
worker không hợp lệ là `inconclusive`. Mã thoát là 0 cho chấp nhận, 1 cho từ
chối, 2 cho yêu cầu không được hỗ trợ hoặc lỗi sử dụng, 3 cho cạn kiệt tài
nguyên và 4 cho kết quả bất phân thắng bại. Cả sự cạn kiệt lẫn kết quả bất phân
thắng bại đều không chứng minh rằng định lý là sai. Việc tăng ngân sách cho phép
thực hiện nhiều công việc kiểm tra hơn; nó không cung cấp bằng chứng chứng minh
còn thiếu.

Các hệ thống Unix hỗ trợ giới hạn không gian địa chỉ sẽ cưỡng chế chặn đã chọn.
macOS sử dụng giám sát bộ nhớ thường trú lấy mẫu: ngưỡng có thể bị vượt qua giữa
các lần lấy mẫu và không phải là đảm bảo cấp phát tức thời. Các bản triển khai
đòi hỏi một ranh giới bộ nhớ tổng hợp cứng phải ràng buộc thêm dịch vụ worker ở
cấp hệ điều hành hoặc container.

Phép phát lại gốc đầu tiên kiểm tra một phán đoán bằng phép thế tường minh, sau
đó bằng chuẩn hóa theo ước lượng. Mỗi thuật toán theo dõi các tiền đề định kiểu
mà nó vẫn cần thiết lập trên một ngăn xếp công việc tường minh. Nếu một phép dẫn
xuất cạn kiệt ngân sách tiền đề của nó, báo cáo mang `resource_exhausted` với mã
chẩn đoán `derivation_limit`. Trình kiểm tra thế báo cáo riêng
`normalization_limit` khi phép rút gọn đầu yếu (weak-head reduction) hết bước.
Cả hai kết quả đều để ngỏ phán đoán.

Phép phát lại Lean độc lập chạy các quy tắc định kiểu của riêng nó và báo cáo
các giới hạn tài nguyên của riêng nó. Ngân sách độ sâu đệ quy của nó và các ngân
sách tiền đề cùng rút gọn của các trình kiểm tra gốc đếm các thao tác khác nhau.
Hãy sử dụng phát lại cô lập cho đầu vào không tin cậy để giới hạn cả thời gian
CPU và bộ nhớ.

Các mẫu đối chứng chứng chỉ di động đòi hỏi các phán quyết ngữ nghĩa đã hoàn tất
từ việc kiểm tra gốc và kiểm tra độc lập. Các tổ hợp kiểm tra rỗng, kết quả
không được hỗ trợ, các kiểm tra bị cạn kiệt và các báo cáo không nhất quán đều
làm trượt cổng kiểm tra. Các chiến dịch vi phân (differential campaigns) cũng
đòi hỏi công việc khác rỗng và ít nhất hai trình kiểm tra đã đăng ký phân biệt.
Sự đồng thuận giữa các thuật toán là bằng chứng hồi quy, không phải chứng minh
cho tính đúng đắn của nhân.

Các biên nhận phát lại di động gắn một UUID lời gọi mới với chính xác tổ hợp
kiểm tra, các kết quả kỳ vọng, các nền tảng logic, các mã nguồn trình tạo và các
mã băm tệp thực thi trình kiểm tra. Hãy dùng `--run-id` với một UUID mới do bên
gọi sinh ra cho các quy trình tự động hóa; không bao giờ dùng lại nó khi thử
lại. Việc công bố sử dụng phép thay thế nguyên tử. Công việc bị gián đoạn vẫn ở
trạng thái `running` hoặc `failed`, và các biên nhận theo từng lượt chạy nằm
cạnh báo cáo trong thư mục `.runs` của nó. Các bên tiêu thụ sử dụng
`certificate_runner.require_replay_report` với ID lượt chạy kỳ vọng, bản kê khai
yêu cầu và mã thoát tiến trình. Việc so sánh yêu cầu bảo toàn chính xác các giá
trị JSON ở mọi độ sâu: `true`, `1` và `1.0` không thể thay thế cho nhau. Chỉ
riêng một đường dẫn, một biên nhận cũ hoặc một mã thoát không thể thiết lập rằng
phép phát lại được yêu cầu đã hoàn tất.

Các tạo tác kiểm toán CLI cũ không có sự ràng buộc đầu vào/lượt chạy như vậy.
`verum audit --bundle` ghi lại trạng thái thực thi cổng kiểm tra hiện tại và
danh tính tệp thực thi, và không nạp các tệp đó làm bằng chứng. Trường
`checks_passed` của nó mô tả việc thực thi cổng kiểm tra đã cấu hình;
`l4_load_bearing` là false. Việc tiếp nhận chứng minh độc lập vẫn đòi hỏi một
phát biểu chính xác, các giả định và một chứng chỉ đã được kiểm tra.

Các cấp độ vũ trụ sử dụng các số nguyên bị chặn để tuần tự hóa gọn và các hàm kế
tiếp có cấu trúc cho các giá trị lớn hơn. Độ rộng số nguyên không giới hạn hệ
phân cấp vũ trụ. Cả hai thuật toán gốc và phép phát lại Lean độc lập đều kiểm
tra sự hình thành thông thường ở các cấp độ này, bao gồm cả chủng loại (kind)
của kiểu được khẳng định, mà không có ngoại lệ tràn số. Định lý hàm kế tiếp của
Lean chứng minh phép tăng chính xác và sự tăng trưởng chặt. Bản triển khai độ
lệch rút gọn thực tế là toàn phần về mặt cấu trúc; Lean chứng minh sự biểu thị
chính xác, bảo toàn các hằng số nguyên văn đường truyền bị chặn và triệt tiêu
một độ lệch chung dưới các điều kiện miền đường truyền đã khai báo. Việc trích
xuất và gỡ bỏ tiền tố cũng toàn phần về mặt cấu trúc. Lean chứng minh rằng việc
gỡ bỏ một tiền tố khả dụng trừ đi chính xác lượng đó, bảo toàn các hằng số
nguyên văn đường truyền hợp lệ, và khôi phục biểu thị ban đầu khi tiền tố được
cộng lại. Điều kiện khả dụng là thiết yếu: việc gỡ bỏ quá mức không được biện
minh bởi phép trừ số tự nhiên bị cắt cụt. Phép làm phẳng và tái lắp ghép cực đại
là các hàm toàn phần trong trình kiểm tra Lean. Các chứng minh của chúng bảo
toàn trọn vẹn cực đại hữu hạn, kể cả đầu vào rỗng và gỡ bỏ số không, và giữ
nguyên cú pháp đường truyền hợp lệ dưới các điều kiện đầu vào hợp lệ. Các quy
luật này không thiết lập tính đúng đắn của toàn bộ bộ chuẩn hóa cấp độ hay trình
kiểm tra kiểu.

## Phạm vi của bằng chứng {#scope-of-the-evidence}

Việc chấp nhận liên quan đến chính xác phán đoán hình thức được cung cấp. Nó
không chứng nhận rằng một định lý bằng văn xuôi đã được dịch đúng, rằng một
chương trình thời gian chạy triển khai một mô hình toán học, hay rằng các trích
dẫn bên ngoài và các cạnh đồ thị là các tiền đề hợp lệ. Quá trình tinh chế mã
nguồn và các lý thuyết được nhập vào đòi hỏi các khế ước và bằng chứng riêng
biệt.

Một hệ thống tri thức nên gắn các kết quả phát lại vào chính xác tạo tác mã
nguồn, phiên bản và trình kiểm tra. Các byte đã thay đổi đòi hỏi một lần phát
lại khác. JSON được nhập vào khẳng định kiểm chứng thành công không bao giờ được
tin cậy thay cho việc chạy trình kiểm tra. Tính cập nhật của phụ thuộc và tính
hợp lệ của chứng minh là các thuộc tính tách biệt: một chứng minh cho một phát
biểu chính xác không biện minh cho một phát biểu đã bị chỉnh sửa.
