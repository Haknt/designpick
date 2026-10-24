import { createSession, waitForSelection } from "./src/session.js";
import { startWebServer } from "./src/web-server.js";
import open from "open";

const variants = [
  {
    id: "v1", label: "A", description: "Chip satırı + nötr sayı",
    html: `<!DOCTYPE html><html><head><style>*{margin:0;padding:0;box-sizing:border-box}:root{--bg:#0D0D0D;--card:#1A1A1A;--border:#2A2A2A;--text:#F5F5F7;--text2:#98989D;--text3:#636366;--warning:#FF9F0A;--danger:#FF453A}body{background:var(--bg);color:var(--text);font-family:-apple-system,system-ui,sans-serif;padding:16px;-webkit-font-smoothing:antialiased}.item{background:var(--card);border:1px solid var(--border);border-radius:10px;padding:12px 14px;margin-bottom:6px;display:flex;gap:12px}.emoji{width:42px;height:42px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:24px}.info{flex:1;min-width:0}.row{display:flex;align-items:center}.name{font-size:14px;font-weight:600}.count{font-size:11px;color:var(--text2);font-weight:500;margin-left:auto}.desc{font-size:12px;color:var(--text3);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.chips{display:flex;gap:4px;margin-top:6px;flex-wrap:wrap}.chip{font-size:10px;padding:2px 7px;border-radius:4px;background:rgba(255,255,255,0.05);color:var(--text3)}.chip-warn{background:rgba(255,159,10,0.1);color:var(--warning)}.chip-danger{background:rgba(255,69,58,0.1);color:var(--danger)}.bar{height:3px;background:#242424;border-radius:2px;margin-top:8px;overflow:hidden}.fill{height:100%;border-radius:2px}</style></head><body><div class="item"><div class="emoji" style="background:rgba(94,92,230,0.18)">🚀</div><div class="info"><div class="row"><span class="name">PE App</span><span class="count">12/18</span></div><div class="desc">Productivity engine iOS & macOS</div><div class="chips"><span class="chip">Teknoloji</span><span class="chip">App Launch</span><span class="chip chip-warn">3 gün</span></div><div class="bar"><div class="fill" style="width:67%;background:#5E5CE6"></div></div></div></div><div class="item"><div class="emoji" style="background:rgba(255,159,10,0.18)">📖</div><div class="info"><div class="row"><span class="name">Blog Yazıları</span><span class="count">3/8</span></div><div class="desc">Haftalık teknik blog gönderileri</div><div class="chips"><span class="chip">İçerik</span></div><div class="bar"><div class="fill" style="width:38%;background:#FF9F0A"></div></div></div></div></body></html>`,
  },
  {
    id: "v2", label: "B", description: "Renkli sayı versiyonu",
    html: `<!DOCTYPE html><html><head><style>*{margin:0;padding:0;box-sizing:border-box}:root{--bg:#0D0D0D;--card:#1A1A1A;--border:#2A2A2A;--text:#F5F5F7;--text3:#636366;--warning:#FF9F0A;--danger:#FF453A}body{background:var(--bg);color:var(--text);font-family:-apple-system,system-ui,sans-serif;padding:16px;-webkit-font-smoothing:antialiased}.item{background:var(--card);border:1px solid var(--border);border-radius:10px;padding:12px 14px;margin-bottom:6px;display:flex;gap:12px}.emoji{width:42px;height:42px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:24px}.info{flex:1;min-width:0}.row{display:flex;align-items:center}.name{font-size:14px;font-weight:600}.desc{font-size:12px;color:var(--text3);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.chips{display:flex;gap:4px;margin-top:6px;flex-wrap:wrap}.chip{font-size:10px;padding:2px 7px;border-radius:4px;background:rgba(255,255,255,0.05);color:var(--text3)}.chip-warn{background:rgba(255,159,10,0.1);color:var(--warning)}.chip-danger{background:rgba(255,69,58,0.1);color:var(--danger)}.bar{height:3px;background:#242424;border-radius:2px;margin-top:8px;overflow:hidden}.fill{height:100%;border-radius:2px}</style></head><body><div class="item"><div class="emoji" style="background:rgba(94,92,230,0.18)">🚀</div><div class="info"><div class="row"><span class="name">PE App</span><span style="font-size:12px;color:#5E5CE6;font-weight:600;margin-left:auto">12/18</span></div><div class="desc">Productivity engine iOS & macOS</div><div class="chips"><span class="chip">Teknoloji</span><span class="chip">App Launch</span><span class="chip chip-warn">3 gün</span></div><div class="bar"><div class="fill" style="width:67%;background:#5E5CE6"></div></div></div></div><div class="item"><div class="emoji" style="background:rgba(255,159,10,0.18)">📖</div><div class="info"><div class="row"><span class="name">Blog Yazıları</span><span style="font-size:12px;color:#FF9F0A;font-weight:600;margin-left:auto">3/8</span></div><div class="desc">Haftalık teknik blog gönderileri</div><div class="chips"><span class="chip">İçerik</span></div><div class="bar"><div class="fill" style="width:38%;background:#FF9F0A"></div></div></div></div></body></html>`,
  },
];

const session = createSession("ProjectListView - Sayı rengi", variants);
const url = await startWebServer();
const pageUrl = `${url}/?session=${session.id}`;
console.log(`\n${pageUrl}\n`);
await open(pageUrl);

console.log("Waiting for selection...");
const resolved = await waitForSelection(session.id);
const result = resolved.result!;

if (result.variantId === "__none__") {
  console.log(`\n✗ Rejected all variants`);
} else {
  console.log(`\n✓ Selected: ${result.variantLabel} — ${result.variantDescription}`);
}
if (result.feedback) console.log(`  Feedback: ${result.feedback}`);
process.exit(0);
