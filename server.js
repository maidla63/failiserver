const express = require("express")
const multer = require("multer")
const fs = require("fs")
const jwt = require("jsonwebtoken")
const bcrypt = require("bcrypt")
const cors = require("cors")

const app = express()

app.use(express.json())
app.use(cors())
app.use(express.static("public"))

const SECRET = "mysecretkey"
const crypto = require("crypto")

// AUTH MIDDLEWARE

function authenticateToken(req, res, next) {

 const authHeader = req.headers["authorization"]
 const token = authHeader && authHeader.split(" ")[1]

 if (!token) {
  return res.sendStatus(401)
 }

 jwt.verify(token, SECRET, (err, user) => {
  if (err) return res.sendStatus(403)

  req.user = user
  next()
 })

}


// MULTER STORAGE

const storage = multer.diskStorage({
 destination: function(req, file, cb) {

  const userFolder = "uploads/" + req.user.username

  if (!fs.existsSync(userFolder)) {
   fs.mkdirSync(userFolder, { recursive: true })
  }

  cb(null, userFolder)
 },

 filename: function(req, file, cb) {
  cb(null, Date.now() + "-" + file.originalname)
 }

})

const upload = multer({ storage })


// UPLOAD

app.post("/upload", authenticateToken, upload.single("file"), (req, res) => {
 res.send("File uploaded")
})


// FILE LIST

app.get("/files", authenticateToken, (req, res) => {

 const userFolder = "uploads/" + req.user.username

 if (!fs.existsSync(userFolder)) {
  return res.json([])
 }

 fs.readdir(userFolder, (err, files) => {
  res.json(files)
 })

})


// DOWNLOAD

app.get("/download/:file", authenticateToken, (req, res) => {

 const file = req.params.file
 const path = "uploads/" + req.user.username + "/" + file

 res.download(path)

})


// REGISTER

app.post("/register", async (req, res) => {

 const { username, password } = req.body

 const users = JSON.parse(fs.readFileSync("users.json"))

 const hashedPassword = await bcrypt.hash(password, 10)

 users.push({
  username,
  password: hashedPassword
 })

 fs.writeFileSync("users.json", JSON.stringify(users, null, 2))

 res.send("User registered")

})


// LOGIN

app.post("/login", async (req, res) => {

 const { username, password } = req.body

 const users = JSON.parse(fs.readFileSync("users.json"))

 const user = users.find(u => u.username === username)

 if (!user) {
  return res.status(401).send("User not found")
 }

 const valid = await bcrypt.compare(password, user.password)

 if (!valid) {
  return res.status(401).send("Wrong password")
 }

 const token = jwt.sign({ username }, SECRET)

 res.json({ token })

})


app.delete("/delete/:file", authenticateToken, (req, res) => {

 const file = req.params.file
 const path = "uploads/" + req.user.username + "/" + file

 if (fs.existsSync(path)) {
  fs.unlinkSync(path)
 }

 res.send("File deleted")

})



app.post("/share/:file", authenticateToken, (req, res) => {

 const file = req.params.file

 const shareId = crypto.randomBytes(6).toString("hex")

 const shares = JSON.parse(fs.readFileSync("shares.json"))

 shares.push({
  id: shareId,
  user: req.user.username,
  file: file
 })

 fs.writeFileSync("shares.json", JSON.stringify(shares, null, 2))

 res.json({
  link: "http://localhost:3000/share/" + shareId
 })

})



app.get("/share/:id", (req, res) => {

 const id = req.params.id

 const shares = JSON.parse(fs.readFileSync("shares.json"))

 const share = shares.find(s => s.id === id)

 if (!share) {
  return res.send("Not found")
 }

 const path = "uploads/" + share.user + "/" + share.file

 res.download(path)

})



// SERVER

app.listen(3000, () => {
 console.log("Server running on port 3000")
})