const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_key_for_ci_12345';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_key_for_ci_12345';
process.env.ADMIN_REG_CODE = 'test_admin_code';
process.env.DOCTOR_REG_CODE = 'test_doctor_code';
process.env.RECEPTIONIST_REG_CODE = 'test_receptionist_code';

const app = require('../src/app');
const { connectDB } = require('../src/config/db');

let mongod;

// Auth tokens & entity IDs shared across sequential integration tests
let adminToken;
let doctorToken;
let otherDoctorToken;
let receptionistToken;
let patient1Token;
let patient2Token;

let doctorId;
let patient1Id;
let clinicId;
let token1Id;
let token2Id;
let prescriptionId;

describe('Clinic Queue & Prescription API Integration Tests', () => {
  before(async () => {
    mongod = await MongoMemoryServer.create();
    await connectDB(mongod.getUri());
  });

  after(async () => {
    await mongoose.disconnect();
    if (mongod) {
      await mongod.stop();
    }
  });

  it('GET /api/health returns 200 OK', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
  });

  it('Registers Admin, Doctors, Receptionist, and Patients with bcrypt + JWT', async () => {
    const unprivilegedAdmin = await request(app).post('/api/auth/register').send({
      name: 'Unprivileged Admin',
      email: 'unprivileged-admin@clinic.test',
      password: 'Password123',
      role: 'admin',
    });
    assert.equal(unprivilegedAdmin.status, 403);

    const adminRes = await request(app).post('/api/auth/register').send({
      name: 'Admin User',
      email: 'admin@clinic.test',
      password: 'Password123',
      role: 'admin',
      staffCode: process.env.ADMIN_REG_CODE,
    });
    assert.equal(adminRes.status, 201);
    adminToken = adminRes.body.data.accessToken;

    const docRes = await request(app).post('/api/auth/register').send({
      name: 'Dr. Sharma',
      email: 'sharma@clinic.test',
      password: 'Password123',
      role: 'doctor',
      specialization: 'Cardiology',
      staffCode: process.env.DOCTOR_REG_CODE,
    });
    assert.equal(docRes.status, 201);
    doctorToken = docRes.body.data.accessToken;
    doctorId = docRes.body.data.user.id;

    const otherDocRes = await request(app).post('/api/auth/register').send({
      name: 'Dr. Verma',
      email: 'verma@clinic.test',
      password: 'Password123',
      role: 'doctor',
      specialization: 'Dermatology',
      staffCode: process.env.DOCTOR_REG_CODE,
    });
    assert.equal(otherDocRes.status, 201);
    otherDoctorToken = otherDocRes.body.data.accessToken;

    const recepRes = await request(app).post('/api/auth/register').send({
      name: 'Receptionist Priya',
      email: 'priya@clinic.test',
      password: 'Password123',
      role: 'receptionist',
      staffCode: process.env.RECEPTIONIST_REG_CODE,
    });
    assert.equal(recepRes.status, 201);
    receptionistToken = recepRes.body.data.accessToken;

    const p1Res = await request(app).post('/api/auth/register').send({
      name: 'Patient Rahul',
      email: 'rahul@clinic.test',
      password: 'Password123',
      role: 'patient',
      phone: '9876543210',
    });
    assert.equal(p1Res.status, 201);
    patient1Token = p1Res.body.data.accessToken;
    patient1Id = p1Res.body.data.user.id;

    const p2Res = await request(app).post('/api/auth/register').send({
      name: 'Patient Anita',
      email: 'anita@clinic.test',
      password: 'Password123',
      role: 'patient',
    });
    assert.equal(p2Res.status, 201);
    patient2Token = p2Res.body.data.accessToken;
  });

  it('Logs in, refreshes token, and updates profile', async () => {
    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'rahul@clinic.test',
      password: 'Password123',
    });
    assert.equal(loginRes.status, 200);
    const { refreshToken } = loginRes.body.data;
    assert.ok(refreshToken);

    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken });
    assert.equal(refreshRes.status, 200);
    patient1Token = refreshRes.body.data.accessToken;

    const profileRes = await request(app)
      .put('/api/auth/profile')
      .set('Authorization', `Bearer ${patient1Token}`)
      .send({ phone: '9999988888' });
    assert.equal(profileRes.status, 200);
    assert.equal(profileRes.body.data.phone, '9999988888');
  });

  it('Enforces RBAC on clinic creation (Patient forbidden, Admin allowed)', async () => {
    const forbidden = await request(app)
      .post('/api/clinics')
      .set('Authorization', `Bearer ${patient1Token}`)
      .send({
        name: 'Heart Care Clinic',
        code: 'CARD-01',
        department: 'Cardiology',
        doctorId,
      });
    assert.equal(forbidden.status, 403);

    const created = await request(app)
      .post('/api/clinics')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Heart Care Clinic',
        code: 'CARD-01',
        department: 'Cardiology',
        address: 'Block A, Floor 2',
        doctorId,
        maxDailyTokens: 50,
        avgConsultationMinutes: 15,
      });
    assert.equal(created.status, 201);
    clinicId = created.body.data._id;

    const listRes = await request(app).get('/api/clinics');
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.count, 1);
  });

  it('Books tokens atomically, checks queue position, and prevents duplicate active booking', async () => {
    const t1 = await request(app)
      .post('/api/tokens')
      .set('Authorization', `Bearer ${patient1Token}`)
      .send({ clinicId, reason: 'Chest checkup', priority: 'normal' });
    assert.equal(t1.status, 201);
    assert.equal(t1.body.data.tokenNumber, 1);
    token1Id = t1.body.data._id;

    // Duplicate active booking for same patient + clinic + day -> 409
    const dup = await request(app)
      .post('/api/tokens')
      .set('Authorization', `Bearer ${patient1Token}`)
      .send({ clinicId, reason: 'Duplicate' });
    assert.equal(dup.status, 409);

    // Patient 2 books urgent token -> gets tokenNumber 2, but priority puts them ahead
    const t2 = await request(app)
      .post('/api/tokens')
      .set('Authorization', `Bearer ${patient2Token}`)
      .send({ clinicId, reason: 'Severe pain', priority: 'urgent' });
    assert.equal(t2.status, 201);
    assert.equal(t2.body.data.tokenNumber, 2);
    token2Id = t2.body.data._id;

    // Check Patient 1 position (Patient 2 urgent is ahead -> 1 patient ahead, position 2)
    const pos1 = await request(app)
      .get(`/api/tokens/${token1Id}/position`)
      .set('Authorization', `Bearer ${patient1Token}`);
    assert.equal(pos1.status, 200);
    assert.equal(pos1.body.data.patientsAhead, 1);
    assert.equal(pos1.body.data.positionInQueue, 2);
    assert.equal(pos1.body.data.estimatedWaitMinutes, 10);

    // Patient 2 cannot inspect Patient 1's token position -> 403
    const posForbidden = await request(app)
      .get(`/api/tokens/${token1Id}/position`)
      .set('Authorization', `Bearer ${patient2Token}`);
    assert.equal(posForbidden.status, 403);
  });

  it('Calls next token by priority and transitions token status', async () => {
    // The current queue is clinic-wide, so any authenticated doctor can view it.
    const otherDocQueue = await request(app)
      .get('/api/tokens/queue')
      .set('Authorization', `Bearer ${otherDoctorToken}`);
    assert.equal(otherDocQueue.status, 200);

    // Assigned doctor calls next -> should call urgent token #2 first
    const call1 = await request(app)
      .post('/api/tokens/call-next')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({});
    assert.equal(call1.status, 200);
    assert.equal(call1.body.data.tokenNumber, 2);
    assert.equal(call1.body.data.status, 'called');

    // Call next again -> calls normal token #1
    const call2 = await request(app)
      .post('/api/tokens/call-next')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({});
    assert.equal(call2.status, 200);
    assert.equal(call2.body.data.tokenNumber, 1);

    // Transition token #1 to in-consultation
    const startRes = await request(app)
      .patch(`/api/tokens/${token1Id}/status`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ status: 'in-consultation' });
    assert.equal(startRes.status, 200);
    assert.equal(startRes.body.data.status, 'in-consultation');

    // Invalid transition (in-consultation -> waiting) -> 400
    const badTrans = await request(app)
      .patch(`/api/tokens/${token1Id}/status`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ status: 'waiting' });
    assert.equal(badTrans.status, 400);
  });

  it('Creates prescription with ownership & state validation and checks history endpoints', async () => {
    // Non-doctor cannot create prescription -> 403
    const recepPrescribe = await request(app)
      .post('/api/prescriptions')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({
        tokenId: token1Id,
        diagnosis: 'Test',
        medicines: [{ name: 'Med', dosage: '5mg', frequency: 'OD', durationDays: 5 }],
      });
    assert.equal(recepPrescribe.status, 403);

    // Unassigned doctor cannot prescribe for this token -> 403
    const otherDocPrescribe = await request(app)
      .post('/api/prescriptions')
      .set('Authorization', `Bearer ${otherDoctorToken}`)
      .send({
        tokenId: token1Id,
        diagnosis: 'Test',
        medicines: [{ name: 'Med', dosage: '5mg', frequency: 'OD', durationDays: 5 }],
      });
    assert.equal(otherDocPrescribe.status, 403);

    // Assigned doctor creates prescription -> auto-completes in-consultation token
    const presRes = await request(app)
      .post('/api/prescriptions')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        tokenId: token1Id,
        diagnosis: 'Mild Hypertension',
        symptoms: ['Headache', 'Dizziness'],
        medicines: [
          {
            name: 'Amlodipine',
            dosage: '5mg',
            frequency: 'Once daily',
            durationDays: 30,
            instructions: 'After breakfast',
          },
        ],
        notes: 'Reduce salt intake',
      });
    assert.equal(presRes.status, 201);
    prescriptionId = presRes.body.data._id;

    // Patient 1 views own prescriptions
    const myPres = await request(app)
      .get('/api/prescriptions/my')
      .set('Authorization', `Bearer ${patient1Token}`);
    assert.equal(myPres.status, 200);
    assert.equal(myPres.body.count, 1);

    // Patient 2 cannot view Patient 1's prescription by ID -> 403
    const forbiddenPres = await request(app)
      .get(`/api/prescriptions/${prescriptionId}`)
      .set('Authorization', `Bearer ${patient2Token}`);
    assert.equal(forbiddenPres.status, 403);

    // Patient 2 cannot view Patient 1's history -> 403
    const forbiddenHist = await request(app)
      .get(`/api/prescriptions/patient/${patient1Id}`)
      .set('Authorization', `Bearer ${patient2Token}`);
    assert.equal(forbiddenHist.status, 403);
  });

  it('Returns aggregated analytics for Admin and assigned Doctor', async () => {
    const summaryRes = await request(app)
      .get('/api/analytics/summary')
      .set('Authorization', `Bearer ${doctorToken}`);
    assert.equal(summaryRes.status, 200);
    assert.equal(summaryRes.body.data.totalTokens, 2);
    assert.equal(summaryRes.body.data.byStatus.completed, 1);

    const trendsRes = await request(app)
      .get('/api/analytics/daily-trends')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(trendsRes.status, 200);
    assert.equal(trendsRes.body.count, 1);

    const workloadRes = await request(app)
      .get('/api/analytics/doctor-workload')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(workloadRes.status, 200);
    assert.equal(workloadRes.body.data[0].totalTokens, 2);
    assert.equal(workloadRes.body.data[0].completedTokens, 1);
  });
});
