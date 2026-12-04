/**
 * Single-clinic configuration loaded from environment variables with sensible defaults.
 */
const clinicConfig = {
  name: process.env.CLINIC_NAME || 'City Care Clinic',
  code: process.env.CLINIC_CODE || 'CLINIC-01',
  department: process.env.CLINIC_DEPARTMENT || 'General Medicine',
  address: process.env.CLINIC_ADDRESS || 'Main Street, Block A',
  maxDailyTokens: Number(process.env.MAX_DAILY_TOKENS) || 100,
  avgConsultationMinutes: Number(process.env.AVG_CONSULTATION_MINUTES) || 10,
};

module.exports = clinicConfig;
