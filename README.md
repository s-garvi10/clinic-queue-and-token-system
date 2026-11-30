# Clinic Queue API

A backend for small clinics to handle patient tokens, the waiting queue and prescriptions.

Where things stand: project setup, config, middleware and the error handler are done and working. Models, controllers and the feature routes are next, so right now only `GET /api/health` responds. The endpoints in section E are the planned API. Delete this paragraph once everything is built.

---

## A. Problem Statement

Most neighbourhood clinics still run on paper slips. A patient walks in, gets a number scribbled on a chit, and then sits in the waiting room with no idea whether they are third in line or thirtieth. Receptionists keep the order in a notebook, doctors write prescriptions by hand that are hard to read and easy to lose, and nobody keeps a proper record of past visits.

The people affected are patients (a lot of them elderly, or parents with sick kids who can't wait for hours), the receptionist who has to answer "how long will it take?" all day, the doctors, and the clinic owner who has no numbers on how busy the clinic actually is.

This app replaces the paper chit and handwritten slip. A patient can book a token, see how many people are ahead of them, and later find their prescriptions in one place. The clinic gets an ordered queue and some basic numbers about waiting times and busy hours.

## B. Solution and Technology Stack

### What it does

- Token booking per doctor per day. Numbers start from 1 each day for every doctor.
- A patient can hold only one active token per day.
- Booking is only allowed during clinic hours.
- Patients can check their position in the queue and an estimated wait (people ahead x average consult time).
- Receptionists can book walk-ins and cancel or skip tokens.
- Doctors call the next patient, complete or skip tokens, and write prescriptions against the token.
- Patients can see their own prescription history.
- Admin creates doctor and receptionist accounts and sets clinic details.
- Analytics for average wait time, peak hours and most common diagnoses.
- Login with JWT access and refresh tokens, and role based access on every route.

### Stack

| Tool | Used for |
|---|---|
| Node.js | Runtime |
| Express 4 | Routing and middleware |
| MongoDB | Database |
| Mongoose | Schemas, validation and queries |
| jsonwebtoken | Access and refresh tokens |
| bcrypt | Password hashing |
| dotenv | Reading config from `.env` |
| nodemon | Auto restart during development |
| Postman | Testing the API |

### How these are used

Express is split into routes, controllers and middleware. Every protected request goes through `authenticate` (checks the JWT), `authorize` (checks the role) and `validate` (checks the body) before it reaches a controller. Errors from anywhere end up in one error handler that turns Mongoose, JWT and duplicate key errors into proper status codes.

The daily token number comes from a small `counters` collection. Each booking does an atomic `$inc` on a key like `<doctorId>_<date>`, so two people booking at the same moment can never get the same number, and a new date starts from 1 on its own. A partial unique index on `patient + date` (only for `waiting` and `in_consultation` tokens) stops double booking at the database level. Token status changes are checked against a fixed list of allowed moves. The analytics endpoints use MongoDB aggregation pipelines. Passwords are hashed with bcrypt, and refresh tokens are stored hashed and rotated on every refresh.

## C. How to Run the Application

### Prerequisites

- Node.js 18 or newer
- npm
- MongoDB, either installed locally (Community Server) or a free cluster on MongoDB Atlas
- Git
- Postman or any similar API client

### Clone and install

```bash
git clone https://github.com/<your-username>/clinic-queue-api.git
cd clinic-queue-api
npm install
```

### Environment variables

Copy the example file and edit it.

```bash
cp .env.example .env
```

| Variable | Meaning | Example |
|---|---|---|
| PORT | Port the server listens on | 5000 |
| NODE_ENV | `development` or `production` | development |
| MONGO_URI | MongoDB connection string | mongodb://127.0.0.1:27017/clinic_queue |
| JWT_ACCESS_SECRET | Secret for access tokens | any long random string |
| JWT_REFRESH_SECRET | Secret for refresh tokens, keep it different | another long random string |
| JWT_ACCESS_EXPIRES | Access token lifetime | 15m |
| JWT_REFRESH_EXPIRES | Refresh token lifetime | 7d |

The server will not start if `MONGO_URI` or the two JWT secrets are missing.

### Database setup

Nothing has to be created by hand. Collections and indexes are created by Mongoose the first time the app runs.

Local MongoDB: make sure `mongod` is running and keep the default `MONGO_URI` from the example file.

MongoDB Atlas:

1. Create a free cluster and a database user.
2. Under Network Access, add your IP address.
3. Click Connect, choose Drivers, copy the connection string and put it in `MONGO_URI`, adding the database name, for example `mongodb+srv://<user>:<password>@cluster0.xxxxx.mongodb.net/clinic_queue`.

The first admin account has to be created directly in the database through a seed script. That script comes with the models and is not written yet.

### Run

```bash
npm run dev     # with nodemon, restarts on changes
npm start       # plain node
```

There is no frontend at the moment. The backend is the whole project and is used through Postman.

### Access

- API base URL: `http://localhost:5000/api`
- Health check: `http://localhost:5000/api/health`

A working setup prints `MongoDB connected` and `Server running on http://localhost:5000` in the terminal.

### Project layout

```
config/        env.js, db.js
controllers/   request handling and business logic
middleware/    authenticate, authorize, validate, requestLogger, errorHandler
models/        Mongoose schemas
routes/        one router per feature
utils/         AppError, catchAsync, token helpers, status transitions
validators/    validation rules for request bodies
app.js         express app
server.js      entry point
```

## D. Actors / User Roles

| Actor | What they do | Not allowed |
|---|---|---|
| Patient | Registers, logs in, books a token for themselves, checks queue position, cancels their own token, views their own prescriptions | Seeing other patients' tokens or prescriptions, touching the queue |
| Receptionist | Searches patients by phone, books tokens on behalf of walk-in patients, views the live queue, cancels or skips tokens | Calling patients in, writing prescriptions, creating staff |
| Doctor | Views their own queue, calls the next patient, completes or skips tokens, writes and edits prescriptions for their own patients, views history of patients they have treated | Touching another doctor's queue or prescriptions |
| Admin | Creates and lists doctor and receptionist accounts, updates clinic settings (hours, average consult time), views analytics | Writing prescriptions |

An unregistered visitor can only register and log in.

## E. Actor-Wise API Documentation

Base URL: `http://localhost:5000/api`

Protected routes need this header:

```
Authorization: Bearer <accessToken>
```

Every response has the same shape.

```json
{ "success": true, "message": "...", "data": { } }
```

Errors look like this (`errors` is only present for validation problems):

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": ["email is not valid", "phone must be 10 digits"]
}
```

Status codes used: 200, 201, 400 (bad input or invalid status change), 401 (not logged in or token expired), 403 (wrong role or not your record), 404, 409 (duplicate).

### Public and all logged in users

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| POST | /api/auth/register | Register as a patient | None |
| POST | /api/auth/login | Log in, returns access and refresh token | None |
| POST | /api/auth/refresh | Get a new token pair using the refresh token | None (refresh token in body) |
| POST | /api/auth/logout | Invalidate the stored refresh token | Any role |
| GET | /api/clinic | Clinic name, hours and average consult time | Any role |
| GET | /api/doctors | List doctors with specialization | Any role |

`POST /api/auth/register`

```json
{
  "name": "Rohit Sharma",
  "email": "rohit@example.com",
  "phone": "9876543210",
  "password": "rohit@1234"
}
```

Response, 201:

```json
{
  "success": true,
  "message": "Registered successfully",
  "data": {
    "user": { "id": "674b2c9e8f1a4d0012a3b4c5", "name": "Rohit Sharma", "role": "patient" }
  }
}
```

`POST /api/auth/login`

```json
{ "email": "rohit@example.com", "password": "rohit@1234" }
```

Response, 200:

```json
{
  "success": true,
  "message": "Logged in",
  "data": {
    "accessToken": "eyJhbGciOi...",
    "refreshToken": "eyJhbGciOi...",
    "user": { "id": "674b2c9e8f1a4d0012a3b4c5", "name": "Rohit Sharma", "role": "patient" }
  }
}
```

`POST /api/auth/refresh`

```json
{ "refreshToken": "eyJhbGciOi..." }
```

Response, 200: a new `accessToken` and `refreshToken` in `data`. The old refresh token stops working.

### Actor: Patient

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| POST | /api/tokens | Book a token for yourself | patient |
| GET | /api/tokens/my | List your tokens | patient |
| GET | /api/tokens/:id/position | People ahead of you and estimated wait | patient (own token) |
| PATCH | /api/tokens/:id/cancel | Cancel your waiting token | patient (own token) |
| GET | /api/prescriptions/my | Your prescription history | patient |
| GET | /api/prescriptions/:id | One of your prescriptions | patient (own) |

`POST /api/tokens`

| Field | Type | Required | Notes |
|---|---|---|---|
| doctorId | string | yes | |
| reason | string | no | Short note for the doctor |
| date | string | no | `YYYY-MM-DD`, defaults to today |

```json
{
  "doctorId": "674a1f3b8f1a4d0012a3b111",
  "reason": "Fever since two days"
}
```

Response, 201:

```json
{
  "success": true,
  "message": "Token booked",
  "data": {
    "token": {
      "id": "674c0d1e8f1a4d0012a3b900",
      "number": 7,
      "doctor": "674a1f3b8f1a4d0012a3b111",
      "date": "2026-11-30",
      "status": "waiting"
    }
  }
}
```

Booking a second active token the same day gives a 409 with "You already have an active token for this day".

`GET /api/tokens/674c0d1e8f1a4d0012a3b900/position`

```json
{
  "success": true,
  "message": "Queue position fetched",
  "data": {
    "tokenNumber": 7,
    "status": "waiting",
    "patientsAhead": 3,
    "estimatedWaitMinutes": 45
  }
}
```

`GET /api/prescriptions/my` returns a list.

```json
{
  "success": true,
  "message": "Prescriptions fetched",
  "data": {
    "prescriptions": [
      {
        "id": "674c1a208f1a4d0012a3ba10",
        "doctor": "Dr. Meera Kapoor",
        "diagnosis": "Viral fever",
        "medicines": [
          {
            "name": "Paracetamol",
            "dosage": "500mg",
            "frequency": "Three times a day",
            "durationDays": 3,
            "instructions": "After food"
          }
        ],
        "followUpDate": "2026-12-04",
        "createdAt": "2026-11-30T05:42:11.000Z"
      }
    ]
  }
}
```

### Actor: Receptionist

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| GET | /api/patients?phone= | Find a registered patient by phone | receptionist |
| POST | /api/tokens | Book a token for a walk-in patient (pass `patientId`) | receptionist |
| GET | /api/tokens/queue?doctor=&date= | Live queue for a doctor | receptionist, doctor |
| PATCH | /api/tokens/:id/cancel | Cancel any waiting token | receptionist |
| PATCH | /api/tokens/:id/skip | Skip a waiting token | receptionist, doctor |

A walk-in who has no account is registered through `POST /api/auth/register` first and then booked with their new id.

`POST /api/tokens`

```json
{
  "doctorId": "674a1f3b8f1a4d0012a3b111",
  "patientId": "674b2c9e8f1a4d0012a3b4c5",
  "reason": "Knee pain"
}
```

Response, 201: same shape as the patient booking above, with `bookedBy` set to the receptionist.

`GET /api/tokens/queue?doctor=674a1f3b8f1a4d0012a3b111&date=2026-11-30`

```json
{
  "success": true,
  "message": "Queue fetched",
  "data": {
    "queue": [
      { "id": "674c0d1e8f1a4d0012a3b8f1", "number": 5, "patient": "Anita Verma", "status": "in_consultation" },
      { "id": "674c0d1e8f1a4d0012a3b8f2", "number": 6, "patient": "Sanjay Rao", "status": "waiting" },
      { "id": "674c0d1e8f1a4d0012a3b900", "number": 7, "patient": "Rohit Sharma", "status": "waiting" }
    ]
  }
}
```

### Actor: Doctor

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| GET | /api/tokens/queue | Own queue for today (doctor is taken from the login) | doctor |
| PATCH | /api/tokens/call-next | Call the next waiting patient | doctor |
| PATCH | /api/tokens/:id/complete | Mark the current consultation as done | doctor (own token) |
| PATCH | /api/tokens/:id/skip | Skip a waiting token | doctor (own token) |
| POST | /api/prescriptions | Write a prescription for a token | doctor (own token) |
| PUT | /api/prescriptions/:id | Edit a prescription, same day only | doctor (author) |
| GET | /api/prescriptions/:id | View a prescription | doctor (author) |
| GET | /api/patients/:id/prescriptions | History of a patient this doctor has treated | doctor |

`PATCH /api/tokens/call-next` has no body. It picks the lowest numbered waiting token for the doctor and moves it to `in_consultation`. It fails with 400 if the doctor already has someone inside.

```json
{
  "success": true,
  "message": "Next patient called",
  "data": {
    "token": {
      "id": "674c0d1e8f1a4d0012a3b8f2",
      "number": 6,
      "patient": "Sanjay Rao",
      "status": "in_consultation"
    }
  }
}
```

`POST /api/prescriptions`

| Field | Type | Required | Notes |
|---|---|---|---|
| tokenId | string | yes | Must be this doctor's token, in consultation or completed |
| diagnosis | string | yes | |
| medicines | array | yes | At least one. Each needs name, dosage, frequency, durationDays (> 0). `instructions` is optional |
| notes | string | no | |
| followUpDate | string | no | `YYYY-MM-DD` |

```json
{
  "tokenId": "674c0d1e8f1a4d0012a3b8f2",
  "diagnosis": "Viral fever",
  "medicines": [
    {
      "name": "Paracetamol",
      "dosage": "500mg",
      "frequency": "Three times a day",
      "durationDays": 3,
      "instructions": "After food"
    }
  ],
  "notes": "Rest and plenty of fluids",
  "followUpDate": "2026-12-04"
}
```

Response, 201:

```json
{
  "success": true,
  "message": "Prescription saved",
  "data": {
    "prescription": {
      "id": "674c1a208f1a4d0012a3ba10",
      "token": "674c0d1e8f1a4d0012a3b8f2",
      "diagnosis": "Viral fever",
      "medicines": [
        { "name": "Paracetamol", "dosage": "500mg", "frequency": "Three times a day", "durationDays": 3, "instructions": "After food" }
      ],
      "followUpDate": "2026-12-04"
    }
  }
}
```

A second prescription for the same token gives 409. Another doctor's token gives 403.

### Actor: Admin

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| POST | /api/admin/staff | Create a doctor or receptionist | admin |
| GET | /api/admin/staff | List staff accounts | admin |
| PUT | /api/admin/clinic | Update clinic name, hours, average consult time | admin |
| GET | /api/analytics/wait-times | Average wait per doctor | admin |
| GET | /api/analytics/peak-hours | Bookings grouped by hour of day | admin |
| GET | /api/analytics/common-diagnoses | Most frequent diagnoses | admin |

`POST /api/admin/staff`

```json
{
  "name": "Dr. Meera Kapoor",
  "email": "meera@clinic.com",
  "phone": "9811122233",
  "password": "meera@1234",
  "role": "doctor",
  "specialization": "General Physician"
}
```

Response, 201:

```json
{
  "success": true,
  "message": "Staff account created",
  "data": {
    "user": { "id": "674a1f3b8f1a4d0012a3b111", "name": "Dr. Meera Kapoor", "role": "doctor" }
  }
}
```

`GET /api/analytics/wait-times`

```json
{
  "success": true,
  "message": "Wait times fetched",
  "data": {
    "waitTimes": [
      { "doctor": "Dr. Meera Kapoor", "avgWaitMinutes": 38, "tokensServed": 112 }
    ]
  }
}
```
