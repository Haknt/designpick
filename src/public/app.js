var grid = document.getElementById("variantGrid");
var descriptionEl = document.getElementById("description");
var confirmBar = document.getElementById("confirmBar");
var confirmLabel = document.getElementById("confirmLabel");
var feedbackInput = document.getElementById("feedbackInput");
var doneEl = document.getElementById("done");
var rejectSection = document.querySelector(".reject-section");

var sessionId = null;
var variants = [];
var selectedId = null;
var dislikedIds = new Set();
var rejectMode = false;

// --- Init ---

(async function init() {
  var params = new URLSearchParams(window.location.search);
  sessionId = params.get("session");
  if (!sessionId) return;

  try {
    var res = await fetch("/api/session/" + sessionId);
    if (!res.ok) throw new Error("Session not found");
    var data = await res.json();
    variants = data.variants;
    descriptionEl.textContent = data.description || "";
    render();
  } catch (err) {
    grid.textContent = "Error: " + err.message;
  }
})();

// --- Render ---

function render() {
  grid.innerHTML = "";

  var html = variants[0] ? variants[0].html : "";
  var isWide = (html.includes("sidebar") || html.includes("panel"))
    && (html.includes("display:flex") || html.includes("display: flex"));
  grid.className = isWide ? "grid" : "grid two-col";

  for (var i = 0; i < variants.length; i++) {
    var v = variants[i];
    var sel = selectedId === v.id;
    var dis = dislikedIds.has(v.id);
    var div = document.createElement("div");
    div.className = "variant-card" + (sel ? " selected" : "") + (dis ? " disliked" : "");

    div.innerHTML =
      '<div class="variant-header">' +
        '<div class="variant-info">' +
          '<span class="variant-label">' + v.label + '</span>' +
          '<span class="variant-desc">' + v.description + '</span>' +
        '</div>' +
        '<div class="variant-actions">' +
          '<button class="dislike-btn' + (dis ? " active" : "") + '" data-action="dislike" data-id="' + v.id + '" title="Dislike">&#x2717;</button>' +
          '<button class="pick-btn' + (sel ? " active" : "") + '" data-action="pick" data-id="' + v.id + '">' + (sel ? "Selected" : "Pick") + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="variant-preview">' +
        '<iframe srcdoc="' + escapeAttr(injectSizer(v.html, v.id)) + '" sandbox="allow-scripts"></iframe>' +
      '</div>';

    grid.appendChild(div);
  }
}

function escapeAttr(str) {
  return str.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Inject sizing script into variant HTML so iframe reports its content dimensions
function injectSizer(html, variantId) {
  var script = '<script>' +
    'window.addEventListener("load",function(){' +
      'var b=document.body;var d=document.documentElement;' +
      'var w=Math.max(b.scrollWidth,b.offsetWidth,d.scrollWidth,d.offsetWidth);' +
      'var h=Math.max(b.scrollHeight,b.offsetHeight,d.scrollHeight,d.offsetHeight);' +
      'window.parent.postMessage({type:"dp-size",id:"'+variantId+'",w:w,h:h},"*");' +
    '});' +
  '<\/script>';
  if (html.includes('</body>')) {
    return html.replace('</body>', script + '</body>');
  }
  return html + script;
}

// Listen for size reports from iframes and apply scaling
window.addEventListener("message", function (e) {
  if (!e.data || e.data.type !== "dp-size") return;

  var iframes = document.querySelectorAll(".variant-preview iframe");
  for (var i = 0; i < iframes.length; i++) {
    if (iframes[i].contentWindow === e.source) {
      var preview = iframes[i].parentElement;
      var contentW = e.data.w;
      var contentH = e.data.h;
      var containerW = preview.clientWidth;

      // Set iframe to content's natural size
      iframes[i].style.width = contentW + "px";
      iframes[i].style.height = contentH + "px";

      // Scale to fit container width
      var scale = Math.min(containerW / contentW, 1);
      iframes[i].style.transform = "scale(" + scale + ")";
      iframes[i].style.transformOrigin = "top left";

      // Adjust preview height to match scaled content (max 800px)
      var scaledH = Math.min(contentH * scale, 800);
      preview.style.height = scaledH + "px";
      break;
    }
  }
});

// --- Actions via event delegation ---

grid.addEventListener("click", function (e) {
  var btn = e.target.closest("[data-action]");
  if (!btn) return;

  var id = btn.dataset.id;
  var action = btn.dataset.action;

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

document.querySelector(".btn-reject").addEventListener("click", function () {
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
    var v = variants.find(function (x) { return x.id === selectedId; });
    var parts = [v.label];
    var disLabels = getDislikedLabels();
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

function getDislikedLabels() {
  return variants.filter(function (v) { return dislikedIds.has(v.id); }).map(function (v) { return v.label; });
}

// --- Submit ---

function submit() {
  if (!selectedId && !rejectMode) return;

  var feedback = feedbackInput.value.trim();
  var variantId = rejectMode ? "__none__" : selectedId;
  var disliked = getDislikedLabels();

  var xhr = new XMLHttpRequest();
  xhr.open("POST", "/api/select");
  xhr.setRequestHeader("Content-Type", "application/json");
  xhr.onload = function () {
    if (xhr.status === 200) {
      window.close();
      grid.style.display = "none";
      confirmBar.style.display = "none";
      if (rejectSection) rejectSection.style.display = "none";
      doneEl.style.display = "block";
    } else {
      alert("Error: " + xhr.responseText);
    }
  };
  xhr.onerror = function () {
    alert("Network error");
  };
  xhr.send(JSON.stringify({
    sessionId: sessionId,
    variantId: variantId,
    feedback: feedback,
    disliked: disliked
  }));
}

// Send to editor button
document.querySelector(".btn-confirm").addEventListener("click", submit);

// Cancel button
document.querySelector(".btn-cancel").addEventListener("click", function () {
  selectedId = null;
  dislikedIds.clear();
  rejectMode = false;
  confirmBar.style.display = "none";
  render();
});

// Enter key in feedback
feedbackInput.addEventListener("keydown", function (e) {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    submit();
  }
});
