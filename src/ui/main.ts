import { App } from "@modelcontextprotocol/ext-apps";

interface Variant {
  id: string;
  label: string;
  description: string;
  html: string;
}

const app = new App({ name: "designpick", version: "0.3.0" }, {});

let variants: Variant[] = [];
let selectedId: string | null = null;
let dislikedIds = new Set<string>();
let rejectMode = false;

const grid = document.getElementById("variantGrid")!;
const descriptionEl = document.getElementById("description")!;
const confirmBar = document.getElementById("confirmBar")!;
const confirmLabel = document.getElementById("confirmLabel")!;
const feedbackInput = document.getElementById("feedbackInput") as HTMLTextAreaElement;
const doneEl = document.getElementById("done")!;
const rejectSection = document.querySelector(".reject-section") as HTMLElement;

// --- Receive variants from tool input ---

function loadVariants(args: Record<string, unknown>) {
  const rawVariants = args.variants as Array<{
    label: string;
    description?: string;
    html: string;
  }>;
  if (!rawVariants) return;

  variants = rawVariants.map((v, i) => ({
    id: `v${i + 1}`,
    label: v.label,
    description: v.description || "",
    html: v.html,
  }));

  if (args.description) {
    descriptionEl.textContent = args.description as string;
  }

  render();
}

app.ontoolinput = (params: { arguments?: Record<string, unknown> }) => {
  if (params.arguments) {
    loadVariants(params.arguments);
  }
};

// Fallback: parse variants from tool result text content
app.ontoolresult = (params: {
  content?: Array<{ type: string; text?: string }>;
  structuredContent?: Record<string, unknown>;
}) => {
  if (variants.length > 0) return;

  // Try structuredContent first
  if (params.structuredContent?.variants) {
    loadVariants(params.structuredContent as Record<string, unknown>);
    return;
  }

  // Try parsing from text content
  if (params.content) {
    for (const item of params.content) {
      if (item.type === "text" && item.text) {
        try {
          const data = JSON.parse(item.text);
          if (data.variants) {
            loadVariants(data);
            return;
          }
        } catch {}
      }
    }
  }
};

// --- Render ---

function render() {
  grid.innerHTML = "";

  const html = variants[0]?.html || "";
  const isWide =
    (html.includes("sidebar") || html.includes("panel")) &&
    (html.includes("display:flex") || html.includes("display: flex"));
  grid.className = isWide ? "grid" : "grid two-col";

  for (const v of variants) {
    const sel = selectedId === v.id;
    const dis = dislikedIds.has(v.id);
    const div = document.createElement("div");
    div.className =
      "variant-card" + (sel ? " selected" : "") + (dis ? " disliked" : "");

    div.innerHTML =
      '<div class="variant-header">' +
      '<div class="variant-info">' +
      '<span class="variant-label">' +
      v.label +
      "</span>" +
      '<span class="variant-desc">' +
      v.description +
      "</span>" +
      "</div>" +
      '<div class="variant-actions">' +
      '<button class="dislike-btn' +
      (dis ? " active" : "") +
      '" data-action="dislike" data-id="' +
      v.id +
      '" title="Dislike">&#x2717;</button>' +
      '<button class="pick-btn' +
      (sel ? " active" : "") +
      '" data-action="pick" data-id="' +
      v.id +
      '">' +
      (sel ? "Selected" : "Pick") +
      "</button>" +
      "</div>" +
      "</div>" +
      '<div class="variant-preview">' +
      '<iframe srcdoc="' +
      escapeAttr(injectSizer(v.html, v.id)) +
      '" sandbox="allow-scripts"></iframe>' +
      "</div>";

    grid.appendChild(div);
  }
}

function escapeAttr(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Inject sizing script into variant HTML so iframe reports its content dimensions
function injectSizer(html: string, variantId: string): string {
  const script =
    '<script>' +
    'window.addEventListener("load",function(){' +
    'var b=document.body;var d=document.documentElement;' +
    'var w=Math.max(b.scrollWidth,b.offsetWidth,d.scrollWidth,d.offsetWidth);' +
    'var h=Math.max(b.scrollHeight,b.offsetHeight,d.scrollHeight,d.offsetHeight);' +
    'window.parent.postMessage({type:"dp-size",id:"' + variantId + '",w:w,h:h},"*");' +
    '});' +
    '<\/script>';
  if (html.includes("</body>")) {
    return html.replace("</body>", script + "</body>");
  }
  return html + script;
}

// Listen for size reports from iframes and apply scaling
window.addEventListener("message", (e: MessageEvent) => {
  if (!e.data || e.data.type !== "dp-size") return;

  const iframes = document.querySelectorAll(".variant-preview iframe") as NodeListOf<HTMLIFrameElement>;
  for (const iframe of iframes) {
    if (iframe.contentWindow === e.source) {
      const preview = iframe.parentElement as HTMLElement;
      const contentW = e.data.w as number;
      const contentH = e.data.h as number;
      const containerW = preview.clientWidth;

      iframe.style.width = contentW + "px";
      iframe.style.height = contentH + "px";

      const scale = Math.min(containerW / contentW, 1);
      iframe.style.transform = "scale(" + scale + ")";
      iframe.style.transformOrigin = "top left";

      const scaledH = Math.min(contentH * scale, 800);
      preview.style.height = scaledH + "px";
      break;
    }
  }
});

// --- Actions via event delegation ---

grid.addEventListener("click", (e) => {
  const btn = (e.target as HTMLElement).closest(
    "[data-action]"
  ) as HTMLElement | null;
  if (!btn) return;

  const id = btn.dataset.id!;
  const action = btn.dataset.action;

  if (action === "dislike") {
    if (dislikedIds.has(id)) {
      dislikedIds.delete(id);
    } else {
      dislikedIds.add(id);
      if (selectedId === id) selectedId = null;
    }
  } else if (action === "pick") {
    dislikedIds.delete(id);
    selectedId = selectedId === id ? null : id;
    rejectMode = false;
  }

  updateBar();
  render();
});

// --- None of these ---

document.querySelector(".btn-reject")!.addEventListener("click", () => {
  rejectMode = true;
  selectedId = null;
  updateBar();
  render();
});

// --- Confirm bar ---

function updateBar() {
  if (!selectedId && !rejectMode && dislikedIds.size === 0) {
    confirmBar.style.display = "none";
    return;
  }

  confirmBar.style.display = "block";

  if (rejectMode) {
    confirmLabel.textContent = "None selected";
    feedbackInput.placeholder = "Tell the AI what to try instead...";
  } else if (selectedId) {
    const v = variants.find((x) => x.id === selectedId)!;
    const parts = [v.label];
    const disLabels = getDislikedLabels();
    if (disLabels.length) parts.push("Disliked: " + disLabels.join(", "));
    confirmLabel.textContent = parts.join(" · ");
    feedbackInput.placeholder = "Optional feedback (e.g. 'but use A's spacing')";
  } else {
    confirmLabel.textContent = "Disliked: " + getDislikedLabels().join(", ");
    feedbackInput.placeholder = "Pick one you like, or click 'None of these'";
  }

  feedbackInput.value = "";
  feedbackInput.focus();
}

function getDislikedLabels(): string[] {
  return variants
    .filter((v) => dislikedIds.has(v.id))
    .map((v) => v.label);
}

// --- Submit ---

async function submit() {
  if (!selectedId && !rejectMode) return;

  const feedback = feedbackInput.value.trim();
  const disliked = getDislikedLabels();
  const dislikedLine =
    disliked.length > 0 ? `\nDisliked: ${disliked.join(", ")}` : "";
  const feedbackLine = feedback ? `\nUser feedback: ${feedback}` : "";

  let messageText: string;

  if (rejectMode) {
    messageText = `User rejected all variants — none were selected.${dislikedLine}${feedbackLine}`;
  } else {
    const v = variants.find((x) => x.id === selectedId)!;
    messageText = `Selected: ${v.label} — ${v.description}${dislikedLine}${feedbackLine}\n\nHTML:\n\`\`\`html\n${v.html}\n\`\`\``;
  }

  try {
    await app.sendMessage({ content: messageText });
    grid.style.display = "none";
    confirmBar.style.display = "none";
    rejectSection.style.display = "none";
    doneEl.style.display = "block";
  } catch (err) {
    console.error("Failed to send message:", err);
  }
}

// Confirm button
document.querySelector(".btn-confirm")!.addEventListener("click", submit);

// Cancel button
document.querySelector(".btn-cancel")!.addEventListener("click", () => {
  selectedId = null;
  dislikedIds.clear();
  rejectMode = false;
  confirmBar.style.display = "none";
  render();
});

// Enter key in feedback
feedbackInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    submit();
  }
});

// --- Connect to host ---

app.connect().catch((err) => {
  console.error("Failed to connect to MCP host:", err);
});
