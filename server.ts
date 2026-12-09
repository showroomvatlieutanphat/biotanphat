import express from "express";
import fs from "fs";
import path from "path";

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json());

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    const indexHtmlPath = path.join(distPath, "index.html");
    const cachedIndexHtml = fs.existsSync(indexHtmlPath)
      ? fs.readFileSync(indexHtmlPath, "utf-8")
      : "";

    app.use(express.static(distPath, { index: false }));
    app.get("/logo_brand.png", (_req, res) => {
      res.sendFile(path.join(process.cwd(), "logo_brand.png"));
    });
    app.get("*", (req, res) => {
      const rawProto = (req.headers["x-forwarded-proto"] as string)?.split(",")[0]?.trim() || req.protocol;
      const proto = rawProto === "http" ? "http" : "https";
      const rawHost = (req.headers["x-forwarded-host"] as string)?.split(",")[0]?.trim() || req.get("host") || "";
      const envOrigin = (process.env.APP_URL || "").replace(/\/$/, "");
      const origin = rawHost
        ? `${proto}://${rawHost}`
        : envOrigin.startsWith("http")
          ? envOrigin
          : "";

      let html = cachedIndexHtml || fs.readFileSync(indexHtmlPath, "utf-8");
      if (origin) {
        const safeOrigin = escapeHtmlAttr(origin);
        const safeUrl = escapeHtmlAttr(`${origin}${req.path || "/"}`);
        html = html
          .replace(/(property="og:image"\s+content=")(\/[^"]+")/g, `$1${safeOrigin}$2`)
          .replace(/(name="twitter:image"\s+content=")(\/[^"]+")/g, `$1${safeOrigin}$2`)
          .replace(/"logo":\s*"\/logo_brand\.png"/g, `"logo": "${safeOrigin}/logo_brand.png"`)
          .replace("</head>", `  <meta property="og:url" content="${safeUrl}" />\n  </head>`);
      }

      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      res.type("html").send(html);
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
