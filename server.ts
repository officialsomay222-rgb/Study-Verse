import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";

const app = express();
const PORT = 3000;

// Enable large JSON body limit for gallery image uploads
app.use(express.json({ limit: "20mb" }));

const STORE_PATH = path.join(process.cwd(), "store.json");

// Default initial global configuration
const INITIAL_STORE = {
  ownerConfig: {
    name: "Owner_Official",
    avatarUrl: "https://i.ibb.co/ns3LTFwp/Picsart-26-02-28-11-29-26-443.jpg",
    title: "Platform Administrator & Creator",
    bio: "Creator and maintainer of this platform. Dedicated to providing the best learning experience for students.",
    quote: "Gold medals aren't really made of gold. They're made of sweat, determination, and a hard-to-find alloy called guts.",
    quoteAuthor: "Dan Gable",
    adminPin: "7777",
  },
  modules: [
    { id: 1, name: 'Ratna BhAi', desc: 'Your 24/7 AI Tutor', tag: 'POPULAR', tagBg: 'bg-[#5B63E6]', iconName: 'Bot', iconBg: 'bg-[#2A2E3D] text-white' },
    { id: 2, name: 'Physics Wallah', desc: 'Access PW Premium Lectures', tag: 'PW', tagBg: 'bg-[#3156E3]', iconName: 'Book', iconBg: 'bg-white text-black', url: 'https://pwthor.live/study/batches' },
    { id: 3, name: 'Unacademy', desc: 'Browse Batches &\nLectures', tag: 'NEW', tagBg: 'bg-[#5B63E6]', iconName: 'PlaySquare', iconBg: 'bg-[#00B4D8] text-white', url: 'https://deltastudy.site/study-v2/batches' },
    { id: 4, name: 'Next Toppers', desc: 'Premium Courses &\nMaterial', tag: 'COURSES', tagBg: 'bg-[#5B63E6]', iconName: 'GraduationCap', iconBg: 'bg-[#00C49F] text-white' },
    { id: 5, name: 'KGS', desc: 'Khan Global Studies', tag: 'PREMIUM', tagBg: 'bg-[#5B63E6]', iconName: 'Globe', iconBg: 'bg-white text-blue-800' },
    { id: 6, name: 'Vidyakul', desc: 'Regional Boards\nBatches', tag: 'NEW', tagBg: 'bg-[#5B63E6]', iconName: 'Video', iconBg: 'bg-[#5B63E6] text-white' },
    { id: 7, name: 'Anime Speaks', desc: 'Watch Movies, Series &\nAnime for Free', tag: 'MOVIES', tagBg: 'bg-[#5B63E6]', iconName: 'Film', iconBg: 'bg-white text-purple-600' },
    { id: 8, name: 'Real OTT\nSelling', desc: 'OTT Subscriptions at\nLow Prices', tag: 'OTT', tagBg: 'bg-[#5B63E6]', iconName: 'Tv', iconBg: 'bg-slate-800 text-white' },
    { id: 9, name: 'Coupon Wallah', desc: 'Exclusive PW Coupon\nCodes', tag: 'COUPONS', tagBg: 'bg-[#5B63E6]', iconName: 'Tag', iconBg: 'bg-[#E33171] text-white' },
    { id: 10, name: 'Chill Ratna', desc: 'Feel High Quality Music', tag: 'MUSIC', tagBg: 'bg-[#5B63E6]', iconName: 'Music', iconBg: 'bg-[#E3315B] text-white' },
    { id: 11, name: 'Support Bot', desc: 'Get Help & Support', tag: 'HELP', tagBg: 'bg-[#3156E3]', iconName: 'MessageCircle', iconBg: 'bg-[#1A1D27] text-white' },
  ],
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
    data.updatedAt = Date.now();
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

  if (writeStore(store)) {
    return res.json({ success: true, ownerConfig: store.ownerConfig });
  }
  return res.status(500).json({ error: "Failed to save configuration" });
});

// Admin update modules list endpoint
app.post("/api/admin/modules", (req, res) => {
  const { modules, pin } = req.body;
  const store = readStore();
  const currentPin = store.ownerConfig.adminPin || "7777";

  if (pin !== currentPin) {
    return res.status(401).json({ error: "Unauthorized: Incorrect PIN" });
  }

  store.modules = modules;

  if (writeStore(store)) {
    return res.json({ success: true, modules: store.modules });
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

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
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

startServer();
