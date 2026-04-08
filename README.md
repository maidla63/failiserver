# 📁 Failiserver

**Failiserver** on lihtne ja tõhus Node.js põhine failihaldus- ja jagamise platvorm. See võimaldab kasutajatel registreeruda, faile üles laadida, neid hallata ning jagada unikaalsete avalike linkide kaudu. Sobib ideaalselt väiksemateks projektideks, privaatseks pilveks või testimiseks.

---

## ✨ Funktsioonid

* 👤 **Autentimine**: Kasutajate registreerimine ja sisselogimine turvalise **JWT** (JSON Web Token) abil.
* 📤 **Failihaldus**: Failide üleslaadimine, nimekirja kuvamine ja kustutamine.
* ⬇️ **Allalaadimine**: Turvaline juurdepääs oma failidele.
* 🔗 **Jagamine**: Genereeri unikaalne link, mille kaudu saavad teised faili alla laadida ilma sisselogimiseta.
* 🔒 **Turvalisus**: Paroolid on krüpteeritud **bcrypt** abil.

---

## 🛠 Tehnoloogiad

- **Node.js** - Töökeskkond
- **Express** - Veebiraamistik
- **JWT** - Autentimine
- **Multer** - Failide üleslaadimise käitleja
- **Bcrypt** - Paroolide räsimine
- **CORS** - Ressursside jagamise lubamine

---

## 🚀 Käivitamine

Järgi neid samme, et projekt oma masinas tööle panna:

1.  **Klooni repositoorium:**
    ```bash
    git clone [https://github.com/maidla63/failiserver.git](https://github.com/maidla63/failiserver.git)
    cd failiserver
    ```

2.  **Paigalda sõltuvused:**
    ```bash
    npm install
    ```

3.  **Loo vajalikud andmefailid ja kaustad:**
    ```bash
    echo "[]" > users.json
    echo "[]" > shares.json
    mkdir uploads
    ```

4.  **Käivita server:**
    ```bash
    node server.js
    ```

Server on nüüd aktiivne aadressil: `http://localhost:3000`

---

## 📡 API Otspunktid

### Kasutaja (Autentimine)
- `POST /register` – Registreeri uus kasutaja. Kere: `{ "username": "...", "password": "..." }`
- `POST /login` – Logi sisse ja saa JWT token. Vastus: `{ "token": "..." }`

### Failid (Nõuab Authorization päist)
- `POST /upload` – Lae fail üles (kasutades `multipart/form-data`)
- `GET /files` – Sinu failide nimekiri
- `GET /download/:file` – Faili allalaadimine
- `DELETE /delete/:file` – Faili eemaldamine serverist

### Jagamine
- `POST /share/:file` – Loo failile jagamislink. Vastus: `{ "link": "..." }`
- `GET /share/:id` – Jagatud faili allalaadimine (avalik)

---

## 📂 Failide struktuur

```text
failiserver/
├── server.js       # Rakenduse tuum ja API loogika
├── users.json      # Kasutajate andmebaas (JSON kujul)
├── shares.json     # Jagatud linkide register
├── uploads/        # Kaust, kuhu salvestatakse failid
├── public/         # Staatilised failid (frontend)
├── package.json    # Projekti info ja sõltuvused
└── README.md       # Projekti dokumentatsioon
