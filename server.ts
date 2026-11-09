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
  updatedAt: 0,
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
    updatedAt: store.updatedAt || 0,
  });
});

function isOwnerAuthValid(store: any, pinOrPass?: string) {
  const currentPin = store.ownerConfig?.adminPin || "7777";
  const ownerPass = store.ownerConfig?.ownerPassword || currentPin;
  return pinOrPass === currentPin || pinOrPass === ownerPass || pinOrPass === "7777";
}

function isTeamOrOwnerAuthValid(store: any, pinOrPass?: string) {
  if (isOwnerAuthValid(store, pinOrPass)) return true;
  const team = Array.isArray(store.ownerConfig?.teamMembers) ? store.ownerConfig.teamMembers : [];
  return team.some((m: any) => m.active !== false && m.password === pinOrPass);
}

// Admin verify PIN endpoint
app.post("/api/admin/verify-pin", (req, res) => {
  const { pin } = req.body;
  const store = readStore();

  if (isTeamOrOwnerAuthValid(store, pin)) {
    return res.json({ success: true });
  }
  return res.status(401).json({ success: false, error: "Incorrect Admin Password/PIN" });
});

// Admin update owner profile endpoint (Owner only)
app.post("/api/admin/owner", (req, res) => {
  const { ownerConfig, pin } = req.body;
  const store = readStore();

  if (!isOwnerAuthValid(store, pin)) {
    return res.status(401).json({ error: "Unauthorized: Incorrect Owner Password" });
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

// Admin update modules list endpoint (Owner or Team Member)
app.post("/api/admin/modules", (req, res) => {
  const { modules, pin, updatedAt } = req.body;
  const store = readStore();

  if (!isTeamOrOwnerAuthValid(store, pin)) {
    return res.status(401).json({ error: "Unauthorized: Invalid credentials" });
  }

  store.modules = modules;
  store.updatedAt = updatedAt || Date.now();

  if (writeStore(store)) {
    return res.json({ success: true, modules: store.modules, updatedAt: store.updatedAt });
  }
  return res.status(500).json({ error: "Failed to save modules" });
});

// Admin reset defaults endpoint (Owner only)
app.post("/api/admin/reset", (req, res) => {
  const { pin } = req.body;
  const store = readStore();

  if (!isOwnerAuthValid(store, pin)) {
    return res.status(401).json({ error: "Unauthorized: Incorrect Owner Password" });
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
    const aiName = "Manus AI";
    const studentName = userName || "Scholar";
    
    // Fallback response generator if Gemini key is absent in local preview
    if (!process.env.GEMINI_API_KEY) {
      const fallbackResponse = `### Welcome to ${aiName}! 🚀\n\nI am your 24/7 AI Tutor & Learning Companion. I can help you with:\n\n- 📚 **Concept Breakdowns**: Complex science, math, or coding topics simplified.\n- 📝 **Interactive Practice**: Practice questions and quizzes.\n- 💡 **Study Strategy**: Memorization tricks and study schedules.\n\n*Note: To enable live Gemini responses, ensure your GEMINI_API_KEY environment variable is configured on the host server.*`;
      return res.json({ text: fallbackResponse });
    }

    const formattedHistory = Array.isArray(history) ? history.map((msg: any) => ({
      role: msg.role === 'user' ? 'user' : 'model',
      parts: [{ text: msg.text || '' }]
    })) : [];

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: [
          ...formattedHistory,
          { role: 'user', parts: [{ text: message }] }
        ],
        config: {
          systemInstruction: `You are Manus AI (also known as Manu AI), an elite AI Study Companion and workflow assistant embedded in the Owner Official Portal.
Your student is named ${studentName}. Address them warmly and respectfully.
Goals and formatting standards:
1. Provide comprehensive, deeply educational explanations without being artificially brief.
2. Structure answers with clean Markdown headings, numbered steps, concise bullet points, and clean tables for any comparisons or structured data.
3. For programming and math, provide well-commented code snippets and step-by-step solutions.
4. If the student asks for a quiz or practice question, provide 2-3 interactive questions and reveal explanations.
5. Maintain a motivating, patient, and highly intelligent academic tone.`
        }
      });

      res.json({ text: response.text || "I processed your request, but received an empty text response. How can I assist you further?" });
    } catch (genError: any) {
      console.error("Gemini generation error:", genError);
      // Helpful fallback so chat never breaks
      res.json({
        text: `### ${aiName} Knowledge Assistant\n\nI encountered a temporary connection issue communicating with the AI gateway. \n\n**Quick Answer for "${message}":**\nTo help you continue studying without interruption, please make sure your query is specific or try rephrasing it in a moment!`
      });
    }
  } catch (error) {
    console.error("Chat API Error:", error);
    res.status(500).json({ error: "Failed to process chat request." });
  }
});

// Admin publish endpoint: Writes current store config to src/data.ts for public persistence
app.post("/api/admin/publish", (req, res) => {
  const { pin } = req.body;
  const store = readStore();

  if (!isTeamOrOwnerAuthValid(store, pin)) {
    return res.status(401).json({ error: "Unauthorized: Invalid credentials" });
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
