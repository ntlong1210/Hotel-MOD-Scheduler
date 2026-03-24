import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import * as admin from "firebase-admin";
import { format, addDays } from "date-fns";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (!admin.apps.length) {
  const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (serviceAccount) {
    admin.initializeApp({
      credential: admin.credential.cert(JSON.parse(serviceAccount)),
    });
  } else {
    admin.initializeApp({
      projectId: process.env.FIREBASE_PROJECT_ID || "ais-dev-nc3cog3alefe5wkdmy367d",
    });
  }
}

const auth = admin.auth();
const db = admin.firestore();

const app = express();
app.use(express.json());

// API Routes
app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

// API to create user
app.post("/api/users/create", async (req, res) => {
  const { username, password, email, displayName } = req.body;
  try {
    const userRecord = await auth.createUser({
      email: `${username}@hotelmod.local`,
      password: password,
      displayName: displayName,
      emailVerified: true,
    });
    res.json({ uid: userRecord.uid });
  } catch (error) {
    console.error("Error creating user:", error);
    res.status(500).json({ message: (error as Error).message });
  }
});

// API to update password
app.post("/api/users/update-password", async (req, res) => {
  const { uid, password } = req.body;
  try {
    await auth.updateUser(uid, {
      password: password
    });
    res.json({ status: "ok" });
  } catch (error) {
    console.error("Error updating password:", error);
    res.status(500).json({ message: (error as Error).message });
  }
});

// Vite middleware for development (only if not on Vercel/Production)
if (process.env.NODE_ENV !== "production" && !process.env.VERCEL) {
  const startDevServer = async () => {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
    app.listen(3000, "0.0.0.0", () => {
      console.log(`Dev server running on http://localhost:3000`);
    });
  };
  startDevServer();
} else {
  // Production static serving (for local production testing)
  const distPath = path.join(process.cwd(), 'dist');
  app.use(express.static(distPath));
  // Note: Vercel handles the SPA fallback via vercel.json, 
  // but we keep this for other environments.
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api')) return;
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

export default app;
