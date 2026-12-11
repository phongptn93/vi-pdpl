// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// Dựng báo cáo tổng hợp (`audit`) thành Markdown. Tách khỏi audit.js để phân tích và trình bày không dính vào nhau.

const MUC = { cao: 'Cao', 'trung-binh': 'Trung bình', thap: 'Thấp' };

/**
 * @param {object} r kết quả của audit()
 * @param {{ cite: (key: string) => string, disclaimer: string, footer: string }} deps
 */
export function auditMarkdown(r, { cite, disclaimer, footer }) {
  const t = r.tomTat;
  const phat = (v) => (v.phat.length ? v.phat.map((p) => `${p.min}–${p.max} triệu`).join(' / ') : '—');
  const lines = [`# Rà soát tổng hợp dữ liệu cá nhân — ${r.root}`, '', disclaimer, '', '## Tóm tắt', ''];

  lines.push(`- Dữ liệu cá nhân: **${t.bang} bảng, ${t.cot} cột** (${t.cotNhayCam} cột nhạy cảm).`);
  lines.push(`- Dịch vụ ở nước ngoài: **${t.dichVuNuocNgoai}**; phụ thuộc vùng triển khai: ${t.dichVuTuyVung}.${t.vungHaTang.length ? ` Hạ tầng đặt tại: ${t.vungHaTang.join(', ')}.` : ''}`);
  lines.push(`- Gọi AI: ${t.diemGoiAi} điểm; ${t.coCheDuLieuCaNhan ? 'có bước che dữ liệu cá nhân' : '**không thấy bước che dữ liệu cá nhân**'}.`);
  lines.push(`- Lưu trữ: ${t.luuTru.chiXoaMem} bảng chỉ xóa mềm, ${t.luuTru.chuaThayXoa} bảng không thấy xóa, ${t.luuTru.coDonTheoHan} bảng có job dọn${t.luuTru.donTatMacDinh ? ` (${t.luuTru.donTatMacDinh} tắt mặc định)` : ''}.`);
  if (t.manHinhThuThap !== undefined) lines.push(`- Giao diện: ${t.manHinhThuThap} màn hình, ${t.diemThuThap} điểm thu thập.`);

  lines.push('', `## Việc cần làm (${r.viec.length})`, '');
  if (!r.viec.length) {
    lines.push('Không thấy việc nào theo các kiểm tra hiện có. Điều đó chưa phải kết luận đã tuân thủ: xem mục cuối.', '');
  } else {
    lines.push('| # | Mức | Vấn đề | Bằng chứng | Mức phạt tham chiếu (tổ chức) |', '|---|---|---|---|---|');
    r.viec.forEach((v, i) => lines.push(`| ${i + 1} | ${MUC[v.muc]} | ${v.tieuDe} | ${v.bangChung.replace(/\|/g, '/')} | ${phat(v)} |`));
    lines.push('');
    r.viec.forEach((v, i) => {
      lines.push(`### ${i + 1}. ${v.tieuDe} (${MUC[v.muc]})`, '', `**Bằng chứng:** ${v.bangChung}`, '', '**Việc cần làm:**');
      for (const x of v.viecCanLam) lines.push(`- ${x}`);
      if (v.phat.length) {
        lines.push('', '**Mức phạt tham chiếu:**');
        for (const p of v.phat) lines.push(`- ${p.hanhVi}: ${p.min}–${p.max} triệu đồng (${p.khoan}, ${cite(p.canCu).split(',')[0]})`);
        if (v.tran) lines.push(`- Trần: ${v.tran.moTa} (${cite(v.tran.canCu)})`);
      }
      if (v.canCu.length) lines.push('', `**Căn cứ:** ${v.canCu.map(cite).join('; ')}`);
      lines.push('');
    });
  }

  if (r.hoSo.length) {
    lines.push('## Hồ sơ phải làm', '', '| Mẫu | Hồ sơ | Hạn nộp | Lệnh |', '|---|---|---|---|');
    for (const h of r.hoSo) lines.push(`| ${h.mau} | ${h.ten} | ${h.hanNgay} ngày kể từ ngày bắt đầu | \`vi-pdpl ${h.lenh}\` |`);
    lines.push('');
  }

  lines.push('## Điều công cụ không thấy', '');
  for (const x of r.khongThay) lines.push(`- ${x}`);
  lines.push('', '> Mức phạt chép từ NĐ 330/2026/NĐ-CP, áp cho tổ chức (cá nhân bằng một nửa, Điều 7). Đây là mức khi cơ quan có thẩm quyền xác định hành vi là vi phạm, không phải kết luận vi phạm. Phạt theo % doanh thu chỉ xuất hiện khi chuyển dữ liệu ra nước ngoài mà vừa thiếu hồ sơ vừa xảy ra lộ, mất (NĐ 330 Điều 56 khoản 3). Nguyên tắc cộng dồn khi có nhiều hành vi chưa có trong kho: hỏi pháp chế.', '');
  return `${lines.join('\n')}\n${footer}`;
}
