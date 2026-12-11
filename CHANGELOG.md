# Lịch sử thay đổi

## 0.9.1 (11/12/2026)

- Sửa: `audit --out x.docx` không còn in dòng nhắc ô trống và chữ ký của hồ sơ mẫu.

## 0.9.0 (11/12/2026)

- **Lệnh `audit`** (bí danh `tong-hop`): một báo cáo tổng hợp. Chạy các phân tích có sẵn, gom thành việc cần làm theo mức ưu tiên, mỗi việc có bằng chứng đếm được, căn cứ trong kho và mức phạt tham chiếu của NĐ 330/2026 (Điều 39, 43, 44, 51, 55, 56; số tiền được test đối chiếu với nguyên văn trong kho). Kèm hồ sơ phải làm và điều công cụ không thấy. Xuất `--out bao-cao.docx`.
- **Vùng hạ tầng và SMTP** (`src/hosting.js`): đọc vùng Google Cloud / Azure / AWS trong k8s, Terraform, Bicep, CI; nhận nhà cung cấp trong nước; đọc máy chủ SMTP trong cấu hình. `flows` in mục "Hạ tầng và thư điện tử", bảng bên nhận của Mẫu 09 / 10 điền vùng đã dò (ghi rõ nguồn, cần xác nhận). Mã có gửi email mà không thấy máy chủ thì báo để hỏi vận hành.
- **`ai-trace`**: phân loại hàm che theo **thân hàm** (phải thật sự thay thế nội dung) thay vì theo tên và chữ có trong tệp; hàm chỉ gắn thẻ theo dõi như `TagMasked` không còn được tính là che. Nhận thêm `Tokenize` / `Pseudonymize`, và tìm bước che ở lớp mà cổng gọi AI gọi xuống (kể cả cài đặt của interface được tiêm vào).
- **`retention`**: lần theo hàm xóa tổng quát `Remove<T>(IRepository<T>)` tới từng bảng; nhận công tắc `Enabled` mặc định tắt và ghi "có job nhưng tắt mặc định"; nhận cấu hình `SoftDeletedDays`, `AuditIpDays`.
- **`snapshot` / `diff`**: ảnh chụp có thêm vùng hạ tầng, máy chủ thư và trạng thái lưu trữ từng bảng. `diff` báo khi thêm vùng ngoài lãnh thổ (phải cập nhật hồ sơ), khi có bảng mới chỉ xóa mềm, khi một bảng mất cơ chế xóa đã có.
- **.docx**: Mẫu 09 / 10 xuất thành bảng kẻ khung (cột số mục, hàng tiêu đề tô nền, bảng lồng) như bản gốc; đầu văn bản có đường kẻ dưới tên tổ chức, tiêu ngữ, tiêu đề, "Số" cùng hàng với ngày tháng; có khối chú thích. Cờ **`--final`** xuất bản nộp: ô trống thành dòng chấm, bỏ chữ do máy thêm.
- **Danh sách mã số thuế nhà cung cấp nước ngoài** có hạn kiểm lại 90 ngày (`danhSachPhu` trong `van-ban.json`); `law --status` hiện, `--fail-stale` thất bại khi quá hạn.

## 0.8.2 (11/12/2026)

- Xuất .docx: bảng chia cột theo độ dài nội dung thay vì chia đều, cột nhãn ngắn không còn chiếm chỗ cột nội dung dài.

## 0.8.1 (11/12/2026)

- Cột "Mã số thuế" của bảng bên xử lý / bên nhận tự điền: Google Asia Pacific Pte Ltd 9000000415, Microsoft Regional Sales Pte Ltd 9000000045, Meta Platforms Ireland Limited 9000000327 (Thông báo 357/TB-DNL ngày 19/11/2022); OpenAI, L.L.C. 9000002042, Amazon Web Services Inc. 9000001578 (danh sách tổng hợp tới 09/2025). Nhà cung cấp nước ngoài chưa đăng ký thuế ghi "Không có MST tại Việt Nam". Khai `benNhan.<id>.maSoThue` để ghi đè (mua qua đại lý trong nước thì MST là của đại lý).

## 0.8.0 (09/12/2026)

- **Lệnh `retention`** (bí danh `luu-tru`): với mỗi bảng có dữ liệu cá nhân, xếp vào một trong bốn mức: chỉ xóa mềm, không thấy xóa, xóa thật khi người dùng xóa, có job dọn theo thời hạn. Nhận xóa mềm qua lớp cha (`ISoftDeletedEntity`), `IsDeleted` / `DeletedAt`, `paranoid`, `@SQLDelete`; xóa thật qua repository, `DbSet`, `ExecuteDelete` viết nhiều dòng, `DELETE FROM`, Prisma / TypeORM / Sequelize / Django. Kèm cài đặt thời hạn lưu, chỗ tiếp nhận yêu cầu xóa của chủ thể. Căn cứ: Luật 91 Điều 14, NĐ 356 Điều 5 khoản 4, NĐ 330 Điều 39 và 44.
- Mẫu 10 mục 5 (lưu trữ) và 6 (xóa, hủy) kèm đoạn bằng chứng từ `retention`, ô chính sách vẫn để người khai viết.
- **Xuất .docx** cho `dpia` và `incident` (`--out tệp.docx`): A4, Times New Roman 13, lề theo NĐ 30/2020, số trang từ trang 2; mẫu thông báo có quốc hiệu, tiêu ngữ, kính gửi, khối ký lấy từ mẫu gốc; bỏ ghi chú soạn thảo; ô `[CẦN BỔ SUNG]` tô vàng; sơ đồ luồng thành bảng. Tự ghi zip, không cần gói ngoài. `--out tệp.md` ghi Markdown.
- `dpia --cover-letter`: thư thông báo (02a / 01a) nay đứng **trước** hồ sơ, đúng thứ tự khi nộp.

## 0.7.1 (09/12/2026)

- **Theo dõi văn bản mới.** `src/law/van-ban.json` ghi danh mục văn bản và lần tra văn bản mới gần nhất (hạn tra lại 30 ngày). `law --status` hiện danh mục và hạn; `law --status --fail-stale` trả mã 1 khi quá hạn; `law --sources` xuất JSON cho skill.
- Skill tra web văn bản mới khi quá hạn, trước khi soạn hồ sơ hay trả lời về luật; báo rõ văn bản kho chưa có, không dùng bài báo thay nguyên văn.
- Workflow `law-freshness`: ngày 1 hằng tháng, quá hạn thì mở issue nhắc.
- Sửa: `--status`, `--sources`, `--fail-stale` khai là cờ không nhận giá trị (trước đó `--status` nuốt tham số đứng sau).

## 0.7.0 (09/12/2026)

- **Nghị định 392/2026/NĐ-CP** (Công báo số 566): Điều 42–49 sửa NĐ 356 Điều 17, 18, 19, 20, 25, 26 từ 15/11/2026: nộp hồ sơ qua Bộ Công an, thẩm định 11 ngày làm việc, Công an tỉnh cùng thẩm định; không thay mẫu biểu; hồ sơ tiếp nhận trước 15/11/2026 vẫn theo NĐ 356.
- **Điều khoản đã sửa đổi:** `src/law/sua-doi.json` + `resolve()`. Trích khoản đã bị thay ⇒ dùng bản đang hiệu lực; mục gộp nhiều khoản bị sửa một phần ⇒ giữ mục, in kèm khoản mới.
- Kho đủ toàn văn Luật 91/2025/QH15 (39 điều) và NĐ 356/2025/NĐ-CP (42 điều).
- NĐ 330/2026/NĐ-CP: 52 điều (Chương I, phần dữ liệu cá nhân, thi hành); 40 điều mới được soát độc lập lần hai, khớp 40/40.

## 0.6.1 (08/12/2026)

- Skill gắn nhãn "chưa soát" theo từng mục (`kiemTra`), không theo cả văn bản.
- Mô tả marketplace; `claude plugin validate` sạch cảnh báo.

## 0.6.0 (08/12/2026)

- Lệnh, cờ, giá trị chuẩn tiếng Anh (`dpia`, `incident`, `collect`, `ai-trace`, `declare`; `--role processor`, `--type transfer`, `--fail-on update`…); tên tiếng Việt cũ vẫn chạy như bí danh.
- Kiểu in cho terminal (gọn, có màu, không bảng); Markdown khi chuyển hướng; ảnh demo `docs/demo.svg` dựng từ kết quả chạy thật.

## 0.5.0 (08/12/2026)

Bản công khai đầu tiên: `inventory`, `collect`, `flows`, `ai-trace`, `declare`, `dpia` (Mẫu 10 / 09), `check-doc`, `snapshot` / `diff`, `incident` (Mẫu 08), `scan`, `law`.
