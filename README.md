# FiLan — Personalized Fitness & Nutrition Platform

> **Live Deployment (Online Demo):**
> - **Web App:** [`https://fitness-nutrition-web.onrender.com`](https://fitness-nutrition-web.onrender.com)
>
> *(Note: If the backend is hosted on Render's Free Plan, the very first request after idle sleep may take 30–50 seconds for the server to spin up.)*/
> *Drive (including Final Report, Logbook and Slides): [`https://drive.google.com/drive/folders/12gp1YQ32QlsBC_gcYD0R9NpGDaTFH2MW?usp=sharing`](https://drive.google.com/drive/folders/12gp1YQ32QlsBC_gcYD0R9NpGDaTFH2MW?usp=sharing)*

---

## 1. Tech Stack & Tooling

| Layer | Technologies / Libraries | Configuration File |
| --- | --- | --- |
| **Frontend** | React 19, Vite 8, React Router 7, Axios, Recharts 3, Three.js, Lucide React, Tailwind CSS 4 | `frontend/package.json` |
| **Backend** | Python 3.11+, FastAPI, Uvicorn, SQLAlchemy 2, Psycopg 3 (`postgresql+psycopg`), Pydantic v2, PyJWT, Argon2 (`pwdlib`) | `backend/requirements.txt` |
| **Database** | PostgreSQL (Local for development / Supabase PostgreSQL for production) | `backend/.env` |
| **Deployment** | Render (Static Site for Frontend & Python Web Service for Backend) + Supabase | `render.yaml` |

---

## 2. Prerequisites & Installation (Linux / macOS / Windows)

To run the project locally, install **4 core tools**: **Git**, **Python (3.11+)**, **Node.js (LTS v20+ / v24+)**, and **PostgreSQL (15+)**.

### A. Linux (Ubuntu / Debian / WSL)

```bash
# 1. Update apt and install Git, Python, venv, and PostgreSQL
sudo apt update
sudo apt install -y git python3 python3-pip python3-venv postgresql postgresql-contrib curl

# 2. Install Node.js LTS (e.g., v24 via NodeSource)
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt install -y nodejs

# 3. Start PostgreSQL service (on WSL, run this whenever restarting your machine)
sudo service postgresql start
sudo service postgresql status

# 4. Verify installations
git --version && python3 --version && node -v && npm -v && psql --version
```

### B. macOS

Recommended via **Homebrew** (`https://brew.sh`):

```bash
# 1. Install Homebrew (if not already installed)
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# 2. Install Git, Python, Node.js, and PostgreSQL
brew install git python node postgresql@16

# 3. Start PostgreSQL background service
brew services start postgresql@16

# (If `psql` is not found in PATH on Apple Silicon, add this line to ~/.zshrc):
# export PATH="/opt/homebrew/opt/postgresql@16/bin:$PATH"

# 4. Verify installations
git --version && python3 --version && node -v && npm -v && psql --version
```

### C. Windows

Open **PowerShell** (as **Administrator** if prompted) and install via `winget` — or download the official `.exe`/`.msi` installers directly:

```powershell
# Install via winget
winget install Git.Git
winget install Python.Python.3.12
winget install OpenJS.NodeJS.LTS
winget install PostgreSQL.PostgreSQL.16
```

Or download manually:
- **Git:** https://git-scm.com/downloads/win
- **Python (check *"Add Python to PATH"* during installation):** https://www.python.org/downloads/windows/
- **Node.js LTS:** https://nodejs.org/
- **PostgreSQL (includes `psql`; remember the password you set for the `postgres` user):** https://www.postgresql.org/download/windows/

Open a new Terminal/PowerShell window and verify:

```powershell
git --version
py --version
node -v
npm -v
```

---

## 3. Clone the Repository

```bash
git clone git@github.com:Nhan10092007/Individualized_Nutritional_-_Fitness_Orientation.git
cd Individualized_Nutritional_-_Fitness_Orientation
```

*(Or via HTTPS if you do not have an SSH key configured:)*

```bash
git clone https://github.com/Nhan10092007/Individualized_Nutritional_-_Fitness_Orientation.git
cd Individualized_Nutritional_-_Fitness_Orientation
```

---

## 4. Database Setup & Environment Configuration (`.env`)

### Step 4.1: Create PostgreSQL User and `fitness_app` Database

**Linux / Ubuntu / WSL:**

```bash
sudo service postgresql start
sudo -u postgres psql -c "CREATE USER fitness_user WITH PASSWORD 'fitness_pass' CREATEDB SUPERUSER;"
sudo -u postgres psql -c "CREATE DATABASE fitness_app OWNER fitness_user;"
```

**macOS:**

```bash
createuser -s fitness_user
psql postgres -c "ALTER USER fitness_user WITH PASSWORD 'fitness_pass';"
createdb -O fitness_user fitness_app
```

**Windows (open `SQL Shell (psql)` or PowerShell):**

```powershell
# Log in as the postgres superuser (enter the password set during PostgreSQL installation)
psql -U postgres -h localhost -p 5432
```

At the `postgres=#` prompt, run these SQL commands and type `\q` to exit:

```sql
CREATE USER fitness_user WITH PASSWORD 'fitness_pass' CREATEDB SUPERUSER;
CREATE DATABASE fitness_app OWNER fitness_user;
\q
```

*(You may customize `fitness_user` / `fitness_pass` as long as they match `backend/.env` in the next step.)*

### Step 4.2: Configure `backend/.env`

From the project root directory:

- **Linux / macOS:**
  ```bash
  cp backend/.env.example backend/.env
  ```
- **Windows (PowerShell):**
  ```powershell
  Copy-Item backend\.env.example backend\.env
  ```

Open `backend/.env` and set the PostgreSQL connection string (you **must** use the **`postgresql+psycopg://`** prefix because the project uses the **Psycopg 3** driver):

```env
DATABASE_URL=postgresql+psycopg://fitness_user:fitness_pass@localhost:5432/fitness_app
JWT_SECRET_KEY=dev-secret-key-change-in-production
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=10080
```

*(Note for Frontend: When running locally with Vite, `frontend/vite.config.js` already proxies `/api` requests to `http://127.0.0.1:8000`, so no `frontend/.env` file is needed for local development.)*

---

## 5. Install Dependencies & Seed the Local Database

### Step 5.1: Create & Activate Python Virtual Environment (`.venv`)

Navigate into `backend/`:

```bash
cd backend
```

**Linux / macOS / WSL:**

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

**Windows (PowerShell):**

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

*(If PowerShell blocks `Activate.ps1`, run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once, or use Git Bash with `source .venv/Scripts/activate`.)*

### Step 5.2: Seed the Database

Make sure you are inside `backend/` with `.venv` activated and PostgreSQL running, then run the seed script so SQLAlchemy ORM automatically creates all tables and imports the curated **200 foods** (`backend/data/vietnam_foods_curated.json`) and **65 exercises** (`backend/data/exercises_65.json`):

```bash
# Create tables and import foods & exercises (preserves existing user accounts)
python -m scripts.import_curated_json

# Or also wipe all existing user accounts when doing a full reset:
python -m scripts.import_curated_json --reset-users
```

*(A successful run prints `[SUCCESS] Đã reset dữ liệu cũ tại: ...` along with `foods: 200` and `exercises: 65`.)*

*(Optional)* Verify the tables using `psql`:

```bash
psql "postgresql://fitness_user:fitness_pass@localhost:5432/fitness_app" -c "\dt"
```

---

## 6. Start the Project Locally

Open **2 Terminal windows** side by side:

### Terminal 1 — Start Backend (FastAPI)

```bash
cd backend
source .venv/bin/activate        # Windows PowerShell: .\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload
```

- **Backend API:** `http://127.0.0.1:8000`
- **Swagger UI (Interactive API Docs):** `http://127.0.0.1:8000/docs`

### Terminal 2 — Start Frontend (React + Vite)

```bash
cd frontend
npm install      # required on first run or after pulling new dependencies
npm run dev
```

- **Web App (Local):** `http://localhost:5173`

---

## 7. Project Structure

```text
.
├── backend/
│   ├── app/
│   │   ├── algorithms/       # Biometrics (BMR/TDEE/Macro), workout splitter, meal optimizer, progression advisor
│   │   ├── models/           # SQLAlchemy ORM models (users, foods, exercises, meal_plans, workout_plans, logs...)
│   │   ├── routers/          # FastAPI routes (/api/auth, /api/users, /api/workout, /api/nutrition, /api/exercises, /api/progress)
│   │   ├── schemas/          # Pydantic request/response schemas
│   │   ├── config.py         # Environment settings loader (reads backend/.env)
│   │   ├── database.py       # PostgreSQL/SQLAlchemy engine & table initialization
│   │   └── main.py           # FastAPI entry point
│   ├── data/
│   │   ├── vietnam_foods_curated.json   # 200 curated Vietnamese & USDA foods
│   │   └── exercises_65.json            # 65 exercises with instructions & medical contraindications
│   ├── scripts/
│   │   └── import_curated_json.py       # Local/remote database seed script from curated JSON files
│   ├── .env.example
│   └── requirements.txt
├── frontend/
│   ├── public/               # App logo & dashboard feature preview images
│   ├── src/
│   │   ├── components/       # Shared UI components, modals, 3D gym map
│   │   ├── pages/            # Dashboard, Onboarding, Workout, Exercises, Nutrition, Progress, Profile pages
│   │   ├── services/         # Axios API clients
│   │   └── styles/           # Themes & stylesheets
│   ├── package.json
│   └── vite.config.js        # Dev proxy /api -> http://127.0.0.1:8000
├── docs/                     # Algorithm specifications & domain references
├── render.yaml               # Render deployment blueprint (Frontend + Backend)
└── README.md
```

---

## 8. Troubleshooting Common Issues

1. **`connection refused` on port `5432` (WSL / Linux / macOS):**
   PostgreSQL is not running. Start it with `sudo service postgresql start` (Linux/WSL) or `brew services start postgresql@16` (macOS).
2. **`password authentication failed` or `No module named 'psycopg2'`:**
   Verify the username/password in `backend/.env` and ensure `DATABASE_URL` begins with **`postgresql+psycopg://`** (not `postgresql://` or `postgresql+psycopg2://`).
3. **Frontend build/dev fails with missing packages such as `three` or `tailwindcss` after `git pull`:**
   Run `cd frontend && npm install` to install updated packages from `frontend/package.json`.
4. **Blank page or `/api/...` returns `500`/`404` locally:**
   Make sure the Backend server (`uvicorn app.main:app --reload`) is running on port `8000` before using the Frontend at `http://localhost:5173`.
