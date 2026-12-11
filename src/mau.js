// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// In hồ sơ theo ĐÚNG bố cục Mẫu 09 / Mẫu 10 Phụ lục NĐ 356 (src/law/mau/*.json, nhãn nguyên văn Công báo).
// Máy điền: thông tin tổ chức (khai báo), ô tích loại dữ liệu 3.1 / 3.2 (mã nguồn, kèm bằng chứng),
// luồng dữ liệu, bên xử lý / bên nhận (Phần B). Còn lại: [CẦN BỔ SUNG] + hướng dẫn nguyên văn của mẫu.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { filled } from './khai-bao.js';
import { flowDiagram } from './ho-so.js';
import { AMENDMENTS } from './law/index.js';
import { retentionEvidence } from './retention.js';
import { PHAP_NHAN_VN } from './providers.js';
import { regionFor } from './hosting.js';

const DIR = join(dirname(fileURLToPath(import.meta.url)), 'law', 'mau');
/**
 * Nạp mẫu biểu đang hiệu lực: nếu văn bản sửa đổi thay mẫu (sua-doi.json: cu "mau:03a" → moi "mau392:03a")
 * và đã tới ngày hiệu lực thì dùng mẫu mới `ND392-mau-03a.json`.
 */
export function loadMau(so, ngay = new Date()) {
  const day = ngay.toISOString().slice(0, 10);
  const rep = AMENDMENTS.find((a) => a.cu === `mau:${so}` && a.moi && (!a.hieuLucTu || a.hieuLucTu <= day));
  if (rep) {
    const [, nd, s] = /^mau(\d+):(.+)$/.exec(rep.moi) ?? [];
    const f = join(DIR, `ND${nd}-mau-${s}.json`);
    if (nd && existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'));
  }
  return JSON.parse(readFileSync(join(DIR, `ND356-mau-${so}.json`), 'utf8'));
}

const TODO = '**[CẦN BỔ SUNG]**';
const ON = '☑';
const OFF = '☐';

// ── Ô tích 3.1 (Điều 3) và 3.2 (Điều 4 khoản 1) từ kết quả inventory ─────────────────────────────

const OTHER = 'Các thông tin khác gắn liền';
/** Lựa chọn 3.1 (đầu câu) cho một cột dữ liệu cơ bản. */
export function basicOption(r) {
  const c = r.column.toLowerCase();
  switch (r.loai) {
    case 'Họ tên': return 'Họ, chữ đệm và tên khai sinh';
    case 'Liên lạc (điện thoại)': return 'Số điện thoại';
    case 'Địa chỉ': return 'Địa chỉ liên hệ';
    case 'Ngày sinh': return 'Ngày, tháng, năm sinh';
    case 'Giới tính': return 'Giới tính';
    case 'Ảnh chân dung': return 'Hình ảnh của cá nhân';
    case 'Tên đăng nhập': return 'Thông tin về tài khoản số của cá nhân';
    case 'Quốc tịch, tình trạng hôn nhân': return /marital|honnhan|hon_nhan/.test(c) ? 'Tình trạng hôn nhân' : 'Quốc tịch';
    default:
      if (r.loai.startsWith('Số định danh')) return /passport|hochieu/.test(c) ? 'Số hộ chiếu' : 'Số định danh cá nhân';
      return OTHER; // email, IP, mã nhân viên, người thao tác…
  }
}

/** Lựa chọn 3.2 (đầu câu) cho một điểm của NĐ 356 Điều 4 khoản 1. */
const SENSITIVE_OPTION = {
  a: ['Dữ liệu tiết lộ nguồn gốc chủng tộc'], b: ['Quan điểm chính trị', 'Quan điểm tôn giáo'], c: ['Thông tin về đời sống riêng tư'],
  d: ['Tình trạng sức khỏe'], đ: ['Dữ liệu sinh trắc học'], e: ['Dữ liệu tiết lộ đời sống tình dục'], g: ['Dữ liệu về tội phạm'],
  h: ['Vị trí của cá nhân'], i: ['Hình ảnh thẻ căn cước'], k: ['Thông tin thẻ ngân hàng'], l: ['Dữ liệu theo dõi hành vi'], m: ['Dữ liệu cá nhân khác được pháp luật'],
};

function evidence(snap) {
  const basic = new Map();
  const sensitive = new Map();
  // Cột tin cậy cao lên trước để bằng chứng đầu tiên người đọc thấy là chắc chắn nhất.
  const rank = { cao: 0, 'trung-binh': 1, thap: 2 };
  const rows = [...snap.inventory].sort((a, b) => (rank[a.tinCay] ?? 0) - (rank[b.tinCay] ?? 0) || (a.audit ? 1 : 0) - (b.audit ? 1 : 0));
  for (const r of rows) {
    if (r.muc === 'xac-thuc') continue;
    const target = r.muc === 'nhay-cam' ? sensitive : basic;
    const opts = r.muc === 'nhay-cam' ? SENSITIVE_OPTION[r.diem] ?? [] : [basicOption(r)];
    for (const o of opts) {
      if (!target.has(o)) target.set(o, new Set());
      target.get(o).add(`${r.table}.${r.column}`);
    }
  }
  return { basic, sensitive };
}

function tickList(options, ev) {
  const seen = new Set();
  let count = 0;
  const lines = options.map((o) => {
    const key = [...ev.keys()].find((k) => o.startsWith(k));
    const dup = seen.has(o);
    seen.add(o);
    if (key && !dup) {
      count++;
      const cols = [...ev.get(key)];
      return `- ${ON} ${o} — *từ mã nguồn: ${cols.slice(0, 4).join(', ')}${cols.length > 4 ? `, … (${cols.length} cột)` : ''}*`;
    }
    return `- ${OFF} ${o}${dup ? ' *(ô in lặp trong mẫu gốc)*' : ''}`;
  });
  return { text: lines.join('\n'), count };
}

// ── Điền từng trường ───────────────────────────────────────────────────────────────────────────────

const ORG_FIELDS = [
  [/^Tên tổ chức\/cá nhân \(tiếng Việt\)/, 'ten'], [/^Tên tổ chức\/cá nhân \(viết tắt\)/, 'tenVietTat'], [/^Mã số thuế/, 'maSoThue'],
  [/^Địa chỉ \(trụ sở/, 'diaChi'], [/^Điện thoại:/, 'dienThoai'], [/^Email:/, 'email'], [/^Webs(tie|ite)/, 'website'], [/^Lĩnh vực kinh doanh/, 'linhVuc'],
];
const DPO_FIELDS = { 'Tên Bộ phận:': 'boPhan', 'Điện thoại Bộ phận:': 'dienThoai', 'Email Bộ phận:': 'email', 'Chức vụ:': 'chucVu' };

const val = (v) => (filled(v) ? String(v) : TODO);
const hint = (f) => (f.huongDan ? `\n  *${f.huongDan}*` : '');
/** Chính sách do người khai viết; bằng chứng từ mã nguồn (lệnh retention) đi kèm phía dưới, không thay chính sách. */
const withEvidence = (policy, ev) => (ev ? `${policy}\n\n${ev}` : policy);

/**
 * Ô "Mã số thuế" của bên xử lý / bên nhận: khai tay thắng; rồi pháp nhân đã đăng ký thuế tại Việt Nam (PHAP_NHAN_VN);
 * nhà cung cấp nước ngoài chưa đăng ký ⇒ ghi rõ là không có MST Việt Nam; còn lại để trống.
 */
function taxCell(p, kb) {
  const own = kb?.benNhan?.[p.id]?.maSoThue;
  if (filled(own)) return String(own);
  const pn = PHAP_NHAN_VN[p.id];
  if (pn) return `${pn.mst} (${pn.ten}) — đối chiếu pháp nhân trên hóa đơn`;
  if (p.xuyenBienGioi === 'co') return 'Không có MST tại Việt Nam (tổ chức nước ngoài chưa đăng ký thuế theo Thông tư 80/2021/TT-BTC)';
  return TODO;
}

/** Vùng xử lý của bên nhận: khai tay thắng; rồi vùng đọc từ cấu hình triển khai (ghi rõ nguồn, cần xác nhận); còn lại nơi đặt trụ sở theo công bố chung. */
function hostedRegion(p, snap) {
  const found = regionFor(p.id, snap?.hosting);
  return found ? `${found} — theo cấu hình triển khai, cần xác nhận` : p.quocGia;
}

function recipients(snap, onlyAbroad) {
  return snap.providers.filter((p) => p.xuyenBienGioi !== 'thap' && (!onlyAbroad || p.xuyenBienGioi === 'co' || p.xuyenBienGioi === 'tuy-vung'));
}

function securityLines(snap) {
  const secrets = snap.inventory.filter((r) => r.muc === 'xac-thuc');
  const hashed = secrets.filter((r) => /(hash|salt|cipher|encrypt|sealed)/i.test(r.column));
  const out = [`*Máy ghi nhận từ tên cột (chưa kiểm cách cài đặt):* ${hashed.length}/${secrets.length} cột bí mật xác thực có tên cho thấy lưu dạng băm / mã hoá.`];
  const sens = snap.inventory.filter((r) => r.muc === 'nhay-cam');
  if (sens.length) out.push(`Có ${sens.length} cột dữ liệu nhạy cảm — cần nêu phân quyền giới hạn truy cập, quy trình xử lý, biện pháp bảo mật (NĐ 356 Điều 4 khoản 2).`);
  return out.join(' ');
}

/** Điểm thu thập trên giao diện (khi snapshot có `thuThap`): đầu luồng xử lý. */
function collectionBlock(snap) {
  if (!snap.thuThap?.length) return '';
  const byLoai = new Map();
  for (const r of snap.thuThap) (byLoai.get(r.loai) ?? byLoai.set(r.loai, new Set()).get(r.loai)).add(r.screen);
  const rows = [...byLoai].sort((a, b) => b[1].size - a[1].size)
    .map(([loai, screens]) => `| ${loai} | ${screens.size} | ${[...screens].slice(0, 4).join(', ')}${screens.size > 4 ? ', …' : ''} |`);
  return `*Thu thập trên giao diện (máy đọc từ mã giao diện):*\n\n| Loại | Số màn | Ví dụ màn hình |\n|---|---|---|\n${rows.join('\n')}\n\n`;
}

function recipientTable(snap, kb, onlyAbroad) {
  const ps = recipients(snap, onlyAbroad);
  return ['| Bên | Nơi xử lý | Dữ liệu gửi đi | Thời gian lưu tại bên nhận | Dùng để huấn luyện |', '|---|---|---|---|---|',
    ...ps.map((p) => { const b = kb?.benNhan?.[p.id] ?? {}; return `| ${p.ten} | ${filled(b.vungXuLy) ? b.vungXuLy : hostedRegion(p, snap)} | ${val(b.duLieuGuiDi).replace(/\|/g, '/')} | ${val(b.thoiGianLuuTaiBenNhan)} | ${val(b.dungDeHuanLuyen)} |`; })].join('\n');
}

function yesNo(options, yes) {
  if (yes === undefined || yes === null || yes === '') return `${options.map((o) => `${OFF} ${o}`).join('   ')} ${TODO}`;
  return options.map((o) => `${(yes ? /^Có/ : /^Không/).test(o) ? ON : OFF} ${o}`).join('   ');
}

function renderField(f, ctx, depth) {
  const { snap, kb, mau } = ctx;
  const indent = '  '.repeat(depth);
  const label = `${f.so ? `**${f.so}** ` : ''}${f.nhan ?? ''}`.trim();
  const t = f.nhan ?? '';
  const org = kb?.toChuc ?? {};

  if (f.kieu === 'nhom') {
    const head = label ? `${indent}- ${label}${hint(f)}` : '';
    return [head, ...(f.con ?? []).map((c) => renderField(c, ctx, depth + (label ? 1 : 0)))].filter(Boolean).join('\n');
  }
  if (f.kieu === 'text') {
    if (/^Tổng số loại dữ liệu cá nhân cơ bản/.test(t)) return `${indent}- ${label} **${ctx.counts.basic}**`;
    if (/^Tổng số loại dữ liệu cá nhân nhạy cảm/.test(t)) return `${indent}- ${label} **${ctx.counts.sensitive}**`;
    if (f.dong) {
      const kv = f.dong.map((row) => row.map((cell) => {
        const key = DPO_FIELDS[cell] ?? (/^Tên người đứng đầu/.test(cell) ? 'nguoiPhuTrach' : null);
        const isDpo = /nội bộ/.test(t);
        return isDpo && key ? `${cell} ${val(kb?.nhanSuBaoVe?.[key])}` : `${cell} ${isDpo ? TODO : '…'}`;
      }).join(' · '));
      return `${indent}- ${label}${hint(f)}\n${kv.map((l) => `${indent}  - ${l}`).join('\n')}`;
    }
    const of = ORG_FIELDS.find(([re]) => re.test(t));
    return `${indent}- ${label} ${of ? val(org[of[1]]) : TODO}${hint(f)}`;
  }
  if (f.kieu === 'tich') {
    let on = null;
    const roles = (kb?.vaiTro ?? []).join(' ').toLowerCase();
    if (mau === '10' && roles) {
      if (/^Bên kiểm soát/.test(t)) on = /kiểm soát/.test(roles);
      else if (/^Bên xử lý/.test(t)) on = /(^|[^a-zà-ỹ])xử lý/.test(roles.replace(/kiểm soát và xử lý/g, ''));
      else if (/^Bên thứ ba/.test(t)) on = /thứ ba/.test(roles);
    }
    const subj = on ? (kb?.chuThe ?? []).filter(filled).map((s) => `${indent}  - Tên đối tượng chủ thể dữ liệu cá nhân: ${s.doiTuong} · Số lượng: ${val(s.soLuong)}`) : [];
    return [`${indent}- ${on ? ON : OFF} ${label}${on === null ? ` ${TODO}` : ''}${hint(f)}`, ...subj].join('\n');
  }
  if (f.kieu === 'danh-sach-tich') {
    if (/^Dữ liệu cá nhân cơ bản/.test(t)) return `${indent}- ${label}${hint(f)}\n${ctx.basicList.text.replace(/^/gm, `${indent}  `)}`;
    if (/^Dữ liệu cá nhân nhạy cảm/.test(t)) return `${indent}- ${label}${hint(f)}\n${ctx.sensitiveList.text.replace(/^/gm, `${indent}  `)}`;
    if (/^Chuyển dữ liệu cá nhân xuyên biên giới/.test(t)) {
      const abroad = snap.providers.some((p) => p.xuyenBienGioi === 'co');
      return `${indent}- ${label} ${yesNo(f.luaChon, abroad ? true : null)}${abroad ? ' — *mã nguồn gửi dữ liệu tới dịch vụ ở nước ngoài, xem hồ sơ Mẫu 09*' : ''}`;
    }
    const yn = f.luaChon.length === 2 && /^Có/.test(f.luaChon[0]);
    if (yn) {
      const key = /có thu phí/.test(t) ? 'chuyenGiaoThuPhi' : /^Chuyển giao/.test(t) ? 'chuyenGiao' : /sàn dữ liệu/.test(t) ? 'sanDuLieu' : /Kinh doanh dịch vụ/.test(t) ? 'kinhDoanhDichVu' : null;
      return `${indent}- ${label} ${yesNo(f.luaChon, key ? kb?.[key] : null)}`;
    }
    const chosen = kb?.dichVuXuLy ?? [];
    return `${indent}- ${label}${hint(f)}\n${f.luaChon.map((o) => `${indent}  - ${chosen.some((c) => o.startsWith(c)) ? ON : OFF} ${o}`).join('\n')}`;
  }
  if (f.kieu === 'doan') {
    let body = null;
    if (/^Luồng chuyển dữ liệu cá nhân xuyên biên giới/.test(t)) body = `${flowDiagram(snap, true)}\n\n${recipientTable(snap, kb, true)}`;
    else if (/^Sự đồng ý/.test(t)) body = val(kb?.dongY);
    else if (/lưu trữ dữ liệu cá nhân$/.test(t)) body = withEvidence(val(kb?.luuTru), retentionEvidence(ctx.retention, 'luu-tru'));
    else if (/xóa, hủy/.test(t)) body = withEvidence(val(kb?.xoaHuy ?? kb?.luuTru), retentionEvidence(ctx.retention, 'xoa-huy'));
    else if (/^Cách thức xử lý và lưu trữ dữ liệu của Bên nhận/.test(t)) body = 'Xem bảng bên nhận ở mục II.2 (vùng xử lý, thời gian lưu, có dùng để huấn luyện không).';
    else if (/^Phương án bảo đảm an toàn dữ liệu cá nhân của Bên nhận/.test(t)) body = `Theo cam kết / tài liệu bảo mật của từng bên nhận ở mục II.2 — ${TODO} đính kèm tài liệu của nhà cung cấp.`;
    else if (/^Phương án bảo đảm an toàn dữ liệu cá nhân$/.test(t)) body = `${val(kb?.bienPhap)}\n\n${securityLines(snap)}`;
    else if (/^Biện pháp bảo vệ dữ liệu cá nhân$/.test(t)) body = securityLines(snap);
    else if (/^Đánh giá tuân thủ/.test(t)) body = val(kb?.tuDanhGia);
    else if (ctx.flowRole && /^Bên (kiểm soát|xử lý|thứ ba)/.test(t)) {
      body = /^Bên xử lý/.test(t) && mau === '10'
        ? `${collectionBlock(snap)}${flowDiagram(snap, false)}\n\nMục đích: ${(kb?.mucDich ?? []).filter(filled).map((m) => `${m.nhomDuLieu}: ${m.mucDich} (${m.coSoXuLy || 'cơ sở: [CẦN BỔ SUNG]'})`).join('; ') || TODO}`
        : TODO;
    }
    const b = body ?? TODO;
    const sep = /^(\||```)/m.test(b) ? '\n\n' : '\n'; // bảng / sơ đồ cần dòng trống phía trước
    return `${indent}- ${label}${hint(f)}${sep}${indent}  ${b.replace(/\n/g, `\n${indent}  `)}`;
  }
  if (f.kieu === 'bang') {
    const cols = f.cot ?? [];
    // Dòng trống trước bảng: thiếu thì Markdown không nhận ra bảng nằm sau một dòng danh sách.
    const head = `${label ? `${indent}- ${label}${hint(f)}\n\n` : ''}${indent}| ${cols.join(' | ')} |\n${indent}|${cols.map(() => '---').join('|')}|`;
    let rows = [`| ${cols.map(() => '').join(' | ')} |`];
    if (ctx.partyTable) {
      const ps = ctx.partyTable === 'abroad' ? recipients(snap, true) : ctx.partyTable === 'processors' ? recipients(snap, false) : [];
      if (ps.length) {
        rows = ps.map((p, i) => cols.map((c) => {
          if (/^S?TT$/.test(c)) return String(i + 1);
          if (/^Tên tổ chức/.test(c)) return `${p.ten} (${p.quocGia})`;
          if (/^Mã số thuế/.test(c)) return taxCell(p, kb);
          if (/^Hợp đồng/.test(c)) return val(kb?.benNhan?.[p.id]?.hopDong);
          if (/^Dịch vụ hợp tác/.test(c)) return `${p.nhom} — dùng ở ${p.modules.join(', ')}`;
          if (/^Ghi chú/.test(c)) return filled(kb?.benNhan?.[p.id]?.duLieuGuiDi) ? 'Dữ liệu gửi đi: xem mục luồng dữ liệu' : TODO;
          return TODO;
        })).map((r) => `| ${r.join(' | ')} |`);
      }
    }
    return `${head}\n${rows.map((r) => indent + r).join('\n')}`;
  }
  if (f.kieu === 'ky') return `${indent}- ${label} …`;
  return `${indent}- ${label}`;
}

/**
 * @param {'09'|'10'} so
 */
export function renderMau(so, snap, kb, { ngay = new Date().toISOString().slice(0, 10), retention = null } = {}) {
  const form = loadMau(so);
  const ev = evidence(snap);
  const basicList = tickList(findOptions(form, /^Dữ liệu cá nhân cơ bản/), ev.basic);
  const sensitiveList = tickList(findOptions(form, /^Dữ liệu cá nhân nhạy cảm/), ev.sensitive);
  const ctx = { snap, kb, mau: so, retention, basicList, sensitiveList, counts: { basic: basicList.count, sensitive: sensitiveList.count } };
  const out = [
    `# BẢN NHÁP — ${form.mau}: ${form.tieuDe}`,
    '',
    `> Sinh bởi vi-pdpl ngày ${ngay} theo bố cục ${form.mau} Phụ lục Nghị định 356/2025/NĐ-CP (${form.nguon}). Nhãn và hướng dẫn in nghiêng là nguyên văn mẫu.`,
    '> Ô ☑ do máy tích dựa trên tên cột trong mã nguồn — người phụ trách xác nhận từng ô. Công cụ hỗ trợ, không phải tư vấn pháp lý.',
    '',
  ];
  for (const p of form.phan) {
    out.push(`## ${p.tieuDe}`, '');
    for (const m of p.muc) {
      out.push(`### ${m.so ? `${m.so}${/\.$/.test(m.so) ? '' : '.'} ` : ''}${m.tieuDe ?? ''}`.trim(), '');
      if (m.huongDan) out.push(`*${m.huongDan}*`, '');
      const partyTable = p.ma === 'B'
        ? (/BÊN NHẬN/.test(m.tieuDe ?? '') ? 'abroad' : /BÊN XỬ LÝ/.test(m.tieuDe ?? '') ? 'processors' : 'none')
        : null;
      for (const f of m.truong ?? []) {
        // Trường con của "Luồng xử lý…" (Bên kiểm soát / xử lý / thứ ba) là đoạn mô tả luồng theo vai trò.
        const flowRole = /^Luồng xử lý/.test(f.nhan ?? '');
        out.push(renderField(f, { ...ctx, partyTable, flowRole }, 0));
      }
      out.push('');
    }
  }
  const text = out.join('\n');
  const todo = text.split('[CẦN BỔ SUNG]').length - 1;
  return `${text}\n---\nCòn **${todo}** ô [CẦN BỔ SUNG]. Đã tích ${basicList.count} loại dữ liệu cơ bản, ${sensitiveList.count} loại nhạy cảm từ mã nguồn.`;
}

function findOptions(form, re) {
  const stack = form.phan.flatMap((p) => p.muc.flatMap((m) => m.truong ?? []));
  while (stack.length) {
    const f = stack.shift();
    if (f.kieu === 'danh-sach-tich' && re.test(f.nhan ?? '')) return f.luaChon;
    if (f.con) stack.push(...f.con);
  }
  return [];
}
