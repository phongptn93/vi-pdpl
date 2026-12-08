// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// Điểm THU THẬP dữ liệu cá nhân trên giao diện: ô nhập trong form, tải tệp, camera, định vị.
// Bổ sung cho `inventory` (dữ liệu được LƯU): Mẫu 10 mục II.2 hỏi luồng xử lý, bắt đầu từ chỗ thu thập.
// Hỗ trợ Angular (template + FormGroup/FormBuilder + metadata dialog), React / Vue / HTML thường qua `name=` và `v-model`.
import { relative, sep, basename } from 'node:path';
import { walk, readSafe } from './files.js';
import { classify } from './inventory.js';

const EXTS = new Set(['.html', '.ts', '.tsx', '.jsx', '.vue', '.js']);

/** Tên định danh của ô nhập trong một tệp. Trả về [{name, line, via}]. */
export function fieldsIn(src) {
  const out = [];
  const lineOf = (i) => src.slice(0, i).split('\n').length;
  const push = (name, i, via) => { if (name && /^[A-Za-z_]\w*$/.test(name)) out.push({ name, line: lineOf(i), via }); };
  // Template
  for (const m of src.matchAll(/formControlName\s*=\s*["']([\w.]+)["']/g)) push(m[1], m.index, 'formControlName');
  for (const m of src.matchAll(/\[\(ngModel\)\]\s*=\s*["']([\w.]+)["']/g)) push(m[1].split('.').pop(), m.index, 'ngModel');
  for (const m of src.matchAll(/v-model(?:\.\w+)?\s*=\s*["']([\w.]+)["']/g)) push(m[1].split('.').pop(), m.index, 'v-model');
  for (const m of src.matchAll(/<(?:input|textarea|select|mat-select)\b[^>]*?\bname\s*=\s*["'{]([\w.]+)["'}]/g)) push(m[1], m.index, 'name');
  // FormGroup / FormBuilder: khoá trong group({ key: new FormControl | [ … ] | this.fb.control })
  for (const g of src.matchAll(/(?:new\s+FormGroup|\.group)\s*\(\s*\{/g)) {
    let depth = 1;
    let i = g.index + g[0].length;
    const start = i;
    for (; i < src.length && depth; i++) { if (src[i] === '{') depth++; else if (src[i] === '}') depth--; }
    const body = src.slice(start, i - 1);
    for (const k of body.matchAll(/(?:^|[,{\s])['"]?(\w+)['"]?\s*:\s*(?:new\s+(?:Untyped)?FormControl|\[|this\.\w+\.control|fb\.control)/g)) {
      push(k[1], start + k.index, 'FormGroup');
    }
  }
  // Metadata dialog / form động: { name: 'x', … type|label|validators … }
  for (const m of src.matchAll(/\{[^{}]*?\bname\s*:\s*['"](\w+)['"][^{}]*?\}/g)) {
    if (/\b(type|label|placeholder|validators|required|controlType|inputType)\s*:/.test(m[0])) push(m[1], m.index, 'metadata');
  }
  return out;
}

/** Thiết bị / kênh thu thập đặc biệt trong tệp. */
const DEVICE = [
  { re: /navigator\.geolocation|watchPosition|getCurrentPosition/, loai: 'Vị trí qua dịch vụ định vị', muc: 'nhay-cam', diem: 'h' },
  { re: /getUserMedia\s*\(\s*\{[^}]*video|ImageCapture|<video\b[^>]*autoplay/, loai: 'Camera (có thể chụp hình ảnh cá nhân)', muc: 'co-ban', note: 'Xác nhận: chỉ quét mã hay có chụp người / giấy tờ?' },
  { re: /getUserMedia\s*\(\s*\{[^}]*audio|MediaRecorder/, loai: 'Ghi âm', muc: 'co-ban', note: 'Giọng nói có thể là dữ liệu sinh trắc nếu dùng để nhận dạng' },
  // Chỉ thẻ trong template / JSX — tên kiểu "FileUpload" trong import hay model không phải điểm thu thập.
  { re: /<input\b[^>]*\btype\s*=\s*["']file["']|<(mat-file-upload|ngx-dropzone|p-fileUpload|input-file)\b|accept\s*=\s*["']image\//, loai: 'Tải tệp lên', muc: 'co-ban', note: 'Xác nhận loại tệp: ảnh chân dung, ảnh CCCD, hồ sơ?', template: true },
  { re: /FaceDetector|face-api|faceapi\.|webauthn|navigator\.credentials\.create/, loai: 'Sinh trắc học (khuôn mặt / khoá sinh trắc)', muc: 'nhay-cam', diem: 'đ' },
];

/** Tên component: bỏ hậu tố .component / .template / đuôi tệp — .ts và .html của cùng màn cho cùng tên. */
const componentName = (file) => basename(file).replace(/\.(html|ts|tsx|jsx|vue|js)$/, '').replace(/\.(component|template|page|view)$/, '').replace(/\.(component|template)$/, '');

/** Tên màn hình: thư mục chứa + tên component (bỏ lặp khi trùng tên thư mục). */
function screenOf(file, root) {
  const rel = relative(root, file).split(sep);
  const name = componentName(file);
  const dir = rel.length > 1 ? rel[rel.length - 2] : '';
  return dir && dir !== name ? `${dir}/${name}` : name;
}

/** Ngữ cảnh "đối tượng" để phân loại tên chung (name, phone): tên màn bỏ hậu tố chức năng. user-groups-detail ⇒ user-groups. */
const entityOf = (file) => componentName(file).replace(/[-_.](detail|details|list|dialog|form|edit|create|new|view|page|modal|tab|item)s?$/i, '').replace(/[-_.](detail|list|dialog|form)$/i, '');

/**
 * @returns {Array<{screen,file,field,line,via,loai,muc,diem?,tinCay,note?}>}
 */
export function thuThap(root) {
  const rows = [];
  for (const file of walk(root, EXTS)) {
    if (/\.(module|routes|service|spec|stories|d)\.[jt]s$/.test(file)) continue;
    const src = readSafe(file);
    if (src === null) continue;
    const screen = screenOf(file, root);
    // Ngữ cảnh "con người" cho tên chung (name, phone…): tên màn hình nói về người dùng, nhân viên…
    const entity = entityOf(file);
    const seen = new Set();
    for (const f of fieldsIn(src)) {
      const key = `${f.name}`;
      if (seen.has(key)) continue;
      const k = classify(f.name, { entity });
      if (!k || k.audit) continue;
      seen.add(key);
      rows.push({ screen, file, field: f.name, line: f.line, via: f.via, ...k });
    }
    const isTemplate = /\.(html|tsx|jsx|vue)$/.test(file) || /template\s*:\s*`/.test(src);
    for (const d of DEVICE) {
      if (d.template && !isTemplate) continue;
      const m = d.re.exec(src);
      if (m) rows.push({ screen, file, field: `(${d.loai})`, line: src.slice(0, m.index).split('\n').length, via: 'thiet-bi', loai: d.loai, muc: d.muc, ...(d.diem ? { diem: d.diem } : {}), tinCay: 'trung-binh', ...(d.note ? { note: d.note } : {}) });
    }
  }
  // Một màn hình có cả .html và .ts: gộp trùng theo (màn, trường).
  const uniq = new Map();
  for (const r of rows) if (!uniq.has(`${r.screen}|${r.field}`)) uniq.set(`${r.screen}|${r.field}`, r);
  return [...uniq.values()];
}
