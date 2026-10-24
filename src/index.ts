#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  registerAppTool,
  registerAppResource,
  RESOURCE_MIME_TYPE,
  getUiCapability,
} from "@modelcontextprotocol/ext-apps/server";
import { z } from "zod";
import open from "open";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createSession, waitForSelection, deleteSession } from "./session.js";
import { startWebServer } from "./web-server.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const server = new McpServer({
  name: "designpick",
  version: "0.3.0",
});

let webServerUrl: string | null = null;

async function ensureWebServer(): Promise<string> {
  if (!webServerUrl) {
    webServerUrl = await startWebServer();
    console.error(`[designpick] Web server started at ${webServerUrl}`);
  }
  return webServerUrl;
}

function hasUiSupport(): boolean {
  const caps = server.server.getClientCapabilities();
  if (!caps) return false;
  return !!getUiCapability(caps as Parameters<typeof getUiCapability>[0]);
}

// Register the inline UI resource (for ext-apps capable clients)
const uiHtmlPath = path.join(__dirname, "ui", "index.html");

registerAppResource(
  server,
  "DesignPick Compare UI",
  "ui://designpick/compare.html",
  { description: "Visual comparison UI for design variants" },
  async () => ({
    contents: [
      {
        uri: "ui://designpick/compare.html",
        mimeType: RESOURCE_MIME_TYPE,
        text: fs.readFileSync(uiHtmlPath, "utf-8"),
      },
    ],
  })
);

// The comparison tool — hybrid: inline UI or browser fallback
registerAppTool(
  server,
  "designpick_compare",
  {
    description:
      "Show a visual comparison UI for design variants. The user picks their preferred variant and provides optional feedback. Returns the selected variant's HTML.",
    _meta: {
      ui: { resourceUri: "ui://designpick/compare.html" },
    },
    inputSchema: {
      variants: z
        .array(
          z.object({
            label: z.string().describe("Short label like A, B, C"),
            description: z
              .string()
              .default("")
              .describe("One-line summary of this variant's approach"),
            html: z
              .string()
              .describe("Complete self-contained HTML for this variant"),
          })
        )
        .min(2)
        .max(8)
        .describe("The design variants to compare"),
      description: z
        .string()
        .default("")
        .describe(
          "What is being compared, e.g. 'ProjectListView layout options'"
        ),
    },
  },
  async ({ variants, description }) => {
    // --- Inline UI path (ext-apps capable clients) ---
    if (hasUiSupport()) {
      console.error("[designpick] Client supports ext-apps UI, returning inline data");
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({ variants, description }),
          },
        ],
      };
    }

    // --- Browser fallback (Claude Code, etc.) ---
    console.error("[designpick] No ext-apps UI support, using browser fallback");

    const sessionVariants = variants.map((v, i) => ({
      id: `v${i + 1}`,
      label: v.label,
      description: v.description,
      html: v.html,
    }));

    const session = createSession(description, sessionVariants);
    console.error(
      `[designpick] Session created: ${session.id} (${variants.length} variants)`
    );

    const url = await ensureWebServer();
    const pageUrl = `${url}?session=${session.id}`;
    console.error(`[designpick] Opening browser: ${pageUrl}`);
    await open(pageUrl);

    console.error("[designpick] Waiting for user selection...");
    const resolved = await waitForSelection(session.id);
    const result = resolved.result!;

    deleteSession(session.id);

    const dislikedLine =
      result.disliked.length > 0
        ? `\nDisliked: ${result.disliked.join(", ")}`
        : "";
    const feedbackLine = result.feedback
      ? `\nUser feedback: ${result.feedback}`
      : "";

    if (result.variantId === "__none__") {
      return {
        content: [
          {
            type: "text" as const,
            text: `User rejected all variants — none were selected.${dislikedLine}${feedbackLine}`,
          },
        ],
      };
    }

    return {
      content: [
        {
          type: "text" as const,
          text: `Selected: ${result.variantLabel} — ${result.variantDescription}${dislikedLine}${feedbackLine}\n\nHTML:\n\`\`\`html\n${result.variantHtml}\n\`\`\``,
        },
      ],
    };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("[designpick] MCP server started (hybrid mode)");
}

main().catch((err) => {
  console.error("[designpick] Fatal error:", err);
  process.exit(1);
});
