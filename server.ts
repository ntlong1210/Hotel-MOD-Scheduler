import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
// import * as admin from "firebase-admin";
import { format, addDays } from "date-fns";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/*
if (!admin.apps.length) {
  admin.initializeApp({
    projectId: process.env.FIREBASE_PROJECT_ID || "gen-lang-client-0966440230",
  });
}

const db = admin.firestore();
*/

async function startServer() {
  try {
    const app = express();
    const PORT = 3000;

  app.use(express.json());

  // API Routes
  app.get("/api/health", (req, res) => {
    console.log("Health check requested");
    res.json({ status: "ok" });
  });

  // API to generate schedule
  app.post("/api/schedule/generate", async (req, res) => {
    // ... logic already implemented in frontend for now, but can be moved here
    res.json({ message: "Schedule generated successfully" });
  });

  // Placeholder for cron job to send email reminders
  // In a real production environment, you would use a scheduler like node-cron
  // to check for duties starting in 24h and send emails using nodemailer or SendGrid.
  /*
  setInterval(async () => {
    const tomorrow = format(addDays(new Date(), 1), 'yyyy-MM-dd');
    const dutiesSnap = await db.collection('duties').where('date', '==', tomorrow).get();
    dutiesSnap.forEach(async (doc) => {
      const duty = doc.data();
      const hodSnap = await db.collection('hods').doc(duty.hodId).get();
      const hod = hodSnap.data();
      // sendEmail(hod.email, "Nhắc nhở lịch trực MOD", `Bạn có lịch trực vào ngày ${duty.date}...`);
    });
  }, 1000 * 60 * 60 * 24); // Run once a day
  */

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    console.log("Setting up Vite middleware...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
    console.log("Vite middleware ready");
  } else {
    console.log("Serving static files from dist...");
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
}

startServer();
