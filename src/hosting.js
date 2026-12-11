// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// Hạ tầng đặt ở đâu: đọc vùng (region) của đám mây trong cấu hình triển khai (k8s, Terraform, Bicep, CI, tệp cấu hình)
// và máy chủ SMTP khai trong cấu hình. Đây là thứ `flows` không thấy: nó chỉ tìm tên miền dạng URL trong mã, trong khi
// "dữ liệu nằm ở đâu" nằm ở dòng `region: asia-southeast1`, và "thư gửi qua ai" nằm ở `Smtp:Host`.
//
// Chỉ đọc cấu hình trong repo. Cấu hình lúc chạy (biến môi trường của máy chủ thật, giá trị tenant nhập trong cơ sở dữ liệu)
// thì không thấy — kết quả nói rõ "theo cấu hình trong mã", người phụ trách xác nhận môi trường thật.
import { relative } from 'node:path';
import { walk, readSafe } from './files.js';

const EXTS = new Set(['.yaml', '.yml', '.json', '.tf', '.bicep', '.sh', '.ps1', '.env', '.config', '.toml', '.properties', '.cs']);

/** Vùng đã biết: mã → [nơi đặt, quốc gia]. Vùng lạ vẫn được báo, chỉ không có tên nơi đặt. */
const REGIONS = {
  gcp: {
    'asia-southeast1': ['Singapore', 'Singapore'], 'asia-southeast2': ['Jakarta', 'Indonesia'], 'asia-east1': ['Chương Hóa', 'Đài Loan'],
    'asia-east2': ['Hồng Kông', 'Hồng Kông'], 'asia-northeast1': ['Tokyo', 'Nhật Bản'], 'asia-northeast3': ['Seoul', 'Hàn Quốc'],
    'asia-south1': ['Mumbai', 'Ấn Độ'], 'australia-southeast1': ['Sydney', 'Úc'], 'us-central1': ['Iowa', 'Hoa Kỳ'], 'us-east1': ['Nam Carolina', 'Hoa Kỳ'],
    'us-east4': ['Bắc Virginia', 'Hoa Kỳ'], 'us-west1': ['Oregon', 'Hoa Kỳ'], 'europe-west1': ['Bỉ', 'Bỉ'], 'europe-west4': ['Hà Lan', 'Hà Lan'],
    'europe-west3': ['Frankfurt', 'Đức'], 'europe-west2': ['London', 'Anh'],
  },
  azure: {
    southeastasia: ['Singapore', 'Singapore'], eastasia: ['Hồng Kông', 'Hồng Kông'], eastus: ['Virginia', 'Hoa Kỳ'], eastus2: ['Virginia', 'Hoa Kỳ'],
    westus: ['California', 'Hoa Kỳ'], westus2: ['Washington', 'Hoa Kỳ'], westus3: ['Arizona', 'Hoa Kỳ'], centralus: ['Iowa', 'Hoa Kỳ'],
    westeurope: ['Hà Lan', 'Hà Lan'], northeurope: ['Ireland', 'Ireland'], japaneast: ['Tokyo', 'Nhật Bản'], japanwest: ['Osaka', 'Nhật Bản'],
    australiaeast: ['Sydney', 'Úc'], centralindia: ['Pune', 'Ấn Độ'], southindia: ['Chennai', 'Ấn Độ'], koreacentral: ['Seoul', 'Hàn Quốc'],
    uksouth: ['London', 'Anh'], francecentral: ['Paris', 'Pháp'], germanywestcentral: ['Frankfurt', 'Đức'],
  },
  aws: {
    'ap-southeast-1': ['Singapore', 'Singapore'], 'ap-southeast-2': ['Sydney', 'Úc'], 'ap-southeast-3': ['Jakarta', 'Indonesia'],
    'ap-east-1': ['Hồng Kông', 'Hồng Kông'], 'ap-northeast-1': ['Tokyo', 'Nhật Bản'], 'ap-northeast-2': ['Seoul', 'Hàn Quốc'], 'ap-south-1': ['Mumbai', 'Ấn Độ'],
    'us-east-1': ['Bắc Virginia', 'Hoa Kỳ'], 'us-east-2': ['Ohio', 'Hoa Kỳ'], 'us-west-2': ['Oregon', 'Hoa Kỳ'], 'eu-west-1': ['Ireland', 'Ireland'],
    'eu-central-1': ['Frankfurt', 'Đức'], 'eu-west-2': ['London', 'Anh'],
  },
};

const PATTERNS = [
  ['gcp', /\b(?:asia|us|europe|australia|southamerica|northamerica|me|africa)-[a-z]+\d{1,2}\b/g],
  ['aws', /\b(?:us|eu|ap|sa|ca|me|af)-(?:east|west|south|north|central|southeast|northeast)-\d\b/g],
  ['azure', /\b(?:southeastasia|eastasia|eastus2?|westus[23]?|centralus|northcentralus|southcentralus|westeurope|northeurope|japaneast|japanwest|australiaeast|centralindia|southindia|koreacentral|uksouth|francecentral|germanywestcentral|swedencentral|uaenorth|brazilsouth|canadacentral)\b/g],
];
const PROVIDER_LABEL = { gcp: 'Google Cloud', azure: 'Microsoft Azure', aws: 'Amazon Web Services' };

/** Dòng phải nói về vùng / vị trí triển khai, nếu không "us-east" trong một đoạn văn bản bất kỳ cũng bị tính. */
const CONTEXT = /region|location|zone|--location|--region|datacenter|\bdc\b/i;

/** Nhà cung cấp đám mây đặt tại Việt Nam, nhận ra qua tên miền / tên trong cấu hình triển khai. */
const VN_HOSTING = [
  ['Viettel IDC / Viettel Cloud', /viettelidc|viettel-?cloud|viettelcloud/i],
  ['VNPT / VNPT IDC', /vnpt-?idc|vnptcloud|vnpt\.vn|vnpt-?cloud/i],
  ['FPT Cloud', /fptcloud|fpt-?cloud|fptcloud\.com/i],
  ['CMC Cloud', /cmccloud|cmc-?telecom/i],
  ['VNG Cloud', /vngcloud|vng-?cloud/i],
  ['Bizfly Cloud', /bizflycloud|bizfly/i],
  ['Mobifone / CMC / Nhân Hòa', /nhanhoa|mobifone-?idc/i],
];

/** Máy chủ SMTP khai trong cấu hình: `Smtp:Host`, `SmtpHost`, `smtp.xxx.yyy`. */
const SMTP_KEY = /\b(?:Smtp(?:__|:|\.)?Host|SmtpHost|smtp[_-]?host|MAIL_HOST|EMAIL_HOST)\b[\s"':=]+([A-Za-z0-9][A-Za-z0-9.-]*\.[a-z]{2,})/i;
const SMTP_HOST = /\b(smtp(?:-relay|-mail)?\.[a-z0-9.-]+\.[a-z]{2,})\b/i;
const SMTP_KNOWN = [
  [/smtp\.gmail\.com|smtp-relay\.gmail\.com/i, 'Google Workspace (Gmail SMTP)', 'gmail-smtp'],
  [/smtp\.office365\.com|\.mail\.protection\.outlook\.com|smtp-mail\.outlook\.com/i, 'Microsoft 365 (Exchange Online)', 'o365-smtp'],
  [/sendgrid\.net/i, 'SendGrid (Twilio)', 'sendgrid'],
  [/mailgun\.org|mailgun\.net/i, 'Mailgun', 'mailgun'],
  [/amazonaws\.com/i, 'Amazon SES', 'ses'],
  [/zoho\.(com|eu)/i, 'Zoho Mail', 'zoho'],
  [/mail\.(?:vn|vnpt|viettel|fpt)\b|\.vn$/i, 'Nhà cung cấp trong nước (.vn)', 'vn'],
];
const PLACEHOLDER = /^(?:localhost|example\.(?:com|org)|your|host|mail\.example|smtp\.example|\$\{)/i;

/**
 * @param {string} root
 * @returns {{ vung: Array<{nhaCungCap:string, ten:string, vung:string, noi:string|null, quocGia:string|null, trongNuoc:boolean, refs:Array<{file,line}>}>, trongNuoc: Array<{ten:string, refs:Array}>, smtp: Array<{host:string, dichVu:string, id:string|null, refs:Array}> }}
 */
export function hosting(root) {
  const vung = new Map();
  const vn = new Map();
  const smtp = new Map();
  const dungEmail = [];

  for (const file of walk(root, EXTS)) {
    const src = readSafe(file);
    if (src === null) continue;
    const isInfra = /\.(tf|bicep)$/i.test(file);
    const isCode = file.endsWith('.cs');
    const rel = relative(root, file);
    src.split('\n').forEach((text, i) => {
      const ref = { file: rel, line: i + 1 };
      if (/^\s*(\/\/|\*|#\s*$)/.test(text) && !isInfra) return;

      // Vùng chỉ lấy ở tệp cấu hình / hạ tầng, không lấy trong mã C# (chuỗi vùng trong mã thường là ví dụ, test).
      if (!isCode && (isInfra || CONTEXT.test(text))) {
        for (const [prov, re] of PATTERNS) {
          for (const m of text.matchAll(re)) {
            const code = m[0].toLowerCase();
            // gcp: chỉ nhận vùng quen biết hoặc đúng dạng `xxx-yyyN`; azure / aws có danh sách riêng nên không cần thêm.
            if (prov === 'gcp' && !REGIONS.gcp[code] && !/^(?:asia|us|europe|australia|southamerica|northamerica|me|africa)-[a-z]+\d{1,2}$/.test(code)) continue;
            const known = REGIONS[prov][code];
            const key = `${prov}|${code}`;
            if (!vung.has(key)) vung.set(key, { nhaCungCap: prov, ten: PROVIDER_LABEL[prov], vung: code, noi: known?.[0] ?? null, quocGia: known?.[1] ?? null, trongNuoc: false, refs: [] });
            vung.get(key).refs.push(ref);
          }
        }
      }

      if (!isCode) {
        for (const [ten, re] of VN_HOSTING) if (re.test(text)) { if (!vn.has(ten)) vn.set(ten, []); vn.get(ten).push(ref); }
      }

      // Mã có gửi email (để báo "có gửi thư nhưng máy chủ không khai trong repo"). Máy chủ SMTP chỉ đọc ở tệp cấu hình:
      // trong mã, tên thuộc tính như `c.SmtpHost` trông giống một địa chỉ.
      if (isCode && /new\s+SmtpClient\s*\(|\bMailKit\b|\bSendGridClient\b|\bSmtpClient\b\s+\w+/.test(text)) dungEmail.push(ref);
      const km = isCode ? null : SMTP_KEY.exec(text);
      const host0 = km ? km[1] : !isCode ? SMTP_HOST.exec(text)?.[1] : null;
      const host = host0 && !/[A-Z]/.test(host0) ? host0 : null; // tên máy chủ thật viết chữ thường; `Smtp.Host` là biểu thức
      if (host && !PLACEHOLDER.test(host)) {
        const known = SMTP_KNOWN.find(([re]) => re.test(host));
        if (!smtp.has(host.toLowerCase())) smtp.set(host.toLowerCase(), { host: host.toLowerCase(), dichVu: known?.[1] ?? 'Máy chủ thư riêng / chưa nhận ra', id: known?.[2] ?? null, refs: [] });
        smtp.get(host.toLowerCase()).refs.push(ref);
      }
    });
  }

  const cap = (list) => list.slice(0, 5);
  return {
    vung: [...vung.values()].map((v) => ({ ...v, refs: cap(v.refs) })).sort((a, b) => b.refs.length - a.refs.length || a.vung.localeCompare(b.vung)),
    trongNuoc: [...vn].map(([ten, refs]) => ({ ten, refs: cap(refs) })),
    smtp: [...smtp.values()].map((s) => ({ ...s, refs: cap(s.refs) })),
    dungEmail: cap(dungEmail),
  };
}

/** Vùng đã dò cho một dịch vụ trong danh mục `flows` (id như `cloud-run`, `azure-sql`, `s3`): theo đám mây của dịch vụ. */
export function regionFor(providerId, found) {
  if (!found?.vung?.length) return null;
  const cloud = /^(cloud-run|gcs|bigquery|pubsub|vertex|gemini|fcm)$/.test(providerId) ? 'gcp'
    : /^(azure-|powerbi|logic-apps|teams|o365|app-insights|azure-openai)/.test(providerId) ? 'azure'
      : /^(s3|bedrock|ses)$/.test(providerId) ? 'aws' : null;
  if (!cloud) return null;
  const list = found.vung.filter((v) => v.nhaCungCap === cloud);
  if (!list.length) return null;
  return list.map((v) => (v.noi ? `${v.vung} (${v.noi}, ${v.quocGia})` : v.vung)).join('; ');
}
