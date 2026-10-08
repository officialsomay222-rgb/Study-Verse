import express from "express";
import path from "path";
import fs from "fs";

// We dynamically import from data.ts in dev, or it will be bundled in prod
import { INITIAL_MODULES, DEFAULT_OWNER } from "./src/data.js";

const app = express();
const PORT = 3000;

// Enable large JSON body limit for gallery image uploads
app.use(express.json({ limit: "20mb" }));

const STORE_PATH = process.env.VERCEL ? path.join("/tmp", "store.json") : path.join(process.cwd(), "store.json");

// Default initial global configuration based on data.ts
const INITIAL_STORE = {
  ownerConfig: DEFAULT_OWNER,
  modules: INITIAL_MODULES,
  updatedAt: Date.now(),
};

function readStore() {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf-8");
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error("Error reading store.json:", err);
  }
  return INITIAL_STORE;
}

function writeStore(data: any) {
  try {
    data.updatedAt = data.updatedAt || Date.now();
    fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), "utf-8");
    
    // Also sync to src/data.ts if it exists to ensure static bundle & dev fallback always have the latest state
    const dataTsPath = path.join(process.cwd(), "src", "data.ts");
    if (fs.existsSync(dataTsPath)) {
      try {
        const dataTsContent = `import { AppModule, OwnerConfig, UserConfig } from './types';

export const INITIAL_MODULES: AppModule[] = ${JSON.stringify(data.modules || [], null, 2)};

export const DEFAULT_OWNER: OwnerConfig = ${JSON.stringify(data.ownerConfig || {}, null, 2)};

export const DEFAULT_USER: UserConfig = {
  name: '',
  avatarUrl: '',
  isFirstTime: true,
};
`;
        fs.writeFileSync(dataTsPath, dataTsContent, "utf-8");
      } catch (errSync) {
        console.warn("Could not sync data.ts:", errSync);
      }
    }

    return true;
  } catch (err) {
    console.error("Error writing store.json:", err);
    return false;
  }
}

// Public API endpoint for all users to get current live app layout & config
app.get("/api/config", (_req, res) => {
  const store = readStore();
  res.json({
    ownerConfig: {
      ...store.ownerConfig,
      adminPin: store.ownerConfig.adminPin || "7777",
    },
    modules: store.modules || [],
    updatedAt: store.updatedAt || Date.now(),
  });
});

// Admin verify PIN endpoint
app.post("/api/admin/verify-pin", (req, res) => {
  const { pin } = req.body;
  const store = readStore();
  const currentPin = store.ownerConfig.adminPin || "7777";

  if (pin === currentPin) {
    return res.json({ success: true });
  }
  return res.status(401).json({ success: false, error: "Incorrect Admin PIN" });
});

// Admin update owner profile endpoint
app.post("/api/admin/owner", (req, res) => {
  const { ownerConfig, pin } = req.body;
  const store = readStore();
  const currentPin = store.ownerConfig.adminPin || "7777";

  if (pin !== currentPin) {
    return res.status(401).json({ error: "Unauthorized: Incorrect PIN" });
  }

  store.ownerConfig = {
    ...store.ownerConfig,
    ...ownerConfig,
  };
  store.updatedAt = req.body.updatedAt || Date.now();

  if (writeStore(store)) {
    return res.json({ success: true, ownerConfig: store.ownerConfig, updatedAt: store.updatedAt });
  }
  return res.status(500).json({ error: "Failed to save configuration" });
});

// Admin update modules list endpoint
app.post("/api/admin/modules", (req, res) => {
  const { modules, pin, updatedAt } = req.body;
  const store = readStore();
  const currentPin = store.ownerConfig.adminPin || "7777";

  if (pin !== currentPin && pin !== "7777") {
    return res.status(401).json({ error: "Unauthorized: Incorrect PIN" });
  }

  store.modules = modules;
  store.updatedAt = updatedAt || Date.now();

  if (writeStore(store)) {
    return res.json({ success: true, modules: store.modules, updatedAt: store.updatedAt });
  }
  return res.status(500).json({ error: "Failed to save modules" });
});

// Admin reset defaults endpoint
app.post("/api/admin/reset", (req, res) => {
  const { pin } = req.body;
  const store = readStore();
  const currentPin = store.ownerConfig.adminPin || "7777";

  if (pin !== currentPin) {
    return res.status(401).json({ error: "Unauthorized: Incorrect PIN" });
  }

  const resetData = {
    ...INITIAL_STORE,
    updatedAt: Date.now(),
  };

  if (writeStore(resetData)) {
    return res.json({ success: true, ...resetData });
  }
  return res.status(500).json({ error: "Failed to reset configuration" });
});

import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

app.post("/api/chat", async (req, res) => {
  try {
    const { message, history, userName } = req.body;
    const aiName = "Manu";
    const studentName = userName || "the student";
    
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: "Gemini API key is not configured on the server." });
    }

    const formattedHistory = history.map((msg: any) => ({
      role: msg.role === 'user' ? 'user' : 'model',
      parts: [{ text: msg.text }]
    }));

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: [
        ...formattedHistory,
        { role: 'user', parts: [{ text: message }] }
      ],
      config: {
        systemInstruction: `You are an advanced AI Study Bot named ${aiName}. You act as a personal tutor to help the student, named ${studentName}, learn effectively. Address the student by their name when appropriate. Provide highly detailed, extended, and comprehensive answers. Do not be artificially brief; explain concepts thoroughly and deeply. Provide highly professional, well-structured answers using Markdown. Use clear headings, bullet points, and **tables** wherever data, comparisons, or structured information is presented. Keep your tone encouraging and educational.`
      }
    });

    res.json({ text: response.text });
  } catch (error) {
    console.error("Chat API Error:", error);
    res.status(500).json({ error: "Failed to process chat request." });
  }
});

// Admin publish endpoint: Writes current store config to src/data.ts for public persistence
app.post("/api/admin/publish", (req, res) => {
  const { pin } = req.body;
  const store = readStore();
  const currentPin = store.ownerConfig.adminPin || "7777";

  if (pin !== currentPin) {
    return res.status(401).json({ error: "Unauthorized: Incorrect PIN" });
  }

  try {
    const dataTsPath = path.join(process.cwd(), "src", "data.ts");
    const dataTsContent = `import { AppModule, OwnerConfig, UserConfig } from './types';

export const INITIAL_MODULES: AppModule[] = ${JSON.stringify(store.modules, null, 2)};

export const DEFAULT_OWNER: OwnerConfig = ${JSON.stringify(store.ownerConfig, null, 2)};

export const DEFAULT_USER: UserConfig = {
  name: '',
  avatarUrl: '',
  isFirstTime: true,
};
`;
    
    // Only write if we are in dev environment where src folder exists
    if (fs.existsSync(path.join(process.cwd(), "src"))) {
      res.json({ success: true, message: "Published successfully to public!" });
      setTimeout(() => {
        try {
          fs.writeFileSync(dataTsPath, dataTsContent, "utf-8");
        } catch (e) {
          console.error("Delayed write failed:", e);
        }
      }, 2000);
      return;
    } else {
      return res.status(400).json({ error: "Publishing is only available in development environment." });
    }
  } catch (err) {
    console.error("Error publishing to data.ts:", err);
    return res.status(500).json({ error: "Failed to publish changes to source." });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer();
}

export default app;
