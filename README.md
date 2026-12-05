# Smart Clinic Queue, Token Management & Digital Prescription API

---

## A. Problem Statement

### Problem Definition
Outpatient clinics and polyclinics frequently rely on manual paper slips, physical waiting-room registers, and uncoordinated verbal callouts to manage patient queues. This leads to:
- **Zero visibility into queue position or wait time**, forcing patients to crowd waiting areas for hours.
- **No atomic token numbering**, causing duplicate or skipped numbers when multiple reception desks operate concurrently.
- **Fragmented prescription records**, where paper prescriptions are easily lost and doctors lack quick access to a patient's historical visits.
- **Lack of operational analytics**, leaving clinic administrators unable to measure average wait times, consultation durations, no-show rates, or doctor workload.

### Target Users & Real-World Use Case
- **Target Users:** Outpatient clinics, specialty departments (Cardiology, Dermatology, General Medicine), hospital reception desks, doctors, clinic administrators, and patients.
- **Real-World Use Case:** A patient registers online, browses active clinics, books a queue token for the day, and tracks their live position and estimated wait time from their phone. A receptionist or doctor calls the next patient in priority order (`urgent` before `normal`), transitions the token through consultation states, and issues a structured digital prescription linked to that visit—automatically archiving it into the patient's medical history while feeding real-time analytics to clinic administrators.

### Why This Application Is Needed
Digitizing the token lifecycle and prescription workflow eliminates waiting-room bottlenecks, enforces strict medical data privacy via Role-Based Access Control (RBAC) and ownership checks, guarantees race-free token sequencing under concurrent bookings, and provides actionable MongoDB aggregation metrics for clinic capacity planning.

---

## B. Solution & Technology Stack

### Proposed Solution
A RESTful backend API built with **Node.js**, **Express.js**, and **MongoDB (Mongoose)** following a clean **Model-View-Controller (MVC)** architecture. The system models `User`, `Clinic`, `Counter`, `Token`, and `Prescription` collections with compound indexes, JWT dual-token authentication (access + refresh tokens), role-based and ownership-based authorization, and MongoDB aggregation pipelines.

### Implemented Features & Functionalities
1. **Authentication & Security (`bcrypt` + Dual JWT):**
   - User registration & login with `bcryptjs` password hashing.
   - Short-lived JWT Access Tokens (`15m`) and rotatable JWT Refresh Tokens (`7d`) stored per user.
   - `helmet` security headers, `cors`, and centralized error normalization (`CastError`, duplicate key `11000`, `ValidationError`, JWT errors).
2. **Clinic Management:**
   - Admin creation, updating, and soft-deactivation of clinics mapped to specific doctors, departments, daily token limits, and average consultation durations.
3. **Atomic Token Booking & Live Queue Engine:**
   - Race-free daily sequential token numbering per clinic using `Counter.findOneAndUpdate` (`$inc`).
   - Duplicate active booking prevention and daily capacity enforcement.
   - Priority-aware queue ordering (`urgent` ahead of `normal`, then FIFO by `tokenNumber`).
   - Live queue position and estimated wait time calculation.
   - Strict state-machine transitions: `waiting` -> `called` -> `in-consultation` -> `completed` (plus `cancelled` / `no-show`).
4. **Digital Prescriptions & Medical History:**
   - Structured prescriptions (`diagnosis`, `symptoms`, `medicines[]`, `notes`, `followUpDate`) bound 1:1 to a `Token`.
   - Doctor ownership verification (only the assigned doctor for an active/completed consultation can prescribe).
   - Auto-completion of `in-consultation` tokens upon prescribing.
   - Patient and doctor prescription history endpoints with strict ownership checks.
5. **Analytics & Indexing (MongoDB Aggregation):**
   - Clinic summary (status breakdown, average wait time, average consultation duration).
   - Daily trends (last 30 days volume, completed, cancelled, no-show counts).
   - Doctor workload metrics via `$group` + `$lookup`.

### Technologies, Tools, Frameworks & Libraries

| Category | Technology / Library | Purpose in Solution |
|---|---|---|
| Runtime | **Node.js (v24+)** | Asynchronous event-driven JavaScript runtime |
| Framework | **Express.js (`^4.21.2`)** | REST routing, middleware chain, and error handling |
| Database & ODM | **MongoDB + Mongoose (`^8.9.5`)** | Schema validation, compound indexes, atomic counters, aggregations |
| Authentication | **jsonwebtoken (`^9.0.2`)** | Access & refresh JWT signing and verification |
| Password Hashing | **bcryptjs (`^2.4.3`)** | Salted password hashing before persistence |
| Security & Logging | **helmet, cors, morgan, dotenv** | HTTP security headers, CORS, request logging, env config |
| Testing | **node:test, supertest, mongodb-memory-server** | End-to-end integration tests against an in-memory MongoDB instance |

---

## C. How to Run the Application

### 1. Prerequisites & Software Requirements
- **Node.js** `>= 18.0.0` (verified with `v24.14.1`)
- **npm** `>= 9.0.0`
- **MongoDB** (local MongoDB Community Server `>= 6.0` or a MongoDB Atlas connection URI) — *Note: automated tests use `mongodb-memory-server` and require no external MongoDB process.*
- **Git** & **Postman** (optional, for manual API testing)

### 2. Clone the Repository
```bash
git clone <your-repository-url>
cd clinic-queue-api
```

### 3. Install Dependencies
```bash
npm install
```

### 4. Configure Environment Variables
Example `.env`:
```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb://127.0.0.1:27017/clinic_queue_db
JWT_ACCESS_SECRET=replace_with_strong_access_secret_min_32_chars
JWT_REFRESH_SECRET=replace_with_strong_refresh_secret_min_32_chars
//add staff code for doctor and receptionists (for authentication and authorisation purposes)
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d
CORS_ORIGIN=*
DOCTOR_REG_CODE=replace_with_doctor_registration_code
RECEPTIONIST_REG_CODE=replace_with_receptionist_registration_code
ADMIN_REG_CODE=replace_with_admin_registration_code
```

Patient registration is public. Doctor, receptionist, and admin registration requires the corresponding code above in the `staffCode` field; keep these codes private.

### 5. Database Setup & Connection
- **Local MongoDB:** Ensure `mongod` is running on `127.0.0.1:27017`. Mongoose automatically creates collections and indexes on startup.
- **MongoDB Atlas:** Replace `MONGO_URI` in `.env` with your Atlas SRV connection string.

### 6. Run the Application
- **Development mode (with auto-reload via nodemon):**
  ```bash
  npm run dev
  ```
- **Production mode:**
  ```bash
  npm run build
  npm start
  ```
- **Run automated integration tests:**
  ```bash
  npm test
  ```

### 7. Application Access URLs
- **Base API URL:** `http://localhost:5000`
- **Health Check:** `GET http://localhost:5000/api/health`

---

## D. Actors / User Roles

| Actor | Role Key | Responsibilities & Permissions |
|---|---|---|
| **Patient** | `patient` | Register/login, manage own profile, browse active clinics, book a queue token for themselves, check live queue position & wait time, cancel own waiting/called token, view own prescription history. |
| **Doctor** | `doctor` | View queue and call next patient **only for clinics assigned to them**, transition token statuses (`in-consultation`, `completed`, `no-show`), issue prescriptions for their own active/completed tokens, view patient prescription history and own clinic summary analytics. |
| **Receptionist** | `receptionist` | Book tokens on behalf of walk-in patients (`patientId`), view clinic queues, call next waiting patient, update token statuses (`called`, `no-show`, `cancelled`). Cannot issue prescriptions or access admin analytics. |
| **Admin** | `admin` | Full system management: list users by role, create/update/deactivate clinics and assign doctors, book/manage tokens across clinics, view any prescription, and access system-wide aggregation analytics (clinic summaries, daily trends, doctor workload). |

---

## E. Actor-Wise API Documentation

> **Authentication Header:** All protected endpoints require `Authorization: Bearer <accessToken>`.

---

### 1. Public / Shared Auth & Clinic Discovery

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `GET` | `/api/health` | Health check | Public |
| `POST` | `/api/auth/register` | Register a new user (`patient`, `doctor`, `receptionist`, `admin`) | Public |
| `POST` | `/api/auth/login` | Login and receive access + refresh tokens | Public |
| `POST` | `/api/auth/refresh` | Rotate refresh token for new token pair | Public |
| `POST` | `/api/auth/logout` | Invalidate stored refresh token | Authenticated |
| `GET` | `/api/auth/profile` | View own profile | Authenticated |
| `PUT` | `/api/auth/profile` | Update own `name`, `phone`, or `specialization` | Authenticated |
| `GET` | `/api/clinics` | Browse active clinics (optional `?department=`) | Public |
| `GET` | `/api/clinics/:id` | Get single clinic details | Public |

#### Example: Register (`POST /api/auth/register`)
```json
{
  "name": "Patient Rahul",
  "email": "rahul@clinic.test",
  "password": "Password123",
  "role": "patient",
  "phone": "9876543210"
}
```
**Response (`201 Created`):**
```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "user": {
      "id": "674f1a2b3c4d5e6f7a8b9c01",
      "name": "Patient Rahul",
      "email": "rahul@clinic.test",
      "role": "patient",
      "phone": "9876543210",
      "isActive": true
    },
    "accessToken": "eyJhbGciOiJIUzI1NiIs...",
    "refreshToken": "eyJhbGciOiJIUzI1NiIs..."
  }
}
```

---

### 2. Actor: Patient (`role: "patient"`)

| Method | Endpoint | Description | Auth & Ownership |
|---|---|---|---|
| `POST` | `/api/tokens` | Book a queue token for a clinic | `patient` (own) |
| `GET` | `/api/tokens/my` | View personal token history | `patient` (own) |
| `GET` | `/api/tokens/:id/position` | Check live queue position & estimated wait time | `patient` (must own token) |
| `PATCH` | `/api/tokens/:id/cancel` | Cancel a `waiting` or `called` token | `patient` (must own token) |
| `GET` | `/api/prescriptions/my` | View personal prescriptions | `patient` (own) |
| `GET` | `/api/prescriptions/:id` | View a specific prescription | `patient` (must own prescription) |

#### Example: Book Token (`POST /api/tokens`)
```json
{
  "clinicId": "674f1a2b3c4d5e6f7a8b9c10",
  "priority": "normal",
  "reason": "Routine blood pressure checkup"
}
```
**Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Token booked successfully",
  "data": {
    "_id": "674f1b003c4d5e6f7a8b9c22",
    "tokenNumber": 1,
    "dateKey": "2026-12-04",
    "status": "waiting",
    "priority": "normal",
    "reason": "Routine blood pressure checkup"
  }
}
```

#### Example: Check Queue Position (`GET /api/tokens/:id/position`)
**Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "tokenId": "674f1b003c4d5e6f7a8b9c22",
    "tokenNumber": 1,
    "status": "waiting",
    "priority": "normal",
    "dateKey": "2026-12-04",
    "patientsAhead": 1,
    "positionInQueue": 2,
    "estimatedWaitMinutes": 15
  }
}
```

---

### 3. Actor: Receptionist (`role: "receptionist"`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `POST` | `/api/tokens` | Book a walk-in token for a patient (pass `patientId`) | `receptionist` |
| `GET` | `/api/tokens/clinic/:clinicId/queue` | View active queue for a clinic | `receptionist` |
| `POST` | `/api/tokens/clinic/:clinicId/call-next` | Call the next waiting token (priority-sorted) | `receptionist` |
| `PATCH` | `/api/tokens/:id/status` | Transition token status (`called`, `in-consultation`, `no-show`, `cancelled`) | `receptionist` |
| `PATCH` | `/api/tokens/:id/cancel` | Cancel a waiting/called token | `receptionist` |

#### Example: Call Next Token (`POST /api/tokens/clinic/:clinicId/call-next`)
**Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Called token #2",
  "data": {
    "_id": "674f1b103c4d5e6f7a8b9c33",
    "tokenNumber": 2,
    "priority": "urgent",
    "status": "called",
    "calledAt": "2026-12-04T06:00:00.000Z"
  }
}
```

---

### 4. Actor: Doctor (`role: "doctor"`)

| Method | Endpoint | Description | Auth & Ownership |
|---|---|---|---|
| `GET` | `/api/tokens/clinic/:clinicId/queue` | View active queue for assigned clinic | `doctor` (assigned clinic only) |
| `POST` | `/api/tokens/clinic/:clinicId/call-next` | Call next waiting patient | `doctor` (assigned clinic only) |
| `PATCH` | `/api/tokens/:id/status` | Transition token (`in-consultation`, `completed`, `no-show`) | `doctor` (own token only) |
| `POST` | `/api/prescriptions` | Issue digital prescription for an active/completed token | `doctor` (assigned doctor only) |
| `GET` | `/api/prescriptions/doctor` | View all prescriptions issued by self | `doctor` |
| `GET` | `/api/prescriptions/patient/:patientId` | View a patient's prescription history | `doctor` |
| `GET` | `/api/prescriptions/:id` | View a specific prescription | `doctor` (must be issuing doctor) |
| `GET` | `/api/analytics/clinic/:clinicId/summary` | View aggregated clinic queue & wait-time summary | `doctor` (assigned clinic only) |

#### Example: Create Prescription (`POST /api/prescriptions`)
```json
{
  "tokenId": "674f1b003c4d5e6f7a8b9c22",
  "diagnosis": "Mild Hypertension",
  "symptoms": ["Headache", "Dizziness"],
  "medicines": [
    {
      "name": "Amlodipine",
      "dosage": "5mg",
      "frequency": "Once daily",
      "durationDays": 30,
      "instructions": "After breakfast"
    }
  ],
  "notes": "Reduce salt intake and monitor BP weekly"
}
```
**Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Prescription created successfully",
  "data": {
    "_id": "674f1c003c4d5e6f7a8b9c44",
    "diagnosis": "Mild Hypertension",
    "medicines": [
      {
        "name": "Amlodipine",
        "dosage": "5mg",
        "frequency": "Once daily",
        "durationDays": 30,
        "instructions": "After breakfast"
      }
    ]
  }
}
```

---

### 5. Actor: Admin (`role: "admin"`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `GET` | `/api/auth/users` | List all users (optional `?role=doctor`) | `admin` |
| `POST` | `/api/clinics` | Create a new clinic and assign a doctor | `admin` |
| `PUT` | `/api/clinics/:id` | Update clinic configuration | `admin` |
| `DELETE` | `/api/clinics/:id` | Soft-deactivate a clinic | `admin` |
| `GET` | `/api/analytics/clinic/:clinicId/summary` | Aggregated clinic stats & average wait/consult times | `admin` |
| `GET` | `/api/analytics/daily-trends` | Last 30 days token volume & status breakdown | `admin` |
| `GET` | `/api/analytics/doctor-workload` | Per-doctor token & completion metrics | `admin` |

#### Example: Create Clinic (`POST /api/clinics`)
```json
{
  "name": "Heart Care Clinic",
  "code": "CARD-01",
  "department": "Cardiology",
  "address": "Block A, Floor 2",
  "doctorId": "674f1a2b3c4d5e6f7a8b9c02",
  "maxDailyTokens": 50,
  "avgConsultationMinutes": 15
}
```
**Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Clinic created successfully",
  "data": {
    "_id": "674f1a2b3c4d5e6f7a8b9c10",
    "name": "Heart Care Clinic",
    "code": "CARD-01",
    "department": "Cardiology",
    "maxDailyTokens": 50,
    "avgConsultationMinutes": 15,
    "isActive": true
  }
}
```

#### Example: Clinic Analytics Summary (`GET /api/analytics/clinic/:clinicId/summary`)
**Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "clinic": {
      "id": "674f1a2b3c4d5e6f7a8b9c10",
      "name": "Heart Care Clinic",
      "code": "CARD-01"
    },
    "totalTokens": 2,
    "avgWaitMinutes": 0.01,
    "avgConsultationMinutes": 0.02,
    "byStatus": {
      "completed": 1,
      "called": 1
    }
  }
}
```
