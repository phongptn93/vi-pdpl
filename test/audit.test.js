import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { audit, PHAT, TRAN } from '../src/audit.js';
import { auditMarkdown } from '../src/audit-render.js';
import { LAW, cite } from '../src/law/index.js';

function fixture(files) {
  const dir = mkdtempSync(join(tmpdir(), 'vi-pdpl-audit-'));
  for (const [p, c] of Object.entries(files)) {
    mkdirSync(join(dir, p, '..'), { recursive: true });
    writeFileSync(join(dir, p), c);
  }
  return dir;
}

const APP = {
  'Plugins/App/Entities/Customer.cs': 'public class Customer : BaseEntity, ISoftDeletedEntity { public bool IsDeleted { get; set; } public string Email { get; set; } public string PhoneNumber { get; set; } }',
  'Plugins/App/Entities/Base.cs': 'public interface ISoftDeletedEntity { bool IsDeleted { get; set; } }',
  'Gateway/OpenAiAdapter.cs': 'public class OpenAiAdapter { const string U = "https://api.openai.com/v1"; }',
  'deploy/run.yaml': 'REGION: asia-southeast1\n',
};

test('audit: dữ liệu ra nước ngoài + không che AI + xóa mềm + không đồng ý ⇒ các việc đúng, xếp mức cao trước', () => {
  const r = audit(fixture(APP));
  const ids = r.viec.map((v) => v.id);
  for (const id of ['xuyen-bien-gioi', 'dgtd-xu-ly', 'luu-tru-xoa', 'dong-y', 'yeu-cau-chu-the']) assert.ok(ids.includes(id), `thiếu ${id}: ${ids}`);
  const order = { cao: 0, 'trung-binh': 1, thap: 2 };
  assert.deepEqual(r.viec.map((v) => order[v.muc]), [...r.viec.map((v) => order[v.muc])].sort((a, b) => a - b));
  assert.ok(r.tomTat.vungHaTang.includes('asia-southeast1'));
  assert.deepEqual(r.hoSo.map((h) => h.mau), ['Mẫu 09', 'Mẫu 10']);
});

test('audit: có bản ghi đồng ý trong mã thì không báo thiếu đồng ý; mọi căn cứ và điều phạt đều có trong kho', () => {
  const r = audit(fixture({ ...APP, 'Plugins/App/Entities/AiChannelConsent.cs': 'public class AiChannelConsent : BaseEntity { public string SenderName { get; set; } }' }));
  assert.ok(!r.viec.some((v) => v.id === 'dong-y'));
  const full = audit(fixture(APP));
  for (const v of full.viec) {
    for (const k of v.canCu) assert.ok(LAW[k], `${v.id}: thiếu ${k}`);
    for (const p of v.phat) { assert.ok(LAW[p.canCu], `${v.id}: thiếu ${p.canCu}`); assert.ok(p.min > 0 && p.max >= p.min); }
  }
  for (const p of Object.values(PHAT)) assert.ok(LAW[p.canCu], p.canCu);
  for (const t of Object.values(TRAN)) assert.ok(LAW[t.canCu], t.canCu);
});

test('audit: mức phạt khớp nguyên văn điều khoản trong kho (không gõ nhầm số)', () => {
  const text = (k) => LAW[k].nguyenVan;
  assert.match(text(PHAT.xbgLap.canCu), /30\.000\.000 đồng đến 50\.000\.000 đồng/);
  assert.match(text(PHAT.xbgHopDong.canCu), /50\.000\.000 đồng đến 100\.000\.000 đồng/);
  assert.match(text(PHAT.dgtd.canCu), /20\.000\.000 đồng đến 30\.000\.000 đồng/);
  assert.match(text(PHAT.luuTru.canCu), /20\.000\.000 đồng đến 40\.000\.000 đồng/);
  assert.match(text(PHAT.xoa.canCu), /30\.000\.000 đồng đến 50\.000\.000 đồng/);
  assert.match(text(PHAT.yeuCauXoa.canCu), /30\.000\.000 đồng đến 40\.000\.000 đồng/);
  assert.match(text(PHAT.yeuCauPhanHoi.canCu), /10\.000\.000 đồng đến 20\.000\.000 đồng/);
  assert.match(text(PHAT.dongY.canCu), /30\.000\.000 đồng đến 50\.000\.000 đồng/);
});

test('audit: thư mục không có dữ liệu cá nhân ⇒ không có việc, không bịa hồ sơ; báo cáo Markdown dựng được', () => {
  const r = audit(fixture({ 'src/util.cs': 'public class Util { public int Add(int a, int b) => a + b; }' }));
  assert.deepEqual(r.viec, []);
  assert.deepEqual(r.hoSo, []);
  const md = auditMarkdown(r, { cite, disclaimer: '> d', footer: 'f' });
  assert.match(md, /Không thấy việc nào/);
  assert.match(md, /Điều công cụ không thấy/);
});

test('audit: báo cáo Markdown có bảng việc, mức phạt và căn cứ', () => {
  const r = audit(fixture(APP));
  const md = auditMarkdown(r, { cite, disclaimer: '> d', footer: 'f' });
  assert.match(md, /\| # \| Mức \| Vấn đề \|/);
  assert.match(md, /30–50 triệu/);
  assert.match(md, /Điều 56 khoản 1/);
  assert.match(md, /\*\*Căn cứ:\*\*/);
});
