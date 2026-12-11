# Lịch sử thay đổi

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
