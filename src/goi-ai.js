// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// Khoanh vùng dữ liệu đi vào lệnh gọi AI (LLM) — HỖ TRỢ người đọc mã, KHÔNG kết luận thay.
//
// Biết chắc "gửi gì" cần lần dòng dữ liệu (taint analysis) và cả dữ liệu lúc chạy (người dùng gõ gì).
// Ở đây làm phần tất định được:
//   1. Điểm gọi: tệp chứa tên miền nhà cung cấp LLM, SDK LLM, hoặc phần ảnh / tệp đính kèm của request.
//   2. Lần ngược N tầng: tệp nhắc tới lớp / interface khai báo trong tệp điểm gọi (C#, TS, Java, Python).
//   3. Trong vùng đó: định danh mang dáng dữ liệu cá nhân (dùng `classify`), có gửi ảnh / tệp không,
//      có hàm che dữ liệu cá nhân không (tách khỏi hàm chỉ che bí mật như token / mật khẩu).
import { relative } from 'node:path';
import { walk, readSafe } from './files.js';
import { PROVIDERS } from './providers.js';
import { classify } from './inventory.js';

const EXTS = new Set(['.cs', '.ts', '.js', '.mjs', '.py', '.java', '.kt', '.go']);
const LLM_HOSTS = PROVIDERS.filter((p) => p.nhom === 'llm');
const SDK = /\b(new\s+(OpenAI|Anthropic|AzureOpenAIClient|OpenAIClient|AnthropicClient|ChatOpenAI|ChatAnthropic|GoogleGenerativeAI)\b|chat\.completions\.create|messages\.create|generateContent\s*\(|GenerativeModel\s*\(|ChatCompletion\.create|IChatClient|IChatCompletionService|Kernel\.CreateBuilder)/;
const MULTIMODAL = /(image_url|input_image|ImageBlock|Base64Image|inline_?[dD]ata|"type"\s*:\s*"image"|data:\$?\{?[\w.]*[mM]edia[tT]ype|application\/pdf)/;
const REDACT_FN = /\b(\w*(?:Redact|Mask|Anonymi[sz]e|Pseudonymi[sz]e|Tokeni[sz]e|Scrub|Deidentif\w*|Pii\w*Filter|StripPii)\w*)\s*\(/g;

/** Phép thay thế nội dung: thân hàm phải làm việc này thì mới là "che". Tên hàm hay tên biến có chữ Mask / Pii thì chưa đủ. */
const REPLACE_OP = /\.Replace\s*\(|Regex\.|\.replace\s*\(|re\.sub\s*\(|\.sub\s*\(|\.gsub\s*\(|new\s+string\s*\(\s*['"]\*|['"]\*{2,}['"]|\bToken\s*\(|\.Substring\s*\(/;
const PII_WORDS = /(phone|email|cccd|cmnd|fullname|hoten|sodienthoai|identity\s*number|national\s*id|personal\s*data|du\s*lieu\s*ca\s*nhan|dữ liệu cá nhân|số điện thoại)/i;

/** Thân hàm bắt đầu tại `from`: khối {…} cân ngoặc, hoặc biểu thức sau => đến dấu ; — null nếu không thấy. */
function functionBody(src, from) {
  const sig = /\)\s*(?:where[^{=]*)?(\{|=>)/g;
  sig.lastIndex = from;
  const m = sig.exec(src);
  if (!m || m.index - from > 400) return null;
  if (m[1] === '=>') {
    const end = src.indexOf(';', m.index);
    return src.slice(m.index, end < 0 ? m.index + 600 : end);
  }
  let depth = 0;
  for (let i = m.index + m[0].length - 1; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(m.index, i + 1);
  }
  return src.slice(m.index, m.index + 3000);
}
const SECRET_ONLY = /(secret|token|apikey|api_key|password|credential|cipher)/i;
/** "Tokenize" là thay bằng mã tạm, không phải token bí mật: bỏ khỏi chuỗi trước khi xét chữ "token". */
const secretish = (text) => SECRET_ONLY.test(String(text).replace(/Tokeni[sz]w*/gi, ''));
const DECL = /\b(?:class|interface|record|struct)\s+([A-Z]\w{3,})/g;
const IDENT = /\b([A-Za-z_][A-Za-z0-9_]{2,})\b/g;

function callSites(files, contents) {
  const sites = new Map();
  for (const f of files) {
    const src = contents.get(f);
    const providers = LLM_HOSTS.filter((p) => p.host.test(src)).map((p) => p.ten);
    const sdk = SDK.test(src);
    if (providers.length || sdk) sites.set(f, { providers, sdk, multimodal: MULTIMODAL.test(src) });
  }
  return sites;
}

/** Chỉ mục: tệp → tập định danh viết hoa (tên kiểu). Dựng một lần, tra giao nhau thay vì chạy regex lớn. */
function typeIndex(files, contents) {
  const idx = new Map();
  for (const f of files) idx.set(f, new Set(contents.get(f).match(/\b[A-Z]\w{3,}\b/g) ?? []));
  return idx;
}

/**
 * Tệp nhắc tới lớp khai báo trong `from` — một tầng "ai gọi tôi".
 * Bỏ tên kiểu xuất hiện ở quá nhiều tệp (BaseService, IRepository…): lần theo chúng kéo cả dự án vào vùng.
 */
function callers(from, files, contents, exclude, idx, common) {
  const names = new Set();
  for (const f of from) {
    const src = contents.get(f);
    for (const m of src.matchAll(DECL)) names.add(m[1]);
    // Nơi gọi thường chỉ thấy interface (DI): `class LlmGateway : ILlmGateway` ⇒ lần theo cả ILlmGateway.
    for (const m of src.matchAll(/\b(?:class|record|struct)\s+\w+(?:<[^>]*>)?(?:\([^)]*\))?\s*(?::|extends|implements)\s*([^{]+)\{/g)) {
      for (const b of m[1].match(/\b[A-Z]\w{3,}\b/g) ?? []) if (!/^(Base|Object|Exception|Controller|ControllerBase|Profile|Attribute)$/.test(b)) names.add(b);
    }
  }
  for (const n of common) names.delete(n);
  if (!names.size) return new Set();
  const out = new Set();
  for (const f of files) {
    if (exclude.has(f)) continue;
    const ids = idx.get(f);
    for (const n of names) if (ids.has(n)) { out.add(f); break; }
  }
  return out;
}

function personalIdents(src) {
  const found = new Map();
  for (const m of src.matchAll(IDENT)) {
    if (found.has(m[1])) continue;
    const k = classify(m[1], { entity: '' });
    if (k && !k.audit && k.muc !== 'xac-thuc') found.set(m[1], { ...k, line: src.slice(0, m.index).split('\n').length });
  }
  return found;
}

/**
 * @param {string} root
 * @param {{depth?:number}} opts
 */
export function goiAi(root, { depth = 4 } = {}) {
  const files = [...walk(root, EXTS)];
  const contents = new Map();
  for (const f of files) { const s = readSafe(f); if (s !== null) contents.set(f, s); }
  const live = files.filter((f) => contents.has(f));
  const sites = callSites(live, contents);
  const idx = typeIndex(live, contents);
  const df = new Map();
  for (const ids of idx.values()) for (const n of ids) df.set(n, (df.get(n) ?? 0) + 1);
  const limit = Math.max(15, Math.ceil(live.length * 0.08));
  const common = new Set([...df].filter(([, c]) => c > limit).map(([n]) => n));

  // Lần ngược theo tầng.
  const layers = [new Set(sites.keys())];
  const seen = new Set(sites.keys());
  for (let d = 1; d <= depth; d++) {
    const next = callers(layers[d - 1], live, contents, seen, idx, common);
    if (!next.size) break;
    next.forEach((f) => seen.add(f));
    layers.push(next);
  }

  const zone = [...seen];
  const declIdx = new Map();
  for (const f of live) for (const m of contents.get(f).matchAll(DECL)) (declIdx.get(m[1]) ?? declIdx.set(m[1], []).get(m[1])).push(f);
  // Tệp cài đặt của một interface (DI chỉ nhắc interface, cài đặt nằm tệp khác): tên cơ sở → các tệp khai báo lớp dẫn xuất từ nó.
  const implIdx = new Map();
  for (const f of live) {
    for (const m of contents.get(f).matchAll(/\b(?:class|record|struct)\s+\w+(?:<[^>]*>)?(?:\([^)]*\))?\s*:\s*([^{]+)\{/g)) {
      for (const b of m[1].match(/\b[A-Z]\w{3,}\b/g) ?? []) (implIdx.get(b) ?? implIdx.set(b, []).get(b)).push(f);
    }
  }
  const idents = [];
  const redactors = new Map();
  let multimodal = false;
  for (const f of zone) {
    const src = contents.get(f);
    if (MULTIMODAL.test(src)) multimodal = true;
    for (const [name, k] of personalIdents(src)) idents.push({ file: relative(root, f), name, line: k.line, loai: k.loai, muc: k.muc, diem: k.diem });
    for (const m of src.matchAll(REDACT_FN)) {
      if (declIdx.has(m[1])) continue; // tên lớp (hàm khởi tạo), không phải hàm che
      if (!redactors.has(m[1])) redactors.set(m[1], { name: m[1], file: relative(root, f), chiBiMat: SECRET_ONLY.test(m[1]) || SECRET_ONLY.test(src.slice(Math.max(0, m.index - 600), m.index)) });
    }
  }
  // Bước che thường nằm ở lớp mà cổng gọi AI gọi XUỐNG (một bộ lọc / guard được tiêm vào), không phải ở nơi gọi cổng.
  // Vùng ở trên chỉ lần ngược lên trên, nên thêm một tầng xuống: kiểu được nhắc tới trong tệp điểm gọi và tệp gọi trực tiếp chúng.
  const below = new Set();
  for (const f of [...layers[0], ...(layers[1] ?? [])]) {
    for (const n of idx.get(f) ?? []) {
      if (common.has(n)) continue;
      for (const g of [...(declIdx.get(n) ?? []), ...(implIdx.get(n) ?? [])]) if (!seen.has(g)) below.add(g);
    }
  }
  for (const f of below) {
    for (const m of contents.get(f).matchAll(REDACT_FN)) {
      if (declIdx.has(m[1])) continue; // tên lớp (hàm khởi tạo), không phải hàm che
      if (!redactors.has(m[1])) redactors.set(m[1], { name: m[1], file: relative(root, f), chiBiMat: false });
    }
  }
  // Hàm che: tìm định nghĩa, phân loại theo BẰNG CHỨNG trong thân định nghĩa.
  //   ca-nhan: nhắc tới loại dữ liệu cá nhân (điện thoại, email, CCCD, tên…) · bi-mat: chỉ token / mật khẩu · khac: không rõ.
  // Chỉ "ca-nhan" mới được tính là có che dữ liệu cá nhân — tên hàm chứa "Scrub/Mask" chưa đủ.
  for (const r of redactors.values()) {
    const def = live.find((f) => new RegExp(`\\b(static\\s+)?[\\w<>\\[\\]?]+\\s+${r.name}\\s*\\(|function\\s+${r.name}\\b|def\\s+${r.name}\\b`).test(contents.get(f)));
    const src = def ? contents.get(def) : '';
    // Hai bằng chứng, cả hai bắt buộc để tính là che dữ liệu cá nhân:
    //   1. THÂN HÀM thật sự thay thế nội dung (Replace / Regex / sub …): hàm chỉ gắn thẻ theo dõi mà tên có chữ "Mask" thì không che gì;
    //   2. mẫu nhận dạng nói về dữ liệu cá nhân (điện thoại, email, CCCD…), nằm trong thân hàm hoặc trong tệp (mẫu thường khai báo PHÍA TRÊN hàm).
    const at = def ? src.search(new RegExp(`\\b${r.name}\\s*\\(`)) : -1;
    const fnBody = def && at >= 0 ? functionBody(src, at) : null;
    const acts = fnBody ? REPLACE_OP.test(fnBody) : false;
    const body = src.length < 12000 ? src : at >= 0 ? src.slice(Math.max(0, at - 2500), at + 2500) : '';
    r.dinhNghia = def ? relative(root, def) : null;
    r.loai = acts && PII_WORDS.test(`${fnBody}\n${body}`) ? 'ca-nhan'
      : secretish(body) || secretish(r.name) ? 'bi-mat' : 'khac';
    r.chiBiMat = r.loai === 'bi-mat';
  }
  return {
    diemGoi: [...sites].map(([f, s]) => ({ file: relative(root, f), ...s })),
    tang: layers.map((l) => l.size),
    vung: zone.length,
    multimodal,
    dinhDanh: idents,
    hamChe: [...redactors.values()],
    coCheDuLieuCaNhan: [...redactors.values()].some((r) => r.loai === 'ca-nhan'),
  };
}
