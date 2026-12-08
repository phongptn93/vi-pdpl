// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// Luồng dữ liệu ra dịch vụ bên ngoài: tìm tên miền trong mã + cấu hình, đối chiếu danh mục nhà cung cấp.

import { walk, readSafe } from './files.js';
import { PROVIDERS, IGNORE_HOSTS, INTERNAL_HOSTS } from './providers.js';

const EXTS = new Set(['.cs', '.ts', '.js', '.mjs', '.json', '.yml', '.yaml', '.config', '.xml', '.py', '.env', '.properties']);
const URL_RE = /\b(?:https?|wss?):\/\/([a-z0-9][a-z0-9.-]*\.[a-z]{2,})(?::\d+)?/gi;
const BARE_HOST_RE = /["'`]([a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|io|ai|me|vn|org|app))["'`]/gi;

export const CAN_CU = {
  co: ['L91.xuyen-bien-gioi.cac-truong-hop', 'L91.xuyen-bien-gioi.ho-so-60-ngay', 'ND356.xuyen-bien-gioi.ho-so-dgtd', 'ND330.xuyen-bien-gioi.vi-pham'],
  'tuy-vung': ['L91.xuyen-bien-gioi.cac-truong-hop'],
  khong: [],
  thap: [],
};

/**
 * @param {string} root
 * @returns {{providers: Array<{id,ten,nhom,quocGia,xuyenBienGioi,refs:Array<{file,line}>}>, unknown: Array<{host,refs}>}}
 */
export function flows(root, { internal = [] } = {}) {
  const isInternal = (h) => INTERNAL_HOSTS.test(h) || internal.some((s) => h === s || h.endsWith(`.${s}`));
  const found = new Map();
  const unknown = new Map();
  for (const file of walk(root, EXTS)) {
    const src = readSafe(file);
    if (src === null) continue;
    const lines = src.split('\n');
    lines.forEach((text, i) => {
      const hosts = new Set([...text.matchAll(URL_RE)].map((m) => m[1].toLowerCase()));
      for (const m of text.matchAll(BARE_HOST_RE)) if (/\.(googleapis|azure|amazonaws|openai|anthropic|zalo)/i.test(m[1])) hosts.add(m[1].toLowerCase());
      for (const host of hosts) {
        const p = PROVIDERS.find((x) => x.host.test(host + text.slice(text.indexOf(host) + host.length, text.indexOf(host) + host.length + 30)));
        const ref = { file, line: i + 1 };
        if (p) {
          if (!found.has(p.id)) found.set(p.id, { ...p, host: undefined, hosts: new Set(), refs: [] });
          const e = found.get(p.id);
          e.hosts.add(host);
          e.refs.push(ref);
        } else if (!IGNORE_HOSTS.test(host) && !isInternal(host)) {
          if (!unknown.has(host)) unknown.set(host, []);
          unknown.get(host).push(ref);
        }
      }
    });
  }
  const order = { co: 0, 'tuy-vung': 1, khong: 2, thap: 3 };
  const providers = [...found.values()]
    .map((p) => ({ ...p, hosts: [...p.hosts], canCu: CAN_CU[p.xuyenBienGioi] }))
    .sort((a, b) => order[a.xuyenBienGioi] - order[b.xuyenBienGioi] || b.refs.length - a.refs.length);
  return { providers, unknown: [...unknown.entries()].map(([host, refs]) => ({ host, refs })).sort((a, b) => b.refs.length - a.refs.length) };
}
