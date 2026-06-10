import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const indexHtml = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");

app.get(["/", "/index.html"], (req, res) => {
  res.type("html").set("Cache-Control", "no-store").send(renderIndex(req));
});

app.use(express.static(__dirname, {
  extensions: ["html"],
  maxAge: "1h",
}));

app.use("/api", (req, res) => {
  res.status(404).json({ error: "api removed" });
});

app.get("*", (req, res) => {
  res.type("html").set("Cache-Control", "no-store").send(renderIndex(req));
});

const port = process.env.PORT || 8080;
app.listen(port, () => {
  console.log(`weatherdol game listening on ${port}`);
});

function cleanScore(value) {
  const score = Number(value);
  return Number.isFinite(score) ? Math.max(0, Math.min(9999, Math.floor(score))) : 0;
}

function renderIndex(req) {
  const score = cleanScore(req.query.score);
  const origin = getOrigin(req);
  const shareUrl = score > 0 ? `${origin}/?score=${score}` : `${origin}/`;
  const description = score > 0
    ? `나는 ${score}골 넣었어. 너도 할 수 있겠어?`
    : "날씨돌 월드컵 미니게임에 도전해보세요.";
  const meta = [
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="날씨돌 월드컵" />`,
    `<meta property="og:title" content="친구가 메세지를 보냈어요" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:url" content="${escapeHtml(shareUrl)}" />`,
    `<meta property="og:image" content="${origin}/assets/goalkeeper.png" />`,
    `<meta property="og:image:width" content="320" />`,
    `<meta property="og:image:height" content="320" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="친구가 메세지를 보냈어요" />`,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
    `<meta name="twitter:image" content="${origin}/assets/goalkeeper.png" />`,
  ].join("\n    ");

  return indexHtml.replace("<!-- SHARE_META -->", meta);
}

function getOrigin(req) {
  const proto = req.get("x-forwarded-proto") || req.protocol || "https";
  return `${proto}://${req.get("host")}`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);
}
