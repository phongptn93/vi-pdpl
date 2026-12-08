# Hướng dẫn cho agent

- Mẫu phát hiện chỉ sửa ở `src/detectors.js`; trích dẫn pháp lý chỉ sửa ở `src/law/`. Không điền số điều, nguyên văn theo trí nhớ: phải có `nguon` (URL văn bản chính thức) và `doiChieu` (ngày).
- Mọi giá trị dữ liệu cá nhân tìm được phải qua `mask()` trước khi in. Test chặn việc in nguyên giá trị.
- Trước khi kết thúc thay đổi: `npm run check`. Văn bản tiếng Việt trong repo phải qua `vi-humanizer scan` mức "ít dấu hiệu".
- Tên lệnh / cờ / giá trị: chuẩn tiếng Anh, bí danh tiếng Việt không dấu — khai ở `src/cli-names.js`, không khai ở chỗ khác. Chữ in ra giữ tiếng Việt. Ký hiệu trên terminal chỉ dùng ký tự có trong phông đơn cách (`src/term.js` SYM), không emoji.
- Đổi kiểu in terminal ⇒ `npm run demo` để dựng lại `docs/demo.svg`.
