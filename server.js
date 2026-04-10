const express = require("express");
const multer = require("multer");
const fs = require("fs");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");
const cors = require("cors");
const path = require("path");
const crypto = require("crypto");

const app = express();
app.use(express.json());
app.use(cors());
app.use(express.static("public"));

const SECRET = "mysecretkey";
const USERS_FILE = "users.json";
const SHARES_FILE = "shares.json";
const QUOTA_LIMIT = 100 * 1024 * 1024; // 100MB

if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, "[]");
if (!fs.existsSync(SHARES_FILE)) fs.writeFileSync(SHARES_FILE, "[]");
if (!fs.existsSync("uploads")) fs.mkdirSync("uploads");

// --- ABI-FUNKTSIOONID ---
function getFolderSize(dirPath) {
    let size = 0;
    if (!fs.existsSync(dirPath)) return 0;
    const files = fs.readdirSync(dirPath);
    for (let file of files) {
        const filePath = path.join(dirPath, file);
        if (fs.statSync(filePath).isFile()) size += fs.statSync(filePath).size;
        else if (fs.statSync(filePath).isDirectory()) size += getFolderSize(filePath);
    }
    return size;
}

function authenticateToken(req, res, next) {
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];
    if (!token) return res.sendStatus(401);
    jwt.verify(token, SECRET, (err, user) => {
        if (err) return res.sendStatus(403);
        req.user = user;
        next();
    });
}

// --- MULTER ---
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const p = path.join(__dirname, "uploads", req.user.username, req.query.folder || "");
        fs.mkdirSync(p, { recursive: true });
        cb(null, p);
    },
    filename: (req, file, cb) => cb(null, Date.now() + "-" + file.originalname)
});
const upload = multer({ storage });

const profileStorage = multer.diskStorage({
    destination: (req, file, cb) => {
        const p = path.join(__dirname, "uploads", req.user.username);
        fs.mkdirSync(p, { recursive: true });
        cb(null, p);
    },
    filename: (req, file, cb) => cb(null, "avatar.jpg")
});
const uploadProfile = multer({ storage: profileStorage });

// --- ROUTES ---
app.post("/register", async (req, res) => {
    const { username, password } = req.body;
    const users = JSON.parse(fs.readFileSync(USERS_FILE));
    if (users.find(u => u.username === username)) return res.status(400).send("User exists");
    const hashed = await bcrypt.hash(password, 10);
    users.push({ username, password: hashed });
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
    res.send("OK");
});

app.post("/login", async (req, res) => {
    const { username, password } = req.body;
    const users = JSON.parse(fs.readFileSync(USERS_FILE));
    const user = users.find(u => u.username === username);
    if (!user || !(await bcrypt.compare(password, user.password))) return res.status(401).send("Viga");
    res.json({ token: jwt.sign({ username }, SECRET) });
});

app.get("/files", authenticateToken, (req, res) => {
    const userDir = path.join(__dirname, "uploads", req.user.username, req.query.folder || "");
    if (!fs.existsSync(userDir)) return res.json([]);
    const items = fs.readdirSync(userDir, { withFileTypes: true });
    res.json(items.filter(i => i.name !== "avatar.jpg" && i.name !== ".trash").map(i => ({
        name: i.name, isFolder: i.isDirectory()
    })));
});

app.post("/upload", authenticateToken, upload.single("file"), (req, res) => {
    const used = getFolderSize(path.join(__dirname, "uploads", req.user.username));
    if (used > QUOTA_LIMIT) {
        if (req.file) fs.unlinkSync(req.file.path);
        return res.status(400).send("Limiit täis!");
    }
    res.send("OK");
});

// Profiil
app.post("/update-avatar", authenticateToken, uploadProfile.single("avatar"), (req, res) => res.send("OK"));
app.get("/avatar", authenticateToken, (req, res) => {
    const p = path.join(__dirname, "uploads", req.user.username, "avatar.jpg");
    fs.existsSync(p) ? res.sendFile(p) : res.status(404).send("No");
});

app.post("/update-profile", authenticateToken, async (req, res) => {
    const { newUsername, newPassword } = req.body;
    let users = JSON.parse(fs.readFileSync(USERS_FILE));
    const idx = users.findIndex(u => u.username === req.user.username);
    if (newUsername && newUsername !== req.user.username) {
        const oldP = path.join(__dirname, "uploads", req.user.username);
        const newP = path.join(__dirname, "uploads", newUsername);
        if (fs.existsSync(oldP)) fs.renameSync(oldP, newP);
        users[idx].username = newUsername;
    }
    if (newPassword) users[idx].password = await bcrypt.hash(newPassword, 10);
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
    res.send("OK");
});

// Jagamine
app.post("/share/:file", authenticateToken, (req, res) => {
    const shareId = crypto.randomBytes(8).toString("hex");
    const shares = JSON.parse(fs.readFileSync(SHARES_FILE));
    shares.push({ id: shareId, owner: req.user.username, path: path.join(req.query.folder || "", req.params.file), originalName: req.params.file });
    fs.writeFileSync(SHARES_FILE, JSON.stringify(shares, null, 2));
    res.json({ link: `/public/share/${shareId}` });
});

app.get("/public/share/:id", (req, res) => {
    const shares = JSON.parse(fs.readFileSync(SHARES_FILE));
    const s = shares.find(x => x.id === req.params.id);
    if (!s) return res.status(404).send("Link aegunud");
    res.download(path.join(__dirname, "uploads", s.owner, s.path), s.originalName);
});

app.get("/quota", authenticateToken, (req, res) => {
    const used = getFolderSize(path.join(__dirname, "uploads", req.user.username));
    res.json({ used, limit: QUOTA_LIMIT, percent: (used / QUOTA_LIMIT) * 100 });
});

app.delete("/delete/:file", authenticateToken, (req, res) => {
    const p = path.join(__dirname, "uploads", req.user.username, req.query.folder || "", req.params.file);
    if (fs.existsSync(p)) fs.unlinkSync(p);
    res.send("OK");
});

app.get("/download/:file", authenticateToken, (req, res) => {
    res.download(path.join(__dirname, "uploads", req.user.username, req.query.folder || "", req.params.file));
});

app.post("/folder", authenticateToken, (req, res) => {
    fs.mkdirSync(path.join(__dirname, "uploads", req.user.username, req.body.folder), { recursive: true });
    res.send("OK");
});

app.listen(3000, () => console.log("Server port 3000"));