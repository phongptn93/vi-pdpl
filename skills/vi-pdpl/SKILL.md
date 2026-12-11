---
name: vi-pdpl
description: Rà soát dữ liệu cá nhân theo pháp luật Việt Nam — Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15, Nghị định 356/2025/NĐ-CP, Nghị định 330/2026/NĐ-CP. Lập danh mục dữ liệu cá nhân từ entity / schema (cột nào cơ bản, cột nào nhạy cảm theo NĐ 356 Điều 4), vẽ luồng dữ liệu ra dịch vụ bên ngoài và chỉ ra luồng nào là chuyển dữ liệu xuyên biên giới (LLM, nhắn tin, lưu trữ đám mây), tra nguyên văn điều khoản có nguồn Công báo. Dùng khi người dùng nói "danh mục dữ liệu cá nhân", "data inventory", "dữ liệu nào là nhạy cảm", "có chuyển dữ liệu ra nước ngoài không", "gọi OpenAI / Claude có vi phạm không", "hồ sơ đánh giá tác động", "PDPL", "luật bảo vệ dữ liệu cá nhân", "nghị định 13 / 356 / 330", "rà dữ liệu cá nhân trong code". Không đưa ra kết luận pháp lý.
allowed-tools: Read, Bash, Grep, Glob
---

# vi-pdpl — rà soát dữ liệu cá nhân

## 0. Nguyên tắc không đổi

1. **Không tư vấn pháp lý.** Báo "chưa thấy", "cần xác nhận", không bao giờ kết luận "đã tuân thủ" hay "vi phạm".
2. **Chỉ trích dẫn qua kho.** Số điều, nguyên văn chỉ lấy từ `vi-pdpl law <mã>` hoặc `law --search "<từ>"`. Không có trong kho ⇒ nói "chưa có trong kho", **không** điền số điều theo trí nhớ. Xét **từng mục** theo trường `kiemTra` (dòng "Đối chiếu" khi chạy `law <mã>`): chỉ mục có giá trị bắt đầu bằng `chep-tay` mới ghi kèm "chưa soát lại với bản gốc"; `trich-may-cong-bao` và `soat-lan-2-tu-anh` là đã kiểm — không gắn nhãn chưa soát cho cả một văn bản.
3. **Không làm rò dữ liệu.** Không in nguyên giá trị CCCD, số điện thoại… tìm được.
5. Khung pháp lý trong kho: Luật 91/2025/QH15, NĐ 356/2025/NĐ-CP (đã áp sửa đổi của **NĐ 392/2026/NĐ-CP** từ 15/11/2026: Điều 17, 18, 19, 20, 25, 26), NĐ 330/2026/NĐ-CP (xử phạt). `law <mã>` tự in bản đang hiệu lực và cảnh báo khoản đã sửa — khi trích, nói rõ "theo NĐ 356, sửa đổi bởi NĐ 392". Hồ sơ nộp trước 15/11/2026 vẫn theo NĐ 356 bản gốc (`law ND392.chuyen-tiep`). Người dùng hỏi văn bản mới hơn ngày đối chiếu ⇒ chạy `law --status`, nói rõ kho chưa có, không đoán nội dung.
4. Người dùng nhắc "Nghị định 13/2023" ⇒ nói ngắn: hết hiệu lực từ 01/01/2026 (`law L91.chuyen-tiep.ho-so-nd13`), thay bằng Luật 91 + NĐ 356.

CLI: `node <gốc>/bin/vi-pdpl.js` (gốc = hai cấp trên thư mục skill). Node ≥ 18, không cài gói. Lệnh, cờ, giá trị chuẩn là tiếng Anh; tên tiếng Việt cũ (`ho-so`, `--vai-tro xu-ly`…) vẫn chạy. Khi gợi ý lệnh cho người dùng, dùng tên tiếng Anh. Thêm `--format md` khi cần dán kết quả vào câu trả lời (mặc định ở terminal là kiểu có màu).

## 0b. Kiểm văn bản mới — trước khi soạn / rà hồ sơ, xử lý sự cố, hay trả lời "luật quy định gì"

Kho không tự biết văn bản mới ban hành (đã từng sót NĐ 392 sửa NĐ 356). Chạy `law --sources` (JSON): xem `freshness.overdue` và danh mục `vanBan`.

- `overdue: false` ⇒ dùng kho, không cần tra.
- `overdue: true` **và** có công cụ tìm web ⇒ tra theo `traVanBanMoi.truyVan` (thêm năm hiện tại), chỉ tìm văn bản **ban hành sau** `traVanBanMoi.ngay`: nghị định / thông tư sửa đổi, hướng dẫn Luật 91, sửa NĐ 356, xử phạt.
  - Thấy văn bản **không có** trong `vanBan` ⇒ nói ngay đầu câu trả lời: "Kho chưa có <số hiệu> (ban hành <ngày>, hiệu lực <ngày>) — phần liên quan có thể đã đổi", kèm nguồn tìm được. **Không** dùng nội dung bài báo thay cho nguyên văn, **không** tự sửa kho; đề nghị cập nhật kho (chép nguyên văn từ Công báo theo `AGENTS.md`).
  - Không thấy gì ⇒ nói ngắn "đã tra văn bản mới đến ngày …, chưa thấy văn bản sửa đổi".
- `overdue: true` mà không tra được web ⇒ ghi rõ "kho tra văn bản mới lần cuối <ngày>, có thể đã có văn bản mới".

## 1. Chọn việc

| Người dùng hỏi | Lệnh |
|---|---|
| **Muốn có cái nhìn tổng thể: việc gì phải làm trước, phạt bao nhiêu, cần hồ sơ gì** | `audit <thư-mục-backend> [--frontend <thư-mục>]` rồi đọc kết quả; `--out bao-cao.docx` để gửi |
| Hệ thống lưu dữ liệu cá nhân gì, cột nào nhạy cảm, lập danh mục dữ liệu | `inventory <thư-mục-backend>` |
| Có gửi dữ liệu ra nước ngoài không, dùng AI / Zalo / cloud có sao không | `flows <thư-mục> --internal <tên-miền-công-ty>` |
| Có lộ CCCD, số điện thoại, token trong code / log không | `scan <đường-dẫn>` |
| Luật nói gì về X | `law --search "X"` rồi `law <mã>` |
| **Soạn / cập nhật hồ sơ đánh giá tác động** | `declare <thư-mục>` (tạo tệp khai báo) → hỏi người dùng các ô trống → `dpia <thư-mục> --type processing\|transfer` |
| PR / nhánh này có thay đổi gì phải khai trong hồ sơ không; thiết lập kiểm tự động | `snapshot` (một lần, commit baseline) rồi `diff --fail-on update`; mẫu CI: `templates/azure-pipelines-vi-pdpl.yml` |
| Rà một hồ sơ đã có (docx / md) | `check-doc <tệp> --source <thư-mục-mã>` |
| Màn hình nào thu thập dữ liệu cá nhân, có dùng camera / định vị / tải tệp không | `collect <thư-mục-giao-diện>` |
| Dữ liệu gì đi vào lệnh gọi AI, có che trước khi gửi không | `ai-trace <thư-mục>` rồi ĐỌC các tệp nó liệt kê |
| Có sự cố lộ / mất dữ liệu, phải làm gì, hạn bao giờ | `incident --role controller|joint|processor|third-party --detected-at "dd/mm/yyyy hh:mm" [--data location,biometric,financial]` |
| Dữ liệu có bị xóa thật không, giữ bao lâu, xóa mềm có sao không, có làm được yêu cầu xóa của khách không | `retention <thư-mục>` |
| Cần tệp Word để nộp / gửi ký | thêm `--out <tệp>.docx` vào `dpia` (kèm `--cover-letter`) hoặc `incident` |

**declare**: `.vi-pdpl/khai-bao.json` giữ phần mã nguồn không biết. Chạy lại không ghi đè phần đã điền, chỉ thêm khoá mới (vd bên nhận mới). **Không** tự điền mục đích, cơ sở pháp lý, thời hạn lưu, người phụ trách, mã số thuế, các câu Có/Không (chuyển giao có thu phí, sàn dữ liệu, kinh doanh dịch vụ xử lý) — hỏi người dùng. `benNhan.<id>.duLieuGuiDi` có thể điền từ việc đọc mã (adapter, tool, kênh), ghi rõ "theo mã nguồn ngày … — cần xác nhận".

**dpia**: mặc định in theo bố cục **Mẫu 10** (xử lý) / **Mẫu 09** (xuyên biên giới), nhãn và hướng dẫn nguyên văn Công báo. Ô 3.1 / 3.2 tích ☑ theo tên cột, kèm bằng chứng — đọc lại các ô tích từ cột tin cậy `trung-binh` (vd CustomerName của doanh nghiệp không phải họ tên cá nhân). Email, IP, mã nhân viên rơi vào ô "Các thông tin khác…" vì Điều 3 không có ô riêng. Hai ô in lặp ở 3.2 Mẫu 10 là lỗi bản gốc, không đếm trùng.

Mẫu 10 mục 5 (lưu trữ) / 6 (xóa, hủy): ô chính sách vẫn là `[CẦN BỔ SUNG]` (người khai viết); dưới đó là đoạn *"Theo mã nguồn (máy đọc, cần xác nhận)"* lấy từ `retention` — bằng chứng, không thay chính sách.

**`--out x.docx`**: văn bản Word để nộp — khổ A4, Times New Roman 13, lề theo NĐ 30/2020; mẫu thông báo có quốc hiệu, tiêu ngữ, kính gửi, khối ký (Mẫu 09 / 10 gốc không có khối ký thì không thêm); bỏ ghi chú soạn thảo; ô `[CẦN BỔ SUNG]` tô vàng; sơ đồ luồng thành bảng "Từ | Đến". Nhắc người dùng: người có thẩm quyền đọc lại, điền ô vàng, ký trước khi nộp.

**audit**: gom `inventory`, `flows`, `hosting`, `ai-trace`, `retention` thành danh sách việc theo mức ưu tiên. Mức phạt chép từ NĐ 330/2026 (tổ chức; cá nhân một nửa), là mức khi cơ quan xác định vi phạm, **không** nói "đã vi phạm". Trả lời người dùng: nêu 3 việc mức Cao trước, kèm căn cứ, rồi hỏi họ muốn làm việc nào. Phạt % doanh thu chỉ khi vừa thiếu hồ sơ chuyển dữ liệu vừa có lộ, mất; nguyên tắc cộng dồn nhiều hành vi thì hỏi pháp chế.

**flows / hạ tầng**: ngoài dịch vụ gọi qua URL, `flows` đọc vùng đám mây trong cấu hình triển khai (vd `asia-southeast1` = Singapore ⇒ dữ liệu đặt ngoài lãnh thổ) và máy chủ SMTP khai trong cấu hình. Mã có gửi email mà không thấy máy chủ ⇒ hỏi vận hành, đừng đoán nhà cung cấp.

**--final**: `dpia … --out hs.docx --final` cho bản nộp (ô trống thành dòng chấm, bỏ chữ do máy thêm). Nói rõ người có thẩm quyền vẫn phải điền, đọc lại ô ☑ do máy tích, rồi ký. Mẫu 09 / 10 xuất thành bảng kẻ khung như bản gốc.

**retention**: bốn mức — *chỉ xóa mềm* (IsDeleted, không thấy xóa thật), *không thấy xóa*, *xóa thật khi người dùng xóa* (không có job theo hạn), *có job dọn theo thời hạn*. Chỉ đọc mã: job SQL Agent, script vận hành, chính sách sao lưu ngoài repo thì không thấy — nói "không thấy trong mã", không nói "không có". Bảng nhạy cảm chỉ xóa mềm / không thấy xóa nêu trước. Căn cứ: `law L91.dieu-14` (k1 b, c; k3), `law ND330.nguyen-tac-xu-ly.vi-pham` (k1 c, k4 a), `law ND356.dieu-5` (k4: 20 ngày), `law ND330.dieu-44` (k3 c). Dữ liệu phải giữ theo luật chuyên ngành (kế toán, lao động) thì hỏi người dùng căn cứ, không tự kết luận là lưu quá hạn.

**check-doc**: chấm "có nhắc tới", không chấm chất lượng. Bỏ qua tiêu đề chép nguyên văn luật và dòng gợi ý `[CẦN BỔ SUNG]` (không thì bản nháp rỗng vẫn đạt). Đọc được .docx, .md, .txt, .html; PDF phải chuyển sang chữ trước.

**diff**: mức `update` (`can-cap-nhat` trong JSON) = bên xử lý / bên thứ ba mới ở nước ngoài hoặc tuỳ vùng, hoặc loại dữ liệu nhạy cảm mới (NĐ 356 Điều 20 khoản 1: cập nhật định kỳ 06 tháng). **Không** nói "phải cập nhật trong 10 ngày": trường hợp 10 ngày (khoản 2) là thay đổi tổ chức / ngành nghề, mã nguồn không thấy được. Bảng đổi tên được nhận ra (tên gần giống + cột trùng ≥ 50%) và chỉ ghi nhận.

Thêm `--format json` khi cần xử lý tiếp. Báo cáo Markdown dài ⇒ ghi ra tệp, chỉ đưa phần tóm tắt vào câu trả lời.

## 2. Sau khi chạy — tự đọc, không chép nguyên báo cáo

**inventory**: bộ phân loại theo tên cột + mô tả XML, có độ tin cậy `cao / trung-binh / thap`.
- Mở entity của các dòng `nhay-cam` và `thap` để xác nhận (vd Latitude của thiết bị: có gắn với một người không?).
- UserAgent (điểm l) chỉ là gợi ý: cả **bảng nhật ký hoạt động** mới là "dữ liệu theo dõi hành vi" — nêu bảng, để người dùng quyết.
- Tóm tắt: số bảng / cột theo mức; bảng dữ liệu nhạy cảm theo điểm NĐ 356 Điều 4 khoản 1 kèm yêu cầu khoản 2.

**flows**: chỉ là tên miền có trong mã/cấu hình, **không** chứng minh dữ liệu cá nhân thật sự đi qua.
- Với mỗi dịch vụ `🌏 Có`: mở tệp tham chiếu, xác định dữ liệu gì được gửi (nội dung chat? tên người? chỉ số máy?). Có dữ liệu cá nhân ⇒ thuộc Luật 91 Điều 20 khoản 1 (nêu đúng điểm b hoặc c).
- `❓ Tuỳ vùng`: hỏi vùng triển khai thực tế, không đoán.
- Xem trường hợp miễn (`law L91.xuyen-bien-gioi.mien`, `law ND356.xuyen-bien-gioi.mien-dgtd`) trước khi kết luận cần hồ sơ.
- Dòng có dấu `#` / `//` (cấu hình bị tắt) ⇒ nói rõ là đang tắt.

## 3. Trình bày

1. Một câu tóm tắt điều quan trọng nhất.
2. Bảng ngắn (≤ 10 dòng) các việc cần xác nhận, mỗi dòng kèm căn cứ (`Luật 91/2025/QH15, Điều 20, khoản 1`).
3. Đường dẫn tệp báo cáo đầy đủ.
4. Một dòng trạng thái kho (CLI in sẵn ở cuối).

**ai-trace**: chỉ khoanh vùng (điểm gọi → lần ngược qua interface → định danh dáng cá nhân, hàm che). Phải mở các tệp được liệt kê, xác định dữ liệu thật sự ghép vào request, rồi ghi vào `khai-bao.json` `benNhan.<id>.duLieuGuiDi` kèm "theo mã nguồn ngày … — cần xác nhận". Hàm che chỉ tính là che dữ liệu cá nhân khi thân hàm có bằng chứng (điện thoại, email, CCCD…); tên "Scrub / Mask" chưa đủ. Dữ liệu người dùng gõ / tải lên lúc chạy thì mã không cho biết — nói rõ.

**incident**: hỏi vai trò trước nếu chưa rõ — với SaaS, nhà cung cấp phần mềm thường là **bên xử lý**: chỉ phải báo **kịp thời** cho bên kiểm soát (khách hàng), không có đồng hồ 72 giờ riêng; bên kiểm soát mới báo cơ quan chuyên trách ≤ 72 giờ. Vị trí / sinh trắc: thêm báo chủ thể ≤ 72 giờ (NĐ 356 Điều 29). Tài chính, ngân hàng, tín dụng: NĐ 356 Điều 8 khoản 3. Việc vi phạm có "có thể gây tổn hại…" không là phán đoán của người phụ trách — không tự quyết.

## 4. Chưa có

Kết luận "đã tuân thủ" (cố ý không làm). Biết chắc nội dung gửi tới từng dịch vụ lúc chạy (cần log thật). Người dùng hỏi tới ⇒ nói rõ giới hạn, không tự soạn kết luận pháp lý.
