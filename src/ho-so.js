// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// Bản nháp báo cáo đánh giá tác động, điền sẵn phần máy biết từ snapshot.
//
// Khung mục = nguyên văn các điểm của NĐ 356 Điều 19 khoản 3 (xử lý) / Điều 18 khoản 3 (xuyên biên giới),
// lấy thẳng từ kho để không lệch chữ. Mẫu trình bày chính thức (Mẫu 09 / Mẫu 10) chưa có trong kho.
import { LAW, cite, current } from './law/index.js';
import { filled } from './khai-bao.js';

const LOAI = {
  'xu-ly': { key: 'ND356.dgtd-xu-ly.noi-dung-bao-cao', khoan: '3.', mau: 'Mẫu số 10', tieuDe: 'Báo cáo đánh giá tác động xử lý dữ liệu cá nhân' },
  'xuyen-bien-gioi': { key: 'ND356.xuyen-bien-gioi.noi-dung-bao-cao', khoan: '3.', mau: 'Mẫu số 09', tieuDe: 'Báo cáo đánh giá tác động chuyển dữ liệu cá nhân xuyên biên giới' },
};

/** Tách các điểm a), b)… của khoản bắt đầu bằng `khoan` trong nguyên văn. */
export function lawPoints(key, khoan) {
  const text = LAW[current(key)]?.nguyenVan ?? ''; // bản đang hiệu lực (đã áp văn bản sửa đổi)
  const start = text.indexOf(`\n${khoan} `) >= 0 ? text.indexOf(`\n${khoan} `) + 1 : text.indexOf(`${khoan} `);
  if (start < 0) return [];
  return text.slice(start).split('\n').slice(1)
    .filter((l) => /^[a-zđ]\) /.test(l))
    .map((l) => ({ diem: l.slice(0, l.indexOf(')')), noiDung: l.slice(l.indexOf(')') + 2) }));
}

const TODO = (s) => `> **[CẦN BỔ SUNG]** ${s}`;
const MUC = { 'nhay-cam': 'Nhạy cảm', 'co-ban': 'Cơ bản', 'xac-thuc': 'Bí mật xác thực' };

function dataTypes(snap) {
  const groups = new Map();
  for (const r of snap.inventory.filter((x) => !x.audit)) {
    const k = `${r.muc}|${r.loai}|${r.diem ?? ''}`;
    if (!groups.has(k)) groups.set(k, { ...r, tables: new Set() });
    groups.get(k).tables.add(`${r.table}`);
  }
  const order = { 'nhay-cam': 0, 'co-ban': 1, 'xac-thuc': 2 };
  const rows = [...groups.values()].sort((a, b) => order[a.muc] - order[b.muc] || b.tables.size - a.tables.size);
  return ['| Loại dữ liệu | Mức | Số bảng | Ví dụ bảng |', '|---|---|---|---|',
    ...rows.map((g) => `| ${g.loai} | ${MUC[g.muc]}${g.diem ? ` (NĐ 356 Đ4 k1 điểm ${g.diem})` : ''} | ${g.tables.size} | ${[...g.tables].slice(0, 4).join(', ')} |`)].join('\n');
}

/** Sơ đồ Mermaid: module → dịch vụ bên ngoài, tô theo xuyên biên giới. */
export function flowDiagram(snap, onlyAbroad = false) {
  const provs = snap.providers.filter((p) => p.xuyenBienGioi !== 'thap' && (!onlyAbroad || p.xuyenBienGioi !== 'khong'));
  const id = (s) => s.replace(/[^A-Za-z0-9]/g, '_');
  const lines = ['```mermaid', 'flowchart LR'];
  const modules = [...new Set(provs.flatMap((p) => p.modules))].sort();
  lines.push('  subgraph VN["Hệ thống (lưu trữ tại Việt Nam — cần xác nhận)"]');
  for (const m of modules) lines.push(`    ${id(m)}["${m}"]`);
  lines.push('  end');
  for (const p of provs) {
    lines.push(`  ${id(p.id)}["${p.ten}<br/>${p.quocGia}"]`);
    for (const m of p.modules) lines.push(`  ${id(m)} --> ${id(p.id)}`);
  }
  lines.push('  classDef abroad fill:#fde2e1,stroke:#c0392b;', '  classDef region fill:#fff4d6,stroke:#b9770e;', '  classDef domestic fill:#e3f4e8,stroke:#1e8449;');
  const cls = { co: 'abroad', 'tuy-vung': 'region', khong: 'domestic' };
  for (const [k, c] of Object.entries(cls)) {
    const ids = provs.filter((p) => p.xuyenBienGioi === k).map((p) => id(p.id));
    if (ids.length) lines.push(`  class ${ids.join(',')} ${c};`);
  }
  lines.push('```');
  return lines.join('\n');
}

function securityEvidence(snap) {
  const secrets = snap.inventory.filter((r) => r.muc === 'xac-thuc');
  const protectedCols = secrets.filter((r) => /(hash|salt|cipher|encrypt|sealed)/i.test(r.column));
  const plainNamed = secrets.filter((r) => !/(hash|salt|cipher|encrypt|sealed)/i.test(r.column));
  const out = [`Máy ghi nhận từ tên cột (chưa kiểm cách cài đặt):`,
    `- ${protectedCols.length}/${secrets.length} cột bí mật xác thực có tên cho thấy lưu dạng băm / mã hoá (${protectedCols.slice(0, 4).map((r) => `${r.table}.${r.column}`).join(', ')}…).`];
  if (plainNamed.length) out.push(`- ${plainNamed.length} cột tên không cho thấy băm / mã hoá — cần xác nhận: ${plainNamed.slice(0, 6).map((r) => `${r.table}.${r.column}`).join(', ')}.`);
  const sens = snap.inventory.filter((r) => r.muc === 'nhay-cam');
  if (sens.length) out.push(`- Có ${sens.length} cột dữ liệu nhạy cảm ⇒ phải có phân quyền giới hạn truy cập, quy trình xử lý, biện pháp bảo mật (${cite('ND356.nhay-cam.danh-muc')}, khoản 2).`);
  return out.join('\n');
}

function abroadTable(snap, kb) {
  const ps = snap.providers.filter((p) => p.xuyenBienGioi === 'co' || p.xuyenBienGioi === 'tuy-vung');
  const cell = (v) => (filled(v) ? String(v).replace(/\|/g, '/').replace(/\n/g, '<br>') : '**[CẦN BỔ SUNG]**');
  return ['| Bên nhận | Nơi xử lý | Dùng ở | Dữ liệu gửi đi | Mục đích |', '|---|---|---|---|---|',
    ...ps.map((p) => {
      const b = kb?.benNhan?.[p.id] ?? {};
      const vung = filled(b.vungXuLy) ? b.vungXuLy : `${p.quocGia}${p.xuyenBienGioi === 'tuy-vung' ? ' **[xác nhận vùng]**' : ''}`;
      return `| ${p.ten} | ${vung} | ${p.modules.join(', ')} | ${cell(b.duLieuGuiDi)} | ${cell(b.mucDich)} |`;
    })].join('\n');
}

/** Giá trị khai báo nếu đã điền, ngược lại ô [CẦN BỔ SUNG] kèm gợi ý. */
const kv = (v, hint) => (filled(v) ? String(v) : TODO(hint));

function orgBlock(kb, toChuc) {
  const o = kb?.toChuc ?? {};
  const ten = o.ten || toChuc;
  if (!filled(o) && !toChuc) return null;
  const rows = [['Tên tổ chức', ten], ['Tên viết tắt', o.tenVietTat], ['Mã số thuế', o.maSoThue], ['Địa chỉ', o.diaChi], ['Điện thoại', o.dienThoai], ['Email', o.email], ['Website', o.website], ['Lĩnh vực có xử lý dữ liệu cá nhân', o.linhVuc]];
  return ['| Mục | Nội dung |', '|---|---|', ...rows.map(([k, v]) => `| ${k} | ${filled(v) ? v : '**[CẦN BỔ SUNG]**'} |`)].join('\n');
}

function purposeBlock(kb) {
  const rows = (kb?.mucDich ?? []).filter(filled);
  if (!rows.length) return TODO('Mục đích xử lý của từng nhóm dữ liệu và lý do cần (luận giải) — khai ở `mucDich` trong khai-bao.json.');
  return ['| Nhóm dữ liệu | Mục đích | Cơ sở xử lý |', '|---|---|---|', ...rows.map((m) => `| ${m.nhomDuLieu || '—'} | ${m.mucDich || '**[CẦN BỔ SUNG]**'} | ${m.coSoXuLy || '**[CẦN BỔ SUNG]**'} |`)].join('\n');
}

/** Nội dung máy điền được cho từng điểm; phần người biết lấy từ khai báo (kb), thiếu thì [CẦN BỔ SUNG]. */
function fill(loai, diem, snap, opts) {
  const kb = opts.khaiBao;
  if (diem === 'a') {
    const org = orgBlock(kb, opts.toChuc);
    const roles = filled(kb?.vaiTro) ? `\n\nVai trò: ${kb.vaiTro.join(', ')}.` : '';
    const subj = (kb?.chuThe ?? []).filter(filled);
    const subjects = subj.length ? `\n\n| Đối tượng chủ thể dữ liệu | Số lượng |\n|---|---|\n${subj.map((s) => `| ${s.doiTuong} | ${s.soLuong || '**[CẦN BỔ SUNG]**'} |`).join('\n')}` : '';
    const hint = loai === 'xu-ly'
      ? 'Tên, địa chỉ, liên lạc của từng bên. Với SaaS: khách hàng thường là bên kiểm soát, đơn vị cung cấp phần mềm là bên xử lý — ghi theo hợp đồng.'
      : 'Thông tin bên chuyển; thông tin từng bên nhận ở bảng mục c.';
    return (org ?? TODO(hint)) + roles + subjects;
  }
  if (diem === 'b') {
    const n = kb?.nhanSuBaoVe;
    if (!filled(n)) return TODO(`Bộ phận / nhân sự bảo vệ dữ liệu cá nhân (${cite('L91.luc-luong.k2-chi-dinh-nhan-su')}).`);
    return ['| Mục | Nội dung |', '|---|---|', ...[['Bộ phận', n.boPhan], ['Người phụ trách', n.nguoiPhuTrach], ['Chức vụ', n.chucVu], ['Điện thoại', n.dienThoai], ['Email', n.email], ['Văn bản chỉ định', n.quyetDinh]]
      .map(([k, v]) => `| ${k} | ${filled(v) ? v : '**[CẦN BỔ SUNG]**'} |`)].join('\n');
  }
  if (diem === 'c') {
    const parts = [`**Loại dữ liệu cá nhân** (máy lập từ ${snap.inventory.filter((r) => !r.audit).length} cột trong mã nguồn; người phụ trách xác nhận):\n\n${dataTypes(snap)}`,
      `**Sơ đồ luồng dữ liệu ra dịch vụ bên ngoài:**\n\n${flowDiagram(snap, loai === 'xuyen-bien-gioi')}`];
    if (loai === 'xuyen-bien-gioi') parts.push(`**Các bên nhận ở nước ngoài / tuỳ vùng:**\n\n${abroadTable(snap, kb)}`);
    parts.push(`**Mục đích:**\n\n${purposeBlock(kb)}`);
    return parts.join('\n\n');
  }
  if (diem === 'd') {
    return [`**Sự đồng ý:** ${kv(kb?.dongY, `Cách xin và lưu bằng chứng sự đồng ý (${cite('ND356.dong-y.phuong-thuc')}). Trường hợp không cần đồng ý: ${cite('L91.khong-can-dong-y.k1')}.`)}`,
      `**Lưu trữ, xoá, huỷ:** ${kv(kb?.luuTru, 'Thời hạn lưu và cách xoá / huỷ từng nhóm dữ liệu.')}`].join('\n\n');
  }
  if (diem === 'đ') return `${securityEvidence(snap)}\n\n${kv(kb?.bienPhap, 'Phương án an toàn tổng thể: mã hoá khi lưu / khi truyền, phân quyền, sao lưu, giám sát, tiêu chuẩn áp dụng (ISO 27001, TCVN…), sơ đồ thiết kế hệ thống.')}`;
  if (loai === 'xuyen-bien-gioi' && diem === 'e') return recipientDetail(snap, kb, 'Sơ đồ và tính năng hệ thống của từng bên nhận sau khi tiếp nhận (vùng lưu trữ, thời gian giữ dữ liệu, có dùng để huấn luyện mô hình không).');
  if (loai === 'xuyen-bien-gioi' && diem === 'g') return TODO('Bên nhận có chuyển tiếp cho bên thứ ba không (nhà thầu phụ của nhà cung cấp), quy trình kiểm soát.');
  if ((loai === 'xu-ly' && diem === 'g') || (loai === 'xuyen-bien-gioi' && diem === 'i')) return kv(kb?.ruiRo, 'Mức độ ảnh hưởng, rủi ro, hậu quả có thể xảy ra và biện pháp giảm thiểu.');
  return kv(kb?.tuDanhGia, 'Kết quả tự đánh giá tuân thủ; có thể dùng bảng thay đổi từ `vi-pdpl diff` làm bằng chứng theo dõi.');
}

function recipientDetail(snap, kb, hint) {
  const ps = snap.providers.filter((p) => p.xuyenBienGioi === 'co' || p.xuyenBienGioi === 'tuy-vung');
  const anyFilled = ps.some((p) => filled(kb?.benNhan?.[p.id]?.thoiGianLuuTaiBenNhan) || filled(kb?.benNhan?.[p.id]?.dungDeHuanLuyen));
  if (!anyFilled) return TODO(hint);
  return ['| Bên nhận | Vùng xử lý | Thời gian lưu tại bên nhận | Dùng để huấn luyện mô hình |', '|---|---|---|---|',
    ...ps.map((p) => { const b = kb?.benNhan?.[p.id] ?? {}; return `| ${p.ten} | ${b.vungXuLy || p.quocGia} | ${b.thoiGianLuuTaiBenNhan || '**[CẦN BỔ SUNG]**'} | ${b.dungDeHuanLuyen || '**[CẦN BỔ SUNG]**'} |`; })].join('\n');
}

export function buildHoSo(snap, { loai = 'xu-ly', toChuc = '', khaiBao = null, ngay = new Date().toISOString().slice(0, 10) } = {}) {
  const L = LOAI[loai];
  if (!L) throw new Error(`Loại hồ sơ không hợp lệ: ${loai} (xu-ly | xuyen-bien-gioi)`);
  const points = lawPoints(L.key, L.khoan);
  const out = [
    `# BẢN NHÁP — ${L.tieuDe}`,
    '',
    `> Sinh bởi vi-pdpl ngày ${ngay}. Tiêu đề mỗi mục là nguyên văn điểm tương ứng của ${cite(L.key)}. Trình bày chính thức theo **${L.mau}** Phụ lục NĐ 356 — đối chiếu mẫu trước khi nộp.`,
    '> Công cụ hỗ trợ, không phải tư vấn pháp lý. Phần máy điền chỉ dựa trên mã nguồn; mọi ô **[CẦN BỔ SUNG]** do người phụ trách viết.',
    '',
  ];
  for (const p of points) {
    out.push(`## ${p.diem}) ${p.noiDung.replace(/;$|\.$/, '')}`, '', fill(loai, p.diem, snap, { toChuc, khaiBao }), '');
  }
  const todo = out.join('\n').split('[CẦN BỔ SUNG]').length - 1;
  out.push('---', `Còn **${todo}** chỗ cần bổ sung. Nộp kèm: hợp đồng / thoả thuận xử lý dữ liệu, chính sách và quy trình bảo vệ dữ liệu (khoản 2 của ${cite(L.key).replace(/, khoản.*$/, '')}).`);
  return out.join('\n');
}
