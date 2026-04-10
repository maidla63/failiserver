const express = require("express")
const multer = require("multer")
const fs = require("fs")
const jwt = require("jsonwebtoken")
const bcrypt = require("bcrypt")
const cors = require("cors")
const path = require("path")
const crypto = require("crypto")

const app = express()

// middlewares
app.use(express.json())
app.use(cors())
app.use(express.static("public"))

// TODO: move to env later
const SECRET = "mysecretkey"

const USERS_FILE = "users.json"
const SHARES_FILE = "shares.json"

// 100mb for now, might increase later
const QUOTA_LIMIT = 100 * 1024 * 1024

// make sure files exist (quick setup)
if (!fs.existsSync(USERS_FILE)) {
fs.writeFileSync(USERS_FILE, "[]")
}

if (!fs.existsSync(SHARES_FILE)) {
fs.writeFileSync(SHARES_FILE, "[]")
}

// uploads folder
if (!fs.existsSync("uploads")) {
fs.mkdirSync("uploads")
}

// ============================
// HELPER FUNCTIONS
// ============================

// get folder size recursive
// not the fastest but works fine
function getFolderSize(folder){

let total = 0

if(!fs.existsSync(folder)){
return 0
}

const files = fs.readdirSync(folder)

for(let f of files){

const full = path.join(folder, f)

const stat = fs.statSync(full)

if(stat.isFile()){
total += stat.size
}
else if(stat.isDirectory()){
total += getFolderSize(full)
}

}

return total

}

// auth middleware
function authenticateToken(req,res,next){

const authHeader = req.headers["authorization"]

let token = null

if(authHeader){
token = authHeader.split(" ")[1]
}

if(!token){
return res.sendStatus(401)
}

jwt.verify(token, SECRET, (err,user)=>{

if(err){
return res.sendStatus(403)
}

req.user = user

next()

})

}

// ============================
// MULTER
// ============================

const storage = multer.diskStorage({

destination: (req,file,cb)=>{

const folder =
path.join(
__dirname,
"uploads",
req.user.username,
req.query.folder || ""
)

// create if not exist
fs.mkdirSync(folder,{recursive:true})

cb(null, folder)

},

filename:(req,file,cb)=>{

// timestamp so files don't clash
const name =
Date.now() + "-" + file.originalname

cb(null, name)

}

})

const upload = multer({
storage: storage
})

// avatar upload
const profileStorage = multer.diskStorage({

destination:(req,file,cb)=>{

const folder =
path.join(__dirname,"uploads",req.user.username)

fs.mkdirSync(folder,{recursive:true})

cb(null,folder)

},

filename:(req,file,cb)=>{

// always override avatar
cb(null,"avatar.jpg")

}

})

const uploadProfile = multer({
storage: profileStorage
})

// ============================
// AUTH
// ============================

app.post("/register", async (req,res)=>{

const username = req.body.username
const password = req.body.password

const users =
JSON.parse(fs.readFileSync(USERS_FILE))

const exists =
users.find(u => u.username === username)

if(exists){
return res.status(400).send("User exists")
}

const hashed =
await bcrypt.hash(password,10)

users.push({
username: username,
password: hashed
})

fs.writeFileSync(
USERS_FILE,
JSON.stringify(users,null,2)
)

res.send("OK")

})

app.post("/login", async (req,res)=>{

const {username,password} = req.body

const users =
JSON.parse(fs.readFileSync(USERS_FILE))

const user =
users.find(u=>u.username === username)

if(!user){
return res.status(401).send("Viga")
}

const valid =
await bcrypt.compare(password,user.password)

if(!valid){
return res.status(401).send("Viga")
}

const token =
jwt.sign({username}, SECRET)

res.json({
token: token
})

})

// ============================
// FILES
// ============================

app.get("/files", authenticateToken, (req,res)=>{

const userDir =
path.join(
__dirname,
"uploads",
req.user.username,
req.query.folder || ""
)

if(!fs.existsSync(userDir)){
return res.json([])
}

const items =
fs.readdirSync(userDir,{withFileTypes:true})

const result =
items
.filter(i =>
i.name !== "avatar.jpg" &&
i.name !== ".trash"
)
.map(i => ({
name: i.name,
isFolder: i.isDirectory()
}))

res.json(result)

})

// ============================
// UPLOAD
// ============================

app.post(
"/upload",
authenticateToken,
upload.single("file"),
(req,res)=>{

const used =
getFolderSize(
path.join(
__dirname,
"uploads",
req.user.username
)
)

if(used > QUOTA_LIMIT){

if(req.file){
fs.unlinkSync(req.file.path)
}

return res
.status(400)
.send("Limiit täis!")

}

res.send("OK")

})

// ============================
// PROFILE
// ============================

app.post(
"/update-avatar",
authenticateToken,
uploadProfile.single("avatar"),
(req,res)=>{

res.send("OK")

})

app.get("/avatar",
authenticateToken,
(req,res)=>{

const avatarPath =
path.join(
__dirname,
"uploads",
req.user.username,
"avatar.jpg"
)

if(fs.existsSync(avatarPath)){
res.sendFile(avatarPath)
}
else{
res.status(404).send("No")
}

})

app.post(
"/update-profile",
authenticateToken,
async (req,res)=>{

const {newUsername,newPassword} =
req.body

let users =
JSON.parse(fs.readFileSync(USERS_FILE))

const index =
users.findIndex(
u => u.username === req.user.username
)

if(newUsername &&
newUsername !== req.user.username){

const oldPath =
path.join(
__dirname,
"uploads",
req.user.username
)

const newPath =
path.join(
__dirname,
"uploads",
newUsername
)

if(fs.existsSync(oldPath)){
fs.renameSync(oldPath,newPath)
}

users[index].username = newUsername

}

if(newPassword){

users[index].password =
await bcrypt.hash(newPassword,10)

}

fs.writeFileSync(
USERS_FILE,
JSON.stringify(users,null,2)
)

res.send("OK")

})

// ============================
// SHARE
// ============================

app.post(
"/share/:file",
authenticateToken,
(req,res)=>{

const shareId =
crypto.randomBytes(8).toString("hex")

const shares =
JSON.parse(fs.readFileSync(SHARES_FILE))

shares.push({
id: shareId,
owner: req.user.username,
path: path.join(
req.query.folder || "",
req.params.file
),
originalName: req.params.file
})

fs.writeFileSync(
SHARES_FILE,
JSON.stringify(shares,null,2)
)

res.json({
link: "/public/share/" + shareId
})

})

app.get("/public/share/:id",(req,res)=>{

const shares =
JSON.parse(fs.readFileSync(SHARES_FILE))

const share =
shares.find(x=>x.id === req.params.id)

if(!share){
return res
.status(404)
.send("Link aegunud")
}

const filePath =
path.join(
__dirname,
"uploads",
share.owner,
share.path
)

res.download(
filePath,
share.originalName
)

})

// ============================
// QUOTA
// ============================

app.get("/quota",
authenticateToken,
(req,res)=>{

const used =
getFolderSize(
path.join(
__dirname,
"uploads",
req.user.username
)
)

res.json({
used,
limit: QUOTA_LIMIT,
percent:
(used / QUOTA_LIMIT) * 100
})

})

// ============================
// DELETE
// ============================

app.delete(
"/delete/:file",
authenticateToken,
(req,res)=>{

const filePath =
path.join(
__dirname,
"uploads",
req.user.username,
req.query.folder || "",
req.params.file
)

if(fs.existsSync(filePath)){
fs.unlinkSync(filePath)
}

res.send("OK")

})

// ============================
// DOWNLOAD
// ============================

app.get(
"/download/:file",
authenticateToken,
(req,res)=>{

const filePath =
path.join(
__dirname,
"uploads",
req.user.username,
req.query.folder || "",
req.params.file
)

res.download(filePath)

})

// ============================
// CREATE FOLDER
// ============================

app.post(
"/folder",
authenticateToken,
(req,res)=>{

const folder =
path.join(
__dirname,
"uploads",
req.user.username,
req.body.folder
)

fs.mkdirSync(folder,{recursive:true})

res.send("OK")

})

// ============================
// SERVER
// ============================

const PORT = 3000

app.listen(PORT, ()=>{

console.log("Server port " + PORT)

})