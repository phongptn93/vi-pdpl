#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { skeleton, mergeSkeleton, loadKhaiBao, missingRecipients } from '../src/khai-bao.js';
import { readDocument } from '../src/docx.js';
import { checkDoc } from '../src/check-doc.js';
import { relative, join, dirname } from 'node:path';
import { buildSnapshot, diffSnapshots } from '../src/snapshot.js';
import { buildHoSo } from '../src/ho-so.js';
import { renderMau } from '../src/mau.js';
import { scanText } from '../src/scan.js';
import { walk, unreadable } from '../src/files.js';
import { DETECTORS } from '../src/detectors.js';
import { LAW, lawStatus, cite, searchLaw } from '../src/law/index.js';
import { inventory, summarize } from '../src/inventory.js';
import { flows } from '../src/flows.js';
import { thuThap } from '../src/thu-thap.js';
import { goiAi } from '../src/goi-ai.js';
import { renderSuCo } from '../src/su-co.js';
import { renderForm, orgFiller } from '../src/forms.js';

const args = process.argv.slice(2);
const cmd = args[0];
const flag = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
function positional() {
  const out = [];
  for (let i = 1; i < args.length; i++) {
    if (args[i].startsWith('--')) { i++; continue; } // bỏ cờ và giá trị của nó
    out.push(args[i]);
  }
  return out;
}
const json = flag('--format') === 'json';
const DISCLAIMER = '> Công cụ hỗ trợ rà soát, không phải tư vấn pháp lý. Kết quả là gợi ý theo tên cột / tên miền; người phụ trách phải xác nhận.';

function lawFooter() {
  const st = lawStatus();
  const lines = [`Kho điều khoản: ${st.total} mục (${st.vanBan.join(', ')}).`];
  if (unreadable.length) lines.unshift(`⚠ ${unreadable.length} tệp không đọc được, đã bỏ qua (vd ${unreadable[0].file} — ${unreadable[0].code}).\n`);
  if (st.unverified) lines.push(`⚠ ${st.unverified} mục chưa soát lại sau khi chép (xem trường kiemTra).`);
  if (st.stale) lines.push(`⚠ Kho đối chiếu lần cuối ${st.oldest}, quá 90 ngày — kiểm tra văn bản mới.`);
  return lines.join(' ');
}

const ICON = { error: '✖', warning: '▲', info: '·' };
const MUC = { 'nhay-cam': 'Nhạy cảm', 'co-ban': 'Cơ bản', 'xac-thuc': 'Bí mật xác thực' };
const XBG = { co: '🌏 Có', 'tuy-vung': '❓ Tuỳ vùng', khong: '🇻🇳 Không', thap: '· Thấp' };

function cmdScan() {
  const ignore = (flag('--ignore') ?? '').split(',').filter(Boolean);
  const exts = new Set(['.cs', '.ts', '.js', '.mjs', '.html', '.json', '.sql', '.md', '.txt', '.log', '.csv', '.yml', '.yaml', '.config', '.xml', '.py']);
  const out = [];
  for (const root of positional().length ? positional() : ['.']) {
    for (const file of walk(root, exts)) {
      const findings = scanText(readFileSync(file, 'utf8'), { ignore });
      if (findings.length) out.push({ file, findings });
    }
  }
  if (json) return console.log(JSON.stringify({ law: lawStatus(), results: out }, null, 2));
  for (const { file, findings } of out) {
    console.log(file);
    for (const f of findings) console.log(`  ${ICON[f.level]} ${f.line}:${f.col}\t${f.label}  ${f.id}  › ${f.value}\n      → ${f.fix}`);
  }
  const total = out.reduce((n, r) => n + r.findings.length, 0);
  const errors = out.reduce((n, r) => n + r.findings.filter((f) => f.level === 'error').length, 0);
  console.log(`\n${total} phát hiện (${errors} lỗi) trong ${out.length} tệp.\n${lawFooter()}`);
  process.exitCode = errors ? 1 : 0;
}

function cmdInventory() {
  const root = positional()[0] ?? '.';
  const rows = inventory(root);
  const s = summarize(rows);
  if (json) return console.log(JSON.stringify({ summary: s, rows: rows.map((r) => ({ ...r, file: relative(root, r.file) })) }, null, 2));
  const real = rows.filter((r) => !r.audit);
  console.log(`# Danh mục dữ liệu cá nhân — ${root}\n\n${DISCLAIMER}\n`);
  console.log(`**${s.tables} bảng, ${s.columns} cột** có dữ liệu cá nhân: ${Object.entries(s.byMuc).map(([k, v]) => `${MUC[k]} ${v}`).join(' · ')}. Ngoài ra ${s.auditTables} bảng có cột người thao tác (CreatedBy/UpdatedBy…).\n`);
  if (Object.keys(s.nhayCam).length) {
    console.log(`## Dữ liệu nhạy cảm (${cite('ND356.nhay-cam.danh-muc')}, khoản 1)\n\n| Điểm | Cột |\n|---|---|`);
    for (const [k, cols] of Object.entries(s.nhayCam)) console.log(`| ${k} | ${cols.join('<br>')} |`);
    console.log(`\nXử lý dữ liệu nhạy cảm phải có phân quyền giới hạn truy cập, quy trình xử lý và biện pháp bảo mật (${cite('ND356.nhay-cam.danh-muc')}, khoản 2).\n`);
  }
  const byModule = Object.groupBy ? Object.groupBy(real, (r) => r.module) : real.reduce((a, r) => ((a[r.module] ??= []).push(r), a), {});
  for (const [mod, list] of Object.entries(byModule)) {
    console.log(`## ${mod}\n\n| Bảng | Cột | Loại dữ liệu | Mức | Tin cậy | Mô tả |\n|---|---|---|---|---|---|`);
    for (const r of list.sort((a, b) => a.table.localeCompare(b.table))) {
      console.log(`| ${r.table} | ${r.column} | ${r.loai} | ${MUC[r.muc]}${r.diem ? ` (đ.${r.diem})` : ''} | ${r.tinCay} | ${(r.description || '').slice(0, 80).replace(/\|/g, '/')} |`);
    }
    console.log('');
  }
  console.log(lawFooter());
}

function cmdFlows() {
  const root = positional()[0] ?? '.';
  const internal = (flag('--noi-bo') ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const { providers, unknown } = flows(root, { internal });
  if (json) return console.log(JSON.stringify({ providers: providers.map((p) => ({ ...p, refs: p.refs.map((r) => ({ ...r, file: relative(root, r.file) })) })), unknown }, null, 2));
  console.log(`# Luồng dữ liệu ra dịch vụ bên ngoài — ${root}\n\n${DISCLAIMER}\n`);
  console.log('| Dịch vụ | Nhóm | Nơi xử lý | Xuyên biên giới | Tham chiếu | Ví dụ |\n|---|---|---|---|---|---|');
  for (const p of providers) {
    const ex = p.refs[0];
    console.log(`| ${p.ten} | ${p.nhom} | ${p.quocGia} | ${XBG[p.xuyenBienGioi]} | ${p.refs.length} | ${relative(root, ex.file)}:${ex.line} |`);
  }
  const co = providers.filter((p) => p.xuyenBienGioi === 'co');
  const tv = providers.filter((p) => p.xuyenBienGioi === 'tuy-vung');
  if (co.length) {
    console.log(`\n## Cần làm với ${co.length} dịch vụ ở nước ngoài\n`);
    console.log(`- Nếu dữ liệu cá nhân thu thập tại Việt Nam đi qua các dịch vụ này: thuộc trường hợp chuyển dữ liệu xuyên biên giới (${cite('L91.xuyen-bien-gioi.cac-truong-hop')}).`);
    console.log(`- Lập hồ sơ đánh giá tác động chuyển dữ liệu, gửi bản chính trong 60 ngày kể từ ngày bắt đầu chuyển (${cite('L91.xuyen-bien-gioi.ho-so-60-ngay')}; ${cite('ND356.xuyen-bien-gioi.ho-so-dgtd')}).`);
    console.log(`- Không lập / không nộp hồ sơ: ${cite('ND330.xuyen-bien-gioi.vi-pham')}. Mức tối đa với tổ chức: 5% doanh thu năm trước (${cite('L91.xu-phat.xuyen-bien-gioi-5pct')}).`);
    console.log(`- Xem các trường hợp được miễn: ${cite('L91.xuyen-bien-gioi.mien')}; ${cite('ND356.xuyen-bien-gioi.mien-dgtd')}.`);
  }
  if (tv.length) console.log(`\n❓ ${tv.length} dịch vụ phụ thuộc vùng triển khai (${tv.map((p) => p.ten).join(', ')}): ghi rõ vùng thực tế trong hồ sơ.`);
  if (unknown.length) {
    console.log(`\n## Tên miền chưa phân loại (${unknown.length})\n`);
    for (const u of unknown.slice(0, 25)) console.log(`- ${u.host} ×${u.refs.length} — ${relative(root, u.refs[0].file)}:${u.refs[0].line}`);
  }
  console.log(`\n${lawFooter()}`);
}

function cmdLaw() {
  const q = flag('--tim');
  if (q) {
    for (const l of searchLaw(q)) console.log(`${l.key}\t${l.vanBan}, ${l.dieu} — ${l.tieuDe}`);
    return;
  }
  const l = LAW[args[1]];
  if (!l) { for (const k of Object.keys(LAW)) console.log(k); return; }
  console.log(`${l.vanBan}, ${l.dieu} — ${l.tieuDe}\n\n${l.nguyenVan}\n\nNguồn: ${l.nguon}\nĐối chiếu: ${l.doiChieu} · ${l.kiemTra ?? ''}`);
}

function cmdExplain() {
  const d = DETECTORS.find((x) => x.id === args[1]);
  if (!d) { console.error(`Không có quy tắc ${args[1]}`); process.exitCode = 2; return; }
  console.log(`${d.id} — ${d.label} (${d.level})\nCách sửa: ${d.fix}\nCăn cứ: ${d.canCu.map(cite).join('; ')}`);
}

const internalOpt = () => (flag('--noi-bo') ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

function cmdSnapshot() {
  const root = positional()[0] ?? '.';
  const out = flag('--out') ?? join(root, '.vi-pdpl', 'baseline.json');
  const snap = buildSnapshot(root, { internal: internalOpt(), giaoDien: flag('--giao-dien') ?? null });
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(snap, null, 2)}\n`);
  const real = snap.inventory.filter((r) => !r.audit);
  console.log(`Đã ghi ${out}: ${real.length} cột dữ liệu cá nhân, ${snap.providers.length} dịch vụ bên ngoài.\nCommit tệp này vào repo; mỗi PR chạy \`vi-pdpl diff\` để phát hiện thay đổi phải khai trong hồ sơ.`);
  if (unreadable.length) console.log(`⚠ ${unreadable.length} tệp không đọc được, đã bỏ qua: ${unreadable.slice(0, 3).map((u) => `${u.file} (${u.code})`).join(', ')}`);
}

const MUC_DIFF = { 'can-cap-nhat': '🔴 Phải đưa vào lần cập nhật hồ sơ', 'can-xem': '🟡 Cần xem', 'ghi-nhan': '⚪ Ghi nhận' };

function cmdDiff() {
  const root = positional()[0] ?? '.';
  const basePath = flag('--baseline') ?? join(root, '.vi-pdpl', 'baseline.json');
  let base;
  try { base = JSON.parse(readFileSync(basePath, 'utf8')); } catch { console.error(`Không đọc được baseline ${basePath}. Chạy \`vi-pdpl snapshot\` trước.`); process.exitCode = 2; return; }
  const cur = flag('--current') ? JSON.parse(readFileSync(flag('--current'), 'utf8')) : buildSnapshot(root, { internal: internalOpt(), giaoDien: flag('--giao-dien') ?? null });
  const d = diffSnapshots(base, cur);
  const kb = loadKhaiBao(flag('--khai-bao') ?? root);
  for (const p of missingRecipients(cur, kb)) {
    d.items.push({ muc: 'can-xem', noiDung: `${p.ten} chưa khai "dữ liệu gửi đi" trong khai-bao.json`, canCu: ['ND356.xuyen-bien-gioi.noi-dung-bao-cao'] });
  }
  if (json) { console.log(JSON.stringify(d, null, 2)); }
  else if (!d.items.length) { console.log('✅ vi-pdpl: không có thay đổi về dữ liệu cá nhân hoặc bên nhận dữ liệu so với baseline.'); }
  else {
    console.log('## vi-pdpl — thay đổi liên quan dữ liệu cá nhân\n');
    console.log('| Mức | Thay đổi | Căn cứ |\n|---|---|---|');
    const order = { 'can-cap-nhat': 0, 'can-xem': 1, 'ghi-nhan': 2 };
    for (const it of d.items.sort((a, b) => order[a.muc] - order[b.muc])) console.log(`| ${MUC_DIFF[it.muc]} | ${it.noiDung} | ${it.canCu.map(cite).join('; ')} |`);
    if (d.items.some((i) => i.muc === 'can-cap-nhat')) {
      console.log(`\nHồ sơ đánh giá tác động cập nhật định kỳ 06 tháng khi phát sinh mục đích mới hoặc bên xử lý / bên thứ ba mới (${cite('ND356.dgtd.cap-nhat')}, khoản 1), theo Mẫu 03a/03b. Không cập nhật: ${cite('ND330.dgtd-xu-ly.vi-pham')}.`);
      console.log('Sau khi đã ghi vào sổ thay đổi của hồ sơ: chạy `vi-pdpl snapshot` để cập nhật baseline trong PR này.');
    }
    console.log(`\n${DISCLAIMER}`);
  }
  const failOn = flag('--fail-on');
  if (failOn && d.items.some((i) => i.muc === failOn || (failOn === 'can-xem' && i.muc === 'can-cap-nhat'))) process.exitCode = 1;
}

const loadSnap = (root) => (flag('--snapshot') ? JSON.parse(readFileSync(flag('--snapshot'), 'utf8')) : buildSnapshot(root, { internal: internalOpt(), giaoDien: flag('--giao-dien') ?? null }));

function cmdHoSo() {
  const root = positional()[0] ?? '.';
  const snap = loadSnap(root);
  const khaiBao = loadKhaiBao(flag('--khai-bao') ?? root);
  const loai = flag('--loai') ?? 'xu-ly';
  if (flag('--dang') === 'noi-dung') {
    console.log(buildHoSo(snap, { loai, toChuc: flag('--to-chuc') ?? '', khaiBao }));
    return;
  }
  const kb = khaiBao ?? (flag('--to-chuc') ? { toChuc: { ten: flag('--to-chuc') } } : null);
  console.log(renderMau(loai === 'xuyen-bien-gioi' ? '09' : '10', snap, kb));
  if (args.includes('--thong-bao-nop')) {
    // Hồ sơ nộp kèm thư thông báo: Mẫu 02a (xử lý) / 01a (xuyên biên giới), bản cho tổ chức.
    console.log(`\n\n${renderForm(loai === 'xuyen-bien-gioi' ? '01a' : '02a', orgFiller(kb))}`);
  }
}

function cmdKhaiBao() {
  const root = positional()[0] ?? '.';
  const out = flag('--out') ?? join(root, '.vi-pdpl', 'khai-bao.json');
  const snap = loadSnap(root);
  const existing = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : null;
  const merged = mergeSkeleton(existing, skeleton(snap));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(merged, null, 2)}\n`);
  const missing = missingRecipients(snap, merged);
  console.log(`${existing ? 'Đã bổ sung khoá còn thiếu vào' : 'Đã tạo'} ${out}.\nCòn ${missing.length} bên nhận ở nước ngoài / tuỳ vùng chưa khai "duLieuGuiDi": ${missing.map((p) => p.ten).join(', ') || '—'}.`);
}

const ISSUE = { loi: '✖', 'canh-bao': '▲' };

function cmdCheckDoc() {
  const file = positional()[0];
  if (!file) { console.error('Cần đường dẫn hồ sơ: vi-pdpl check-doc <hồ-sơ.docx|.md> [--nguon <thư-mục-mã>]'); process.exitCode = 2; return; }
  const text = readDocument(file);
  const snap = flag('--nguon') || flag('--snapshot') ? loadSnap(flag('--nguon') ?? '.') : null;
  const r = checkDoc(text, { loai: flag('--loai'), snap });
  if (json) { console.log(JSON.stringify(r, null, 2)); }
  else {
    const ok = r.sections.filter((s) => s.dat).length;
    console.log(`# Kiểm hồ sơ — ${file}\n\nLoại: ${r.loai === 'xu-ly' ? 'đánh giá tác động xử lý' : 'đánh giá tác động chuyển xuyên biên giới'} · Đủ dấu hiệu nội dung: **${ok}/${r.sections.length}** mục (${cite(r.loai === 'xu-ly' ? 'ND356.dgtd-xu-ly.noi-dung-bao-cao' : 'ND356.xuyen-bien-gioi.noi-dung-bao-cao')}).\n`);
    console.log('| Điểm | Nội dung luật yêu cầu | Kết quả |\n|---|---|---|');
    for (const s of r.sections) console.log(`| ${s.diem} | ${s.noiDung.slice(0, 90)}${s.noiDung.length > 90 ? '…' : ''} | ${s.dat ? '✅' : `❌ thiếu: ${s.thieu.join('; ')}`} |`);
    if (r.issues.length) {
      console.log('\n## Vấn đề\n');
      for (const i of r.issues) console.log(`- ${ISSUE[i.muc]} ${i.noiDung}${i.canCu.length ? ` (${i.canCu.map(cite).join('; ')})` : ''}`);
    }
    if (!snap) console.log('\nThêm `--nguon <thư-mục-mã>` để đối chiếu hồ sơ với mã nguồn (bên nhận, dữ liệu nhạy cảm).');
    console.log(`\n${DISCLAIMER} Kiểm "đủ dấu hiệu" chỉ xác nhận có nhắc tới, không đánh giá chất lượng nội dung.`);
  }
  if (r.issues.some((i) => i.muc === 'loi') || r.sections.some((s) => !s.dat)) process.exitCode = 1;
}

function cmdThuThap() {
  const root = positional()[0] ?? '.';
  const rows = thuThap(root);
  if (json) return console.log(JSON.stringify(rows.map((r) => ({ ...r, file: relative(root, r.file) })), null, 2));
  const screens = new Map();
  for (const r of rows) (screens.get(r.screen) ?? screens.set(r.screen, []).get(r.screen)).push(r);
  const sens = rows.filter((r) => r.muc === 'nhay-cam');
  const dev = rows.filter((r) => r.via === 'thiet-bi');
  console.log(`# Điểm thu thập dữ liệu cá nhân trên giao diện — ${root}\n\n${DISCLAIMER}\n`);
  console.log(`**${screens.size} màn hình, ${rows.length} điểm thu thập** · nhạy cảm ${sens.length} · thiết bị / tải tệp ${dev.length}.\n`);
  if (dev.length) {
    console.log('## Thiết bị và tải tệp (cần xác nhận mục đích)\n\n| Màn hình | Loại | Ghi chú | Chỗ |\n|---|---|---|---|');
    for (const r of dev) console.log(`| ${r.screen} | ${r.loai} | ${r.note ?? ''} | ${relative(root, r.file)}:${r.line} |`);
    console.log('');
  }
  console.log('## Ô nhập theo màn hình\n\n| Màn hình | Trường | Loại dữ liệu | Mức | Tin cậy | Nguồn |\n|---|---|---|---|---|---|');
  for (const [s, list] of [...screens].sort((a, b) => a[0].localeCompare(b[0]))) {
    for (const r of list.filter((x) => x.via !== 'thiet-bi')) console.log(`| ${s} | ${r.field} | ${r.loai} | ${MUC[r.muc]}${r.diem ? ` (đ.${r.diem})` : ''} | ${r.tinCay} | ${r.via} |`);
  }
  console.log(`\n${lawFooter()}`);
}

function cmdGoiAi() {
  const root = positional()[0] ?? '.';
  const r = goiAi(root, { depth: Number(flag('--sau') ?? 3) });
  if (json) return console.log(JSON.stringify(r, null, 2));
  console.log(`# Dữ liệu đi vào lệnh gọi AI — ${root}\n\n${DISCLAIMER} Đây là vùng cần đọc, không phải kết luận "gửi gì".\n`);
  if (!r.diemGoi.length) return console.log('Không thấy điểm gọi AI (tên miền nhà cung cấp LLM hoặc SDK LLM).');
  console.log('## Điểm gọi\n\n| Tệp | Nhà cung cấp | SDK | Gửi ảnh / tệp |\n|---|---|---|---|');
  for (const d of r.diemGoi) console.log(`| ${d.file} | ${d.providers.join(', ') || '—'} | ${d.sdk ? 'có' : '—'} | ${d.multimodal ? '**có**' : '—'} |`);
  console.log(`\nLần ngược ${r.tang.length - 1} tầng (${r.tang.join(' → ')} tệp), vùng ${r.vung} tệp.\n`);
  const byFile = new Map();
  for (const i of r.dinhDanh) (byFile.get(i.file) ?? byFile.set(i.file, []).get(i.file)).push(i);
  console.log('## Định danh mang dáng dữ liệu cá nhân trong vùng (đọc các tệp này trước)\n\n| Tệp | Định danh | Loại |\n|---|---|---|');
  for (const [f, list] of [...byFile].sort((a, b) => b[1].length - a[1].length).slice(0, 25)) {
    console.log(`| ${f} | ${list.slice(0, 6).map((i) => `\`${i.name}\`:${i.line}`).join(', ')}${list.length > 6 ? ` … (+${list.length - 6})` : ''} | ${[...new Set(list.map((i) => i.loai))].join(', ')} |`);
  }
  console.log('\n## Hàm che dữ liệu trong vùng\n');
  if (!r.hamChe.length) console.log('Không thấy hàm che (Redact / Mask / Anonymize / Scrub…).');
  const LOAI_CHE = { 'ca-nhan': '✅ che dữ liệu cá nhân', 'bi-mat': '⚪ chỉ che bí mật (token, mật khẩu)', khac: '❓ không rõ che gì' };
  for (const h of r.hamChe) console.log(`- \`${h.name}\` (${h.dinhNghia ?? h.file}) — ${LOAI_CHE[h.loai]}`);
  console.log(`\n**Kết luận máy:** ${r.coCheDuLieuCaNhan ? 'có ít nhất một hàm che dữ liệu cá nhân trong vùng — kiểm nó có nằm trên đường gửi đi không.' : '🔴 không thấy bước che dữ liệu cá nhân nào trên đường gửi tới AI.'}${r.multimodal ? ' Có gửi ảnh / tệp đính kèm.' : ''}`);
  console.log(`Dữ liệu cá nhân thu thập tại Việt Nam được xử lý bằng nền tảng ở nước ngoài: ${cite('L91.xuyen-bien-gioi.cac-truong-hop')} (điểm c).`);
}

function parseTime(s) {
  if (!s) return new Date();
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/.exec(s.trim());
  if (m) return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] ?? 0), +(m[5] ?? 0));
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) throw new Error(`Không đọc được thời điểm "${s}" — dùng "dd/mm/yyyy hh:mm"`);
  return d;
}

function cmdSuCo() {
  const vaiTro = flag('--vai-tro');
  if (!vaiTro) { console.error('Cần --vai-tro kiem-soat | kiem-soat-va-xu-ly | xu-ly | ben-thu-ba'); process.exitCode = 2; return; }
  const khaiBao = loadKhaiBao(flag('--khai-bao') ?? '.');
  const moTa = { hanhVi: flag('--hanh-vi'), duLieu: flag('--du-lieu'), diaDiem: flag('--dia-diem'), hauQua: flag('--hau-qua'), bienPhap: flag('--bien-phap') };
  console.log(renderSuCo({ phatHien: parseTime(flag('--phat-hien')), vaiTro, loaiDuLieu: (flag('--loai-du-lieu') ?? '').split(',').filter(Boolean), khaiBao, moTa, now: flag('--bay-gio') ? parseTime(flag('--bay-gio')) : new Date() }));
}

const COMMANDS = { scan: cmdScan, inventory: cmdInventory, flows: cmdFlows, law: cmdLaw, explain: cmdExplain, snapshot: cmdSnapshot, diff: cmdDiff, 'ho-so': cmdHoSo, 'khai-bao': cmdKhaiBao, 'check-doc': cmdCheckDoc, 'thu-thap': cmdThuThap, 'goi-ai': cmdGoiAi, 'su-co': cmdSuCo };
if (COMMANDS[cmd]) COMMANDS[cmd]();
else {
  console.log(`vi-pdpl — rà soát dữ liệu cá nhân theo pháp luật Việt Nam

  vi-pdpl snapshot <thư-mục> [--out f.json]     chụp baseline (dữ liệu + bên nhận), commit vào repo
  vi-pdpl diff <thư-mục> [--fail-on can-cap-nhat] so với baseline — chạy ở mỗi PR
  vi-pdpl ho-so <thư-mục> --loai xu-ly|xuyen-bien-gioi [--to-chuc "Tên"]
                                                bản nháp báo cáo đánh giá tác động, điền sẵn
  vi-pdpl khai-bao <thư-mục>                    tạo / bổ sung .vi-pdpl/khai-bao.json (phần người khai)
  vi-pdpl thu-thap <thư-mục-giao-diện>          ô nhập / camera / định vị / tải tệp thu thập dữ liệu cá nhân
  vi-pdpl goi-ai <thư-mục> [--sau 3]            vùng mã đưa dữ liệu vào lệnh gọi AI, có bước che không
  vi-pdpl su-co --vai-tro xu-ly --phat-hien "08/12/2026 09:30" [--loai-du-lieu vi-tri,sinh-trac,tai-chinh]
                                                việc phải làm + hạn 72 giờ + bản nháp Mẫu 08
  vi-pdpl ho-so … --thong-bao-nop               kèm thư thông báo gửi hồ sơ (Mẫu 02a / 01a)
  vi-pdpl check-doc <hồ-sơ.docx|.md> [--nguon <thư-mục>]
                                                kiểm hồ sơ có sẵn: đủ mục, khớp mã nguồn, lỗi thời

  vi-pdpl inventory <thư-mục> [--format json]   danh mục dữ liệu cá nhân: C# EF Core, SQL, Prisma, TypeORM, JPA, Django, SQLAlchemy
  vi-pdpl flows <thư-mục> [--noi-bo congty.vn] dịch vụ bên ngoài nhận dữ liệu, có xuyên biên giới không
  vi-pdpl scan <đường-dẫn…> [--ignore PD04]     tìm CCCD, số điện thoại… trong mã, log
  vi-pdpl law [mã] | law --tim "đồng ý"         tra nguyên văn điều khoản
  vi-pdpl explain <mã>

Công cụ hỗ trợ rà soát, không phải tư vấn pháp lý.`);
}
