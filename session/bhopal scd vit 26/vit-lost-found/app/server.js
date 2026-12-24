// VIT Bhopal Lost & Found
// The SAME file runs on EC2 (Manual Mode) and on Amplify Gen 3 (Easy Mode).
import express from "express";
import multer from "multer";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { MODE, query, initSchema } from "./db.js";
import { putPhoto, getPhoto } from "./storage.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: "10kb" }));
// On EC2 Express serves the frontend. On Amplify the CDN serves public/ and only /api reaches this server.
app.use(express.static(path.join(__dirname, "public")));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // Amplify caps request bodies at 6 MB
});

const clean = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const toId = (v) => (/^\d+$/.test(v) ? Number(v) : null);

function toItem(r) {
  return {
    id: Number(r.id),
    title: r.title,
    location: r.location,
    postedBy: r.posted_by,
    status: r.status,
    claimedBy: r.claimed_by,
    createdAt: r.created_at,
    photoUrl: r.photo_key ? `/api/items/${r.id}/photo` : null,
  };
}

// Which mode is this? The badge on screen reads this.
app.get("/api/health", async (_req, res) => {
  try {
    await query("select 1");
    res.json({ ok: true, mode: MODE });
  } catch (err) {
    console.error("health check failed", err);
    res.status(503).json({ ok: false, mode: MODE });
  }
});

// List items: unclaimed first, newest first
app.get("/api/items", async (_req, res, next) => {
  try {
    const { rows } = await query(
      `select * from public.items
       order by (status = 'claimed'), created_at desc
       limit 60`
    );
    res.json(rows.map(toItem));
  } catch (err) { next(err); }
});

// Post a found item: photo goes to S3, details go to Postgres
app.post("/api/items", upload.single("photo"), async (req, res, next) => {
  try {
    const title = clean(req.body.title, 80);
    const location = clean(req.body.location, 80);
    const postedBy = clean(req.body.postedBy, 40) || null;
    if (!title || !location) {
      return res.status(400).json({ error: "Title and location are required" });
    }

    let photoKey = null;
    if (req.file) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(req.file.mimetype)) {
        return res.status(400).json({ error: "Photo must be JPEG, PNG or WebP" });
      }
      // manual/... or easy/... so the S3 console shows which mode uploaded what
      photoKey = `${MODE}/${randomUUID()}.jpg`;
      await putPhoto(photoKey, req.file.buffer, req.file.mimetype);
    }

    const { rows } = await query(
      `insert into public.items (title, location, posted_by, photo_key)
       values ($1, $2, $3, $4) returning *`,
      [title, location, postedBy, photoKey]
    );
    res.status(201).json(toItem(rows[0]));
  } catch (err) { next(err); }
});

// "This is mine!"
app.post("/api/items/:id/claim", async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) return res.status(400).json({ error: "Bad id" });
    const claimedBy = clean(req.body?.name, 40) || null;
    const { rows } = await query(
      `update public.items
         set status = 'claimed', claimed_by = $2, claimed_at = now()
       where id = $1 and status = 'waiting'
       returning *`,
      [id, claimedBy]
    );
    if (!rows.length) return res.status(409).json({ error: "Already claimed or not found" });
    res.json(toItem(rows[0]));
  } catch (err) { next(err); }
});

// Stream the photo from the private S3 bucket
app.get("/api/items/:id/photo", async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) return res.status(400).end();
    const { rows } = await query("select photo_key from public.items where id = $1", [id]);
    if (!rows.length || !rows[0].photo_key) return res.status(404).end();
    const obj = await getPhoto(rows[0].photo_key);
    res.set("Content-Type", obj.ContentType || "image/jpeg");
    res.set("Cache-Control", "public, max-age=86400");
    obj.Body.pipe(res);
  } catch (err) { next(err); }
});

// Stage safety: remove a post from the big screen (needs ADMIN_KEY)
app.delete("/api/items/:id", async (req, res, next) => {
  try {
    const key = process.env.ADMIN_KEY;
    if (!key || req.get("x-admin-key") !== key) return res.status(403).json({ error: "Forbidden" });
    const id = toId(req.params.id);
    if (!id) return res.status(400).end();
    await query("delete from public.items where id = $1", [id]);
    res.status(204).end();
  } catch (err) { next(err); }
});

// Errors
app.use((err, _req, res, _next) => {
  if (err?.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "Photo is too large (max 5 MB)" });
  console.error(err);
  res.status(500).json({ error: "Something went wrong" });
});

// Manual Mode creates the table on RDS at startup.
// Easy Mode: Amplify applies migrations/ during every deploy, so we skip it.
if (MODE === "manual") await initSchema();

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || "0.0.0.0";
app.listen(port, host, () => console.log(`Lost & Found (${MODE} mode) listening on ${host}:${port}`));
