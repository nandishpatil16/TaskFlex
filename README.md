# TaskFlex — Project & Employee Management System

**Live demo:** https://task-flex-ashen.vercel.app (Vercel, static build of `frontend/`, runs fully in the browser with demo data).

Demo logins: Manager `elena.vance@taskflex.io` / `Manager@2026` · Employee `marcus.chen@taskflex.io` / `Employee@2026`

Mini Project — Angadi Institute of Technology and Management, Belagavi.


Full-stack IT/Tech task management platform featuring **Dual Animated Login Portals (Manager & Employee)**, **Automatic Skill-Balanced Project Workflow Division**, **Live Round Progress Graphs**, **2-Day Advance Deadline Reminders**, **One-Click 10-Minute Hall Meeting Broadcasts**, **In-Website Report Submission & Review**, and **Direct Employee Contact Directory**, backed by **Firebase (Firestore, Auth, Cloud Functions)** with an instant **Local Sync Mode** for zero-config execution.

## Quick Start (Zero-Config Local Mode)

### 1. Start Backend API (`http://127.0.0.1:8010`)
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8010
```

### 2. Start Frontend (`http://localhost:5174`)
```powershell
cd frontend
npm install
npm run dev
```

### Demo Accounts
- **Manager Command Portal**: `elena.vance@nexacore.io` / `Manager@2026`
- **Employee Workspace Portal**: `marcus.chen@nexacore.io` (or `priya.nair@nexacore.io`, `daniel.okafor@nexacore.io`, `sofia.alvarez@nexacore.io`, `liam.patel@nexacore.io`) / `Employee@2026`
- **Employee Invite Signup Code**: `INV-NEXA-2026` (`alex.rivera@nexacore.io`)

## Connecting Live Firebase
1. Copy `frontend/.env.example` to `frontend/.env` and add your Firebase Web SDK keys (`VITE_FIREBASE_*`).
2. Set `DATA_MODE=firebase` and `FIREBASE_SERVICE_ACCOUNT_PATH=...` in `backend/.env`.
3. Deploy Firestore rules, indexes, and scheduled Cloud Functions (`functions/main.py`):
   ```bash
   firebase deploy --only firestore,functions,hosting
   ```
