# Lịch sử thay đổi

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
