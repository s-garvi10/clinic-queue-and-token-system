const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^[0-9]{10}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const email = { required: true, type: 'string', pattern: EMAIL, message: 'email is not valid' };
const phone = { required: true, type: 'string', pattern: PHONE, message: 'phone must be 10 digits' };
const password = { required: true, type: 'string', minLength: 8 };
const optionalDate = { type: 'string', pattern: DATE, message: 'date must be YYYY-MM-DD' };

const checkMedicines = (list) => {
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    const n = i + 1;
    if (!m || typeof m !== 'object') return `medicine ${n} is not valid`;
    if (!m.name || !m.dosage || !m.frequency) {
      return `medicine ${n} needs name, dosage and frequency`;
    }
    if (typeof m.durationDays !== 'number' || m.durationDays <= 0) {
      return `medicine ${n} needs durationDays greater than 0`;
    }
  }
  return null;
};

module.exports = {
  register: {
    name: { required: true, type: 'string', minLength: 2 },
    email,
    phone,
    password,
  },
  login: {
    email,
    password: { required: true, type: 'string' },
  },
  createStaff: {
    name: { required: true, type: 'string', minLength: 2 },
    email,
    phone,
    password,
    role: { required: true, type: 'string', enum: ['doctor', 'receptionist'] },
    specialization: { type: 'string' },
  },
  bookToken: {
    doctorId: { required: true, type: 'string' },
    patientId: { type: 'string' },
    reason: { type: 'string' },
    date: optionalDate,
  },
  prescription: {
    tokenId: { required: true, type: 'string' },
    diagnosis: { required: true, type: 'string', minLength: 2 },
    notes: { type: 'string' },
    followUpDate: optionalDate,
    medicines: { required: true, type: 'array', minLength: 1, custom: checkMedicines },
  },
};
