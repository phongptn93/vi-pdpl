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
import { renderMau, loadMau } from '../src/mau.js';
import { buildDocx } from '../src/docx-write.js';
import { scanText } from '../src/scan.js';
import { walk, unreadable } from '../src/files.js';
import { DETECTORS } from '../src/detectors.js';
import { LAW, lawStatus, cite, searchLaw, resolve, AMENDMENTS, SOURCES, freshness } from '../src/law/index.js';
import { inventory, summarize } from '../src/inventory.js';
import { flows } from '../src/flows.js';
import { hosting } from '../src/hosting.js';
import { audit } from '../src/audit.js';
import { auditMarkdown } from '../src/audit-render.js';
import { c, pad, wrap, paint, SYM, citeShort, citeList, outputMode } from '../src/term.js';
import { thuThap } from '../src/thu-thap.js';
import { goiAi } from '../src/goi-ai.js';
import { renderSuCo } from '../src/su-co.js';
import { retention, TINH_TRANG, CAN_CU } from '../src/retention.js';
import { renderForm, orgFiller } from '../src/forms.js';
import { normalizeArgs, BOOLEAN_FLAGS, COMMANDS as NAMES } from '../src/cli-names.js';

// Lệnh / cờ / giá trị tiếng Việt cũ được đổi về tên chuẩn tiếng Anh ngay tại đây (src/cli-names.js).
const args = normalizeArgs(process.argv.slice(2));
const cmd = args[0];
const flag = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
function positional() {
  const out = [];
  for (let i = 1; i < args.length; i++) {
    if (args[i].startsWith('--')) { if (!BOOLEAN_FLAGS.has(args[i].slice(2))) i++; continue; } // bỏ cờ và giá trị của nó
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
  if (st.amended) lines.push(`(${st.amended} mục đã có văn bản sửa đổi — trích dẫn tự dùng bản đang hiệu lực.)`);
  if (st.stale) lines.push(`⚠ Kho đối chiếu lần cuối ${st.oldest}, quá 90 ngày — kiểm tra văn bản mới.`);
  { const f = freshness(); for (const d of f.phu.filter((x) => x.overdue)) lines.push(`⚠ ${d.ten.split(' (')[0]}: kiểm lần cuối ${d.kiemNgay}, quá ${d.limit} ngày — mã số thuế điền vào hồ sơ có thể đã đổi.`); if (f.days === null || f.days > f.limit) lines.push(`⚠ Tra văn bản mới lần cuối ${f.lastSearch ?? 'chưa từng'} — quá ${f.limit} ngày: có thể đã có văn bản sửa đổi chưa vào kho (vi-pdpl law --status).`); }
  return lines.join(' ');
}

const ICON = { error: '✖', warning: '▲', info: '·' };
const MUC = { 'nhay-cam': 'Nhạy cảm', 'co-ban': 'Cơ bản', 'xac-thuc': 'Bí mật xác thực' };
const XBG = { co: '🌏 Có', 'tuy-vung': '❓ Tuỳ vùng', khong: '🇻🇳 Không', thap: '· Thấp' };

function cmdAudit() {
  const root = positional()[0] ?? '.';
  const internal = (flag('--internal') ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const r = audit(root, { internal, frontend: flag('--frontend') ?? null });
  if (json) return console.log(JSON.stringify({ law: lawStatus(), ...r }, null, 2));
  const md = () => auditMarkdown(r, { cite, disclaimer: DISCLAIMER, footer: lawFooter() });
  if (flag('--out')) return writeOrPrint([{ md: md() }], null, 'Rà soát tổng hợp dữ liệu cá nhân');
  if (outputMode(flag('--format')) !== 'text') return console.log(md());
  const t = r.tomTat;
  console.log(`${c.bold('vi-pdpl audit')} ${c.gray(`· ${root}`)}\n`);
  console.log(`${t.bang} bảng, ${t.cot} cột dữ liệu cá nhân · ${t.dichVuNuocNgoai} dịch vụ ở nước ngoài · ${t.diemGoiAi} điểm gọi AI · ${t.luuTru.chiXoaMem} bảng chỉ xóa mềm\n`);
  const ICON = { cao: c.redBold(SYM.error), 'trung-binh': c.yellowBold(SYM.warn), thap: c.gray(SYM.info) };
  r.viec.forEach((v, i) => {
    console.log(`${ICON[v.muc]} ${c.bold(`${i + 1}. ${v.tieuDe}`)}`);
    console.log(paint(c.gray, wrap(v.bangChung, 84, 4)));
    if (v.phat.length) console.log(`    ${c.yellow(`Phạt tham chiếu: ${v.phat.map((p) => `${p.min}–${p.max} triệu (${p.khoan})`).join(' · ')}`)}`);
    console.log('');
  });
  if (r.hoSo.length) console.log(`${c.bold('Hồ sơ phải làm')}: ${r.hoSo.map((h) => `${h.mau} (trong ${h.hanNgay} ngày)`).join(', ')}`);
  console.log(c.gray('Xem đủ việc cần làm, căn cứ và mức phạt: thêm --format md, hoặc --out bao-cao.docx. Công cụ không thấy cấu hình thật của môi trường chạy.'));
}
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

/** Hạ tầng đặt ở đâu và thư gửi qua ai: thứ nằm trong cấu hình triển khai, không phải URL trong mã. */
function printHosting(h) {
  if (!h.vung.length && !h.trongNuoc.length && !h.smtp.length && !h.dungEmail.length) return;
  const at = (r) => `${r.file.replace(/\\/g, '/')}:${r.line}`;
  console.log('\n## Hạ tầng và thư điện tử (theo cấu hình trong repo)\n');
  for (const v of h.vung) console.log(`- ${v.ten}: vùng \`${v.vung}\`${v.noi ? ` (${v.noi}, ${v.quocGia})` : ''} — ngoài lãnh thổ Việt Nam, dữ liệu đặt ở đây là dữ liệu xuyên biên giới (${cite('L91.xuyen-bien-gioi.cac-truong-hop')}). ${at(v.refs[0])}`);
  for (const v of h.trongNuoc) console.log(`- ${v.ten}: nhà cung cấp đặt tại Việt Nam (theo tên trong cấu hình), xác nhận nơi đặt dữ liệu thật. ${at(v.refs[0])}`);
  for (const s of h.smtp) console.log(`- Gửi thư qua \`${s.host}\` (${s.dichVu}). ${at(s.refs[0])}`);
  if (h.dungEmail.length && !h.smtp.length) console.log('- Mã có gửi email nhưng **không thấy máy chủ SMTP trong cấu hình của repo**: khai theo môi trường hoặc theo từng tenant. Hỏi vận hành, rồi ghi dịch vụ đó vào `khai-bao.json`.');
  console.log('\nChỉ đọc cấu hình trong repo; biến môi trường và cấu hình nhập trong cơ sở dữ liệu thì máy không thấy.');
}

function cmdFlows() {
  const root = positional()[0] ?? '.';
  const internal = (flag('--internal') ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const { providers, unknown } = flows(root, { internal });
  const host = hosting(root);
  if (json) return console.log(JSON.stringify({ providers: providers.map((p) => ({ ...p, refs: p.refs.map((r) => ({ ...r, file: relative(root, r.file) })) })), unknown, hosting: host }, null, 2));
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
  printHosting(host);
  if (unknown.length) {
    console.log(`\n## Tên miền chưa phân loại (${unknown.length})\n`);
    for (const u of unknown.slice(0, 25)) console.log(`- ${u.host} ×${u.refs.length} — ${relative(root, u.refs[0].file)}:${u.refs[0].line}`);
  }
  console.log(`\n${lawFooter()}`);
}

/** Tình trạng kho theo từng văn bản: số mục, số điều, đối chiếu, chưa soát, sửa đổi đã áp. */
function printLawStatus() {
  const byDoc = new Map();
  for (const l of Object.values(LAW)) {
    const vb = l.vanBan.replace(/\s*\(sửa đổi bởi.*\)$/, '');
    if (!byDoc.has(vb)) byDoc.set(vb, []);
    byDoc.get(vb).push(l);
  }
  console.log(`${c.bold('Kho điều khoản')}\n`);
  for (const [vb, list] of byDoc) {
    const dieu = new Set(list.map((l) => /^Điều (\d+)/.exec(l.dieu)?.[1]).filter(Boolean));
    const unv = list.filter((l) => /^chep-tay/.test(l.kiemTra ?? '')).length;
    const dates = list.map((l) => l.doiChieu).sort();
    console.log(`  ${pad(c.cyan(vb), 46)} ${pad(`${list.length} mục`, 9)} ${pad(`${dieu.size} điều`, 9)} đối chiếu ${dates[0]}${unv ? c.yellow(`  · ${unv} chưa soát`) : ''}`);
  }
  const applied = new Map();
  for (const a of AMENDMENTS) applied.set(a.canCu?.split('.')[0], (applied.get(a.canCu?.split('.')[0]) ?? 0) + 1);
  if (applied.size) {
    console.log(`\n${c.bold('Văn bản sửa đổi đã áp')}`);
    for (const [doc, n] of applied) console.log(`  ${doc}: ${n} thay đổi (sua-doi.json)`);
  }
  console.log(`\n${c.bold('Danh mục văn bản')}`);
  const ST = { 'con-hieu-luc': c.green('còn hiệu lực'), 'con-hieu-luc-da-sua-doi': c.yellow('còn hiệu lực, đã sửa đổi'), 'het-hieu-luc': c.gray('hết hiệu lực') };
  const KHO = { 'toan-van': 'kho: toàn văn', 'mot-phan': 'kho: một phần', khong: 'kho: không có' };
  for (const v of SOURCES.vanBan ?? []) {
    console.log(`  ${pad(c.cyan(v.so), 18)} ${pad(ST[v.trangThai] ?? v.trangThai, 26)} hiệu lực ${v.hieuLuc}${v.hetHieuLuc ? ` → ${v.hetHieuLuc}` : ''} · ${KHO[v.trongKho] ?? v.trongKho}`);
  }
  const f = freshness();
  const line = `Tra văn bản mới gần nhất: ${f.lastSearch ?? 'chưa từng'}${f.days !== null ? ` (${f.days} ngày trước, hạn tra lại ${f.limit} ngày)` : ''}`;
  const luatQuaHan = f.days === null || f.days > f.limit;
  console.log(`\n${luatQuaHan ? c.redBold(`× ${line} — QUÁ HẠN`) : c.green(`✓ ${line}`)}`);
  for (const d of f.phu) console.log(d.overdue ? c.redBold(`× ${d.ten}: kiểm lần cuối ${d.kiemNgay} (${d.days} ngày trước, hạn ${d.limit} ngày) — QUÁ HẠN`) : c.green(`✓ ${d.ten.split(' (')[0]}: kiểm lần cuối ${d.kiemNgay} (${d.days} ngày trước, hạn ${d.limit} ngày)`));
  console.log(c.gray('Kho không tự biết văn bản mới ban hành. Quá hạn ⇒ tra văn bản sửa đổi / hướng dẫn mới của Luật 91/2025/QH15'));
  console.log(c.gray('và các nghị định trên trước khi lập hồ sơ; có văn bản mới thì cập nhật kho, rồi ghi ngày tra vào src/law/van-ban.json.'));
}

function cmdLaw() {
  const q = flag('--search');
  if (q) {
    for (const l of searchLaw(q)) console.log(`${l.key}\t${l.vanBan}, ${l.dieu} — ${l.tieuDe}`);
    return;
  }
  if (args.includes('--sources')) return console.log(JSON.stringify({ ...SOURCES, freshness: freshness() }, null, 2));
  if (args.includes('--status')) {
    printLawStatus();
    // CI định kỳ: quá hạn tra văn bản mới ⇒ mã thoát 1 để mở issue nhắc.
    if (args.includes('--fail-stale') && freshness().overdue) process.exitCode = 1;
    return;
  }
  const key = positional()[0];
  if (!LAW[key]) { for (const k of Object.keys(LAW)) console.log(k); return; }
  const r = resolve(key);
  const l = r.entry;
  if (r.superseded) {
    const old = LAW[key];
    console.log(`⚠ ${old.vanBan}, ${old.dieu} đã được sửa đổi — in bản đang hiệu lực (${l.key}). Hồ sơ đã nộp trước ngày sửa đổi có hiệu lực theo điều khoản chuyển tiếp của văn bản sửa đổi.\n`);
  }
  if (r.repealed) console.log(`⚠ ${l.vanBan}, ${l.dieu} đã bị bãi bỏ.\n`);
  console.log(`${l.vanBan}, ${l.dieu} — ${l.tieuDe}\n\n${l.nguyenVan}\n\nNguồn: ${l.nguon}\nĐối chiếu: ${l.doiChieu} · ${l.kiemTra ?? ''}`);
  for (const a of r.partial) {
    console.log(`\n⚠ ${a.cuDieu ?? 'Một phần'} đã ${a.loai === 'bo-sung' ? 'được bổ sung' : 'được sửa đổi'} từ ${a.hieuLucTu ?? '?'} theo ${cite(a.canCu)}${a.ghiChu ? ` — ${a.ghiChu}` : ''}`);
    const m = a.moi && LAW[a.moi];
    if (m) console.log(`  Bản đang hiệu lực (${m.key}):\n  ${m.nguyenVan.replace(/\n/g, '\n  ')}`);
  }
}

function cmdExplain() {
  const d = DETECTORS.find((x) => x.id === args[1]);
  if (!d) { console.error(`Không có quy tắc ${args[1]}`); process.exitCode = 2; return; }
  console.log(`${d.id} — ${d.label} (${d.level})\nCách sửa: ${d.fix}\nCăn cứ: ${d.canCu.map(cite).join('; ')}`);
}

const internalOpt = () => (flag('--internal') ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

function cmdSnapshot() {
  const root = positional()[0] ?? '.';
  const out = flag('--out') ?? join(root, '.vi-pdpl', 'baseline.json');
  const snap = buildSnapshot(root, { internal: internalOpt(), giaoDien: flag('--frontend') ?? null });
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
  const cur = flag('--current') ? JSON.parse(readFileSync(flag('--current'), 'utf8')) : buildSnapshot(root, { internal: internalOpt(), giaoDien: flag('--frontend') ?? null });
  const d = diffSnapshots(base, cur);
  const kb = loadKhaiBao(flag('--declaration') ?? root);
  for (const p of missingRecipients(cur, kb)) {
    d.items.push({ muc: 'can-xem', noiDung: `${p.ten} chưa khai "dữ liệu gửi đi" trong khai-bao.json`, canCu: ['ND356.xuyen-bien-gioi.noi-dung-bao-cao'] });
  }
  const failOn = flag('--fail-on');
  const blocked = !!failOn && d.items.some((i) => i.muc === failOn || (failOn === 'can-xem' && i.muc === 'can-cap-nhat'));
  const mode = outputMode(flag('--format'));
  if (json) { console.log(JSON.stringify(d, null, 2)); }
  else if (mode === 'text') { printDiffText(d, basePath, blocked); }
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
  if (blocked) process.exitCode = 1;
}

const DIFF_LABEL = {
  'can-cap-nhat': () => c.redBold(`${SYM.error} cập nhật hồ sơ`),
  'can-xem': () => c.yellowBold(`${SYM.warn} cần xem`),
  'ghi-nhan': () => c.gray(`${SYM.info} ghi nhận`),
};

/** Kiểu terminal: mỗi thay đổi một khối — nhãn mức, nội dung ngắt dòng, căn cứ rút gọn màu nhạt. */
function printDiffText(d, basePath, blocked) {
  const COL = 18;
  console.log(`${c.bold('vi-pdpl diff')} ${c.gray(`· so với ${basePath}`)}\n`);
  if (!d.items.length) { console.log(`${c.greenBold(SYM.ok)} Không có thay đổi về dữ liệu cá nhân hay bên nhận dữ liệu.`); return; }
  const order = { 'can-cap-nhat': 0, 'can-xem': 1, 'ghi-nhan': 2 };
  for (const it of [...d.items].sort((a, b) => order[a.muc] - order[b.muc])) {
    console.log(`${pad(DIFF_LABEL[it.muc](), COL)}${wrap(it.noiDung, 78, COL)}`);
    if (it.canCu.length) console.log(' '.repeat(COL) + paint(c.gray, wrap(citeList(it.canCu), 78, COL)));
  }
  const n = (m) => d.items.filter((i) => i.muc === m).length;
  console.log(`\n${c.bold(n('can-cap-nhat'))} phải đưa vào hồ sơ · ${c.bold(n('can-xem'))} cần xem · ${c.bold(n('ghi-nhan'))} ghi nhận${blocked ? `   ${c.redBold('→ chặn PR (exit 1)')}` : ''}`);
  if (n('can-cap-nhat')) console.log(paint(c.gray, wrap(`Ghi vào lần cập nhật hồ sơ (${citeShort('ND356.dgtd.cap-nhat')}, Mẫu 03a), rồi chạy \`vi-pdpl snapshot\` trong chính PR này.`, 80)));
}

const loadSnap = (root) => (flag('--snapshot') ? JSON.parse(readFileSync(flag('--snapshot'), 'utf8')) : buildSnapshot(root, { internal: internalOpt(), giaoDien: flag('--frontend') ?? null }));

function cmdHoSo() {
  const root = positional()[0] ?? '.';
  const snap = loadSnap(root);
  const khaiBao = loadKhaiBao(flag('--declaration') ?? root);
  const loai = flag('--type') ?? 'xu-ly';
  if (flag('--layout') === 'noi-dung') {
    console.log(buildHoSo(snap, { loai, toChuc: flag('--org') ?? '', khaiBao }));
    return;
  }
  const kb = khaiBao ?? (flag('--org') ? { toChuc: { ten: flag('--org') } } : null);
  // Mẫu 10 mục 5 / 6 (lưu trữ, xóa hủy): kèm bằng chứng từ mã nguồn — cần thư mục mã, không có khi chỉ đưa --snapshot.
  const ret = loai !== 'xuyen-bien-gioi' && !flag('--snapshot') ? retention(root) : null;
  const so = loai === 'xuyen-bien-gioi' ? '09' : '10';
  const md = renderMau(so, snap, kb, { retention: ret });
  // Hồ sơ nộp kèm thư thông báo: Mẫu 02a (xử lý) / 01a (xuyên biên giới), bản cho tổ chức.
  const coverSo = loai === 'xuyen-bien-gioi' ? '01a' : '02a';
  const cover = args.includes('--cover-letter') ? renderForm(coverSo, orgFiller(kb)) : null;
  const sections = [...(cover ? [{ md: cover, form: loadMau(coverSo) }] : []), { md, form: loadMau(so) }]; // thông báo đứng trước, hồ sơ là tài liệu kèm
  writeOrPrint(sections, kb, `${loadMau(so).tieuDe}`);
}

/**
 * `--out x.docx` ⇒ văn bản Word để nộp (đầu văn bản, khối ký, ô trống tô vàng); `--out x.md` ⇒ Markdown; không có ⇒ in.
 * @param {{ md: string, form?: object }[]} sections
 */
function writeOrPrint(sections, kb, title) {
  const out = flag('--out');
  const todo = sections.reduce((n, s) => n + s.md.split('[CẦN BỔ SUNG]').length - 1, 0);
  if (out && /\.docx$/i.test(out)) {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, buildDocx(sections, { toChuc: kb?.toChuc?.ten ?? '', title, final: args.includes('--final'), moTa: 'Bản nháp sinh bởi vi-pdpl theo mẫu Phụ lục Nghị định 356/2025/NĐ-CP. Công cụ hỗ trợ, không phải tư vấn pháp lý.' }));
    if (!sections.some((s) => s.form)) { console.log(`Đã ghi ${out}.`); return; }
    console.log(`Đã ghi ${out} (${sections.map((s) => s.form?.mau).filter(Boolean).join(' + ')}). ${args.includes('--final') ? `Bản nộp: ${todo} ô trống thành dòng chấm, bỏ chữ do máy thêm. Người có thẩm quyền điền, kiểm tra, ký trước khi nộp.` : `Còn ${todo} ô [CẦN BỔ SUNG], tô vàng trong tệp. Người có thẩm quyền kiểm tra, ký trước khi nộp; thêm --final để xuất bản nộp.`}`);
    return;
  }
  const text = sections.map((s) => s.md).join('\n\n');
  if (out) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, `${text}\n`); console.log(`Đã ghi ${out}. Còn ${todo} ô [CẦN BỔ SUNG].`); return; }
  console.log(text);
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
  if (!file) { console.error('Cần đường dẫn hồ sơ: vi-pdpl check-doc <hồ-sơ.docx|.md> [--source <thư-mục-mã>]'); process.exitCode = 2; return; }
  const text = readDocument(file);
  const snap = flag('--source') || flag('--snapshot') ? loadSnap(flag('--source') ?? '.') : null;
  const r = checkDoc(text, { loai: flag('--type'), snap });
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
    if (!snap) console.log('\nThêm `--source <thư-mục-mã>` để đối chiếu hồ sơ với mã nguồn (bên nhận, dữ liệu nhạy cảm).');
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

/** Kiểu terminal cho ai-trace: điểm gọi → dữ liệu cá nhân trên đường gửi → hàm che → kết luận. */
function printAiTraceText(r, root) {
  const rel = (f) => f.replace(/\\/g, '/');
  console.log(`${c.bold('vi-pdpl ai-trace')} ${c.gray(`· ${root}`)}\n`);
  if (!r.diemGoi.length) { console.log('Không thấy điểm gọi AI (tên miền nhà cung cấp LLM hoặc SDK LLM).'); return; }
  console.log(c.bold('Điểm gọi AI'));
  for (const d of r.diemGoi) console.log(`  ${pad(rel(d.file), 30)} ${c.cyan(d.providers.join(', ') || 'SDK')}${d.multimodal ? c.yellow('  + ảnh / tệp') : ''}`);
  console.log(c.gray(`  lần ngược ${r.tang.length - 1} tầng qua interface → ${r.vung} tệp cần đọc\n`));
  const byFile = new Map();
  for (const i of r.dinhDanh) (byFile.get(i.file) ?? byFile.set(i.file, []).get(i.file)).push(i);
  console.log(c.bold('Dữ liệu cá nhân trên đường gửi'));
  if (!byFile.size) console.log(c.gray('  không thấy định danh mang dáng dữ liệu cá nhân'));
  for (const [f, list] of [...byFile].sort((a, b) => b[1].length - a[1].length).slice(0, 8)) {
    const short = (l) => l.replace(/^Liên lạc \((.+)\)$/, '$1').toLowerCase();
    const names = list.slice(0, 4).map((i) => `${i.name} ${c.gray(`(${short(i.loai)})`)}`).join(', ');
    console.log(`  ${pad(`${rel(f)}:${list[0].line}`, 30)} ${names}${list.length > 4 ? c.gray(` +${list.length - 4}`) : ''}`);
  }
  console.log(`\n${c.bold('Hàm che dữ liệu')}`);
  if (!r.hamChe.length) console.log(c.gray('  không có'));
  const LABEL = { 'ca-nhan': c.green('che dữ liệu cá nhân'), 'bi-mat': c.gray('chỉ che token / mật khẩu'), khac: c.yellow('không rõ che gì') };
  for (const h of r.hamChe) console.log(`  ${pad(h.name, 30)} ${LABEL[h.loai]}`);
  console.log('');
  console.log(r.coCheDuLieuCaNhan
    ? `${c.yellowBold(SYM.warn)} Có hàm che dữ liệu cá nhân trong vùng — kiểm nó có nằm trên đường gửi đi không.`
    : `${c.redBold(SYM.error)} Không thấy bước che dữ liệu cá nhân trước khi gửi tới AI.`);
  console.log(c.gray(`  Dùng nền tảng ở nước ngoài để xử lý dữ liệu thu thập tại Việt Nam: ${citeShort('L91.xuyen-bien-gioi.cac-truong-hop')} điểm c`));
}

function cmdGoiAi() {
  const root = positional()[0] ?? '.';
  const r = goiAi(root, { depth: Number(flag('--depth') ?? 3) });
  if (json) return console.log(JSON.stringify(r, null, 2));
  if (outputMode(flag('--format')) === 'text') return printAiTraceText(r, root);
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

const TT_ICON = { 'chi-xoa-mem': SYM.error, 'chua-thay-xoa': SYM.warn, 'xoa-that-thu-cong': SYM.info, 'co-don-theo-han': SYM.ok };
const TT_COLOR = { 'chi-xoa-mem': c.redBold, 'chua-thay-xoa': c.yellowBold, 'xoa-that-thu-cong': c.gray, 'co-don-theo-han': c.green };
const RETENTION_LIMIT = 'Chỉ đọc mã nguồn: job dọn chạy ngoài repo (SQL Agent, script vận hành) và cấu hình thật của môi trường thì máy không thấy.';

/** Kiểu terminal cho retention: nhóm theo tình trạng, bảng nhạy cảm đánh dấu. */
function printRetentionText(r, root) {
  const t = r.tomTat;
  console.log(`${c.bold('vi-pdpl retention')} ${c.gray(`· ${root}`)}\n`);
  console.log(`${t.bang} bảng có dữ liệu cá nhân · ${c.redBold(t.chiXoaMem)} chỉ xóa mềm · ${c.yellowBold(t.chuaThayXoa)} không thấy xóa · ${t.xoaThatThuCong} xóa thật khi người dùng xóa · ${c.green(t.coDonTheoHan)} có job dọn${t.donTatMacDinh ? c.yellow(` (${t.donTatMacDinh} tắt mặc định)`) : ''}\n`);
  for (const s of ['chi-xoa-mem', 'chua-thay-xoa', 'xoa-that-thu-cong', 'co-don-theo-han']) {
    const list = r.bang.filter((b) => b.tinhTrang === s);
    if (!list.length) continue;
    console.log(`${TT_COLOR[s](TT_ICON[s])} ${c.bold(TINH_TRANG[s])} ${c.gray(`(${list.length})`)}`);
    for (const b of list.slice(0, 12)) {
      const ev = b.bangChung[0] ? c.gray(`  ${b.bangChung[0].file.replace(/\\/g, '/').split('/').pop()}:${b.bangChung[0].line}${b.bangChung[0].ham ? ` ${b.bangChung[0].ham}` : ''}`) : '';
      console.log(`  ${pad(`${b.module.replace(/^\w+\.Plugins?\./, '')}.${b.table}`, 44)} ${pad(`${b.soCot} cột`, 7)}${b.nhayCam ? c.redBold(' nhạy cảm') : ''}${b.tatMacDinh ? c.yellow(' tắt mặc định') : ''}${ev}`);
    }
    if (list.length > 12) console.log(c.gray(`  … và ${list.length - 12} bảng nữa (--format md để xem đủ)`));
    console.log('');
  }
  console.log(`${c.bold('Cài đặt thời hạn lưu')} ${c.gray(`(${r.caiDatThoiHan.length})`)}`);
  console.log(r.caiDatThoiHan.length ? `  ${[...new Set(r.caiDatThoiHan.map((x) => x.ten))].slice(0, 10).join(', ')}` : c.gray('  không thấy'));
  console.log(`${c.bold('Tiếp nhận yêu cầu xóa của chủ thể')}  ${r.diemXoa.length ? r.diemXoa.slice(0, 3).map((x) => x.ten).join(', ') : c.yellow('không thấy')}`);
  console.log('');
  console.log(paint(c.gray, wrap(`Xóa khi hết mục đích / hết thời hạn lưu, bằng biện pháp ngăn khôi phục: ${citeShort(CAN_CU.xoaKhiHetHan)}. Lưu quá thời gian cần thiết: ${citeShort(CAN_CU.luuQuaHan)} k1 điểm c. Yêu cầu xóa của chủ thể: thực hiện trong 20 ngày (${citeShort(CAN_CU.yeuCauXoa)} k4; phạt ${citeShort(CAN_CU.phatYeuCauXoa)} k3 điểm c).`, 80)));
  console.log(paint(c.gray, wrap(RETENTION_LIMIT, 80)));
}

function cmdRetention() {
  const root = positional()[0] ?? '.';
  const r = retention(root);
  if (json) return console.log(JSON.stringify({ law: lawStatus(), ...r }, null, 2));
  if (outputMode(flag('--format')) === 'text') { printRetentionText(r, root); console.log(`\n${c.gray(lawFooter())}`); return; }
  const t = r.tomTat;
  console.log(`# Quyền xóa và thời hạn lưu — ${root}\n\n${DISCLAIMER} ${RETENTION_LIMIT}\n`);
  console.log(`**${t.bang} bảng** có dữ liệu cá nhân: 🔴 ${t.chiXoaMem} chỉ xóa mềm · 🟡 ${t.chuaThayXoa} không thấy thao tác xóa · ⚪ ${t.xoaThatThuCong} xóa thật khi người dùng xóa · 🟢 ${t.coDonTheoHan} có job / hàm dọn theo thời hạn${t.donTatMacDinh ? ` (${t.donTatMacDinh} trong số đó **tắt mặc định**: job chỉ chạy khi bật công tắc, dữ liệu vẫn nằm đó cho tới lúc bật)` : ''}. ${t.nhayCamKhongDon} bảng nhạy cảm chưa có job dọn.\n`);
  console.log('## Căn cứ\n');
  console.log(`- Xóa, hủy khi đã hoàn thành mục đích xử lý hoặc hết thời hạn lưu trữ; phải dùng biện pháp an toàn, ngăn khôi phục trái phép (${cite(CAN_CU.xoaKhiHetHan)}, khoản 1 điểm b, c và khoản 3). Xóa mềm (IsDeleted) không làm dữ liệu biến mất: bản ghi vẫn đọc được bằng truy vấn trực tiếp.`);
  console.log(`- Lưu trữ dữ liệu cá nhân vượt quá khoảng thời gian cần thiết bị xử phạt; biện pháp khắc phục là buộc hủy, xóa tới mức không thể khôi phục (${cite(CAN_CU.luuQuaHan)}, khoản 1 điểm c, khoản 4 điểm a).`);
  console.log(`- Yêu cầu xóa của chủ thể: phản hồi trong 02 ngày làm việc, thực hiện trong 20 ngày (${cite(CAN_CU.yeuCauXoa)}, khoản 4); không thực hiện đúng hạn bị phạt (${cite(CAN_CU.phatYeuCauXoa)}, khoản 3 điểm c).\n`);
  for (const s of ['chi-xoa-mem', 'chua-thay-xoa', 'xoa-that-thu-cong', 'co-don-theo-han']) {
    const list = r.bang.filter((b) => b.tinhTrang === s);
    if (!list.length) continue;
    console.log(`## ${TINH_TRANG[s]} (${list.length})\n\n| Module | Bảng | Cột dữ liệu cá nhân | Nhạy cảm | Bằng chứng |\n|---|---|---|---|---|`);
    for (const b of list) {
      const ev = b.bangChung.slice(0, 2).map((x) => `${x.file.replace(/\\/g, '/')}:${x.line}${x.ham ? ` (${x.ham})` : ''}${x.kieu === 'script' ? ' — script chạy tay' : ''}${b.tatMacDinh ? ' — **tắt mặc định**' : ''}`).join('<br>') || (b.xoaMem ? `xóa mềm: ${b.file.replace(/\\/g, '/')}` : '—');
      console.log(`| ${b.module} | ${b.table} | ${b.cot.slice(0, 5).join(', ')}${b.cot.length > 5 ? ` (+${b.cot.length - 5})` : ''} | ${b.nhayCam ? '**có**' : ''} | ${ev} |`);
    }
    console.log('');
  }
  console.log(`## Cài đặt thời hạn lưu (${r.caiDatThoiHan.length})\n`);
  if (!r.caiDatThoiHan.length) console.log('Không thấy cài đặt thời hạn lưu (Retention / KeepDays / TTL…) trong mã và cấu hình.');
  for (const x of r.caiDatThoiHan.slice(0, 30)) console.log(`- \`${x.ten}\` — ${x.file.replace(/\\/g, '/')}:${x.line}`);
  console.log(`\n## Tiếp nhận yêu cầu xóa của chủ thể\n\n${r.diemXoa.length ? r.diemXoa.map((x) => `- \`${x.ten}\` — ${x.file.replace(/\\/g, '/')}:${x.line}`).join('\n') : 'Không thấy chức năng (endpoint) cho chủ thể yêu cầu xóa dữ liệu của mình. Quy trình thủ công (email, phiếu yêu cầu) cũng được, nhưng phải có và chạy được trong hạn.'}`);
  if (r.khuNhanDang.length) console.log(`\n## Khử nhận dạng\n\n${r.khuNhanDang.slice(0, 10).map((x) => `- \`${x.ten}\` — ${x.file.replace(/\\/g, '/')}:${x.line}`).join('\n')}`);
  console.log('\n## Việc cần xác nhận\n');
  console.log('1. Với bảng **chỉ xóa mềm**: thời hạn lưu sau khi đánh dấu xóa là bao lâu, ai / job nào xóa thật (kể cả bản sao lưu).');
  console.log('2. Với bảng **không thấy xóa**: dữ liệu giữ đến bao giờ; nếu phải giữ theo luật chuyên ngành (kế toán, lao động) thì ghi căn cứ đó vào hồ sơ.');
  console.log('3. Ghi kết quả vào Mẫu 10 mục II.5 (lưu trữ) và II.6 (xóa, hủy): `vi-pdpl dpia <thư-mục>` tự chèn phần bằng chứng này.');
  console.log(`\n${lawFooter()}`);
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
  const vaiTro = flag('--role');
  if (!vaiTro) { console.error('Cần --role controller | joint | processor | third-party'); process.exitCode = 2; return; }
  const khaiBao = loadKhaiBao(flag('--declaration') ?? '.');
  const moTa = { hanhVi: flag('--act'), duLieu: flag('--affected'), diaDiem: flag('--where'), hauQua: flag('--impact'), bienPhap: flag('--measures') };
  const md = renderSuCo({ phatHien: parseTime(flag('--detected-at')), vaiTro, loaiDuLieu: (flag('--data') ?? '').split(',').filter(Boolean), khaiBao, moTa, now: flag('--now') ? parseTime(flag('--now')) : new Date() });
  const out = flag('--out');
  if (out && /\.docx$/i.test(out)) {
    // Tệp Word chỉ chứa văn bản để gửi (Mẫu 08); phần "việc phải làm, hạn" vẫn in ra màn hình.
    const at = md.indexOf('# BẢN NHÁP — Mẫu số 08');
    if (at < 0) { console.log(md); console.error('\nVai trò này không phải gửi Mẫu 08 — không ghi tệp .docx.'); process.exitCode = 2; return; }
    console.log(md.slice(0, at).replace(/\n---\s*$/, ''));
    writeOrPrint([{ md: md.slice(at), form: loadMau('08') }], khaiBao, loadMau('08').tieuDe);
    return;
  }
  writeOrPrint([{ md }], khaiBao, 'Sự cố dữ liệu cá nhân');
}

const COMMANDS = {
  audit: cmdAudit, inventory: cmdInventory, collect: cmdThuThap, flows: cmdFlows, 'ai-trace': cmdGoiAi, retention: cmdRetention,
  declare: cmdKhaiBao, dpia: cmdHoSo, 'check-doc': cmdCheckDoc, incident: cmdSuCo,
  snapshot: cmdSnapshot, diff: cmdDiff, scan: cmdScan, law: cmdLaw, explain: cmdExplain,
};

/** Trợ giúp: lệnh chuẩn tiếng Anh, bí danh tiếng Việt lấy từ src/cli-names.js. */
const HELP = [
  ['Hiểu hệ thống', [
    ['audit <dir> [--frontend <dir>]', 'một báo cáo tổng hợp: việc cần làm theo mức ưu tiên, căn cứ, mức phạt tham chiếu, hồ sơ phải làm'],
    ['inventory <dir>', 'bảng, cột chứa dữ liệu cá nhân (C#, SQL, Prisma, TypeORM, JPA, Django, SQLAlchemy)'],
    ['collect <dir>', 'màn hình thu thập dữ liệu cá nhân, camera, định vị, tải tệp'],
    ['flows <dir> [--internal congty.vn]', 'dịch vụ bên ngoài nhận dữ liệu, có xuyên biên giới không'],
    ['ai-trace <dir> [--depth 3]', 'vùng mã đưa dữ liệu vào lệnh gọi AI, có bước che không'],
    ['retention <dir>', 'bảng nào chỉ xóa mềm, có job dọn theo thời hạn không, có chỗ nhận yêu cầu xóa không'],
  ]],
  ['Lập hồ sơ', [
    ['declare <dir>', 'tạo / bổ sung .vi-pdpl/khai-bao.json (phần người khai)'],
    ['dpia <dir> --type processing|transfer', 'bản nháp Mẫu 10 / Mẫu 09; --cover-letter kèm Mẫu 02a / 01a'],
    ['check-doc <file> [--source <dir>]', 'rà hồ sơ .docx / .md: thiếu mục, lệch mã nguồn, lỗi thời'],
  ]],
  ['Giữ hồ sơ khớp mã', [
    ['snapshot <dir> [--frontend <dir>]', 'chụp baseline, commit vào repo'],
    ['diff <dir> [--fail-on update]', 'so với baseline; dùng ở mỗi pull request'],
  ]],
  ['Sự cố, tra cứu', [
    ['incident --role processor --detected-at "08/12/2026 09:30"', 'việc phải làm, hạn 72 giờ, bản nháp Mẫu 08'],
    ['law [key] | law --search "đồng ý"', 'nguyên văn điều khoản'],
    ['scan <path…>', 'CCCD, số điện thoại, token lọt vào mã / log'],
  ]],
];

function printHelp() {
  console.log(`${c.bold('vi-pdpl')} — giữ hồ sơ bảo vệ dữ liệu cá nhân khớp với mã nguồn (Luật 91/2025/QH15, NĐ 356/2025, NĐ 330/2026)\n`);
  for (const [group, rows] of HELP) {
    console.log(c.bold(group));
    for (const [usage, desc] of rows) {
      const name = usage.split(' ')[0];
      const alias = NAMES[name]?.length ? c.gray(` (${NAMES[name].join(', ')})`) : '';
      console.log(`  ${c.cyan(usage)}${alias}\n      ${desc}`);
    }
    console.log('');
  }
  console.log(c.gray('Tên lệnh, cờ, giá trị tiếng Việt cũ vẫn dùng được (vd ho-so, --vai-tro xu-ly). Mọi lệnh có --format text|md|json.'));
  console.log(c.gray('Công cụ hỗ trợ rà soát, không phải tư vấn pháp lý.'));
}

if (COMMANDS[cmd]) COMMANDS[cmd]();
else {
  if (cmd && !['help', '--help', '-h'].includes(cmd)) { console.error(`Không có lệnh "${cmd}".\n`); process.exitCode = 2; }
  printHelp();
}
