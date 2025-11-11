const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');

const PORT = process.env.MOCK_PORT || 3001;
const BASE_PATH = '/v1';
const API_KEY_DEFAULT = 'test-api-key';
const RATE_LIMIT_MAX = process.env.NODE_ENV === 'test' ? 10000 : 20;

const app = express();
app.use(cors());
app.use(bodyParser.json());

// Malformed JSON handler
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ code: 400, message: 'Malformed JSON' });
  }
  next();
});

function containsDangerousPatterns(str) {
  if (typeof str !== 'string') return false;
  const dangerousPatterns = [
    /<script/i,
    /javascript:/i,
    /onerror=/i,
    /onclick=/i,
    /';.*drop/i,
    /';.*delete/i,
    /';.*insert/i,
    /';.*update/i,
    /--$/,
    /<img.*onerror/i
  ];
  return dangerousPatterns.some(pattern => pattern.test(str));
}

function authenticate(req, res, next) {
  const apiKey = req.headers['api_key'];
  const authHeader = req.headers['authorization'];
  if (!apiKey || !authHeader) {
    return res.status(401).json({ code: 401, message: 'Unauthorized' });
  }
  if (apiKey !== API_KEY_DEFAULT || !authHeader.startsWith('Bearer ')) {
    return res.status(403).json({ code: 403, message: 'Forbidden' });
  }
  next();
}

let pets = [];
let petIdCounter = 1;
let requestCount = 0;

function validatePet(pet) {
  const errors = [];
  const allowedFields = ['name', 'category', 'photoUrls', 'status', 'id'];
  Object.keys(pet).forEach(field => {
    if (!allowedFields.includes(field)) {
      errors.push({ field, message: 'Unexpected field' });
    }
  });
  if (!pet.name || typeof pet.name !== 'string' || pet.name.length < 1 || pet.name.length > 100) {
    errors.push({ field: 'name', message: 'Invalid name' });
  }
  if (containsDangerousPatterns(pet.name)) {
    errors.push({ field: 'name', message: 'Dangerous input detected' });
  }
  if (!Array.isArray(pet.photoUrls) || pet.photoUrls.length < 1) {
    errors.push({ field: 'photoUrls', message: 'Invalid photoUrls' });
  }
  if (pet.status && !['available', 'pending', 'sold'].includes(pet.status)) {
    errors.push({ field: 'status', message: 'Invalid status' });
  }
  return errors;
}

app.get(`${BASE_PATH}/pets`, authenticate, (req, res) => {
  requestCount++;
  if (requestCount > RATE_LIMIT_MAX) {
    return res.status(429).json({ code: 429, message: 'Too Many Requests' });
  }
  const limit = req.query.limit ? parseInt(req.query.limit, 10) : 20;
  if (isNaN(limit) || limit < 1 || limit > 100) {
    return res.status(400).json({ code: 400, message: 'Invalid limit parameter' });
  }
  res.json(pets.slice(0, limit));
});

app.post(`${BASE_PATH}/pets`, authenticate, (req, res) => {
  requestCount++;
  if (requestCount > RATE_LIMIT_MAX) {
    return res.status(429).json({ code: 429, message: 'Too Many Requests' });
  }
  if (req.headers['content-type'] !== 'application/json') {
    return res.status(415).json({ code: 415, message: 'Unsupported content type' });
  }
  const errors = validatePet(req.body);
  if (errors.length > 0) {
    const status = errors.some(e => e.message.includes('Dangerous')) ? 400 : 422;
    return res.status(status).json({ code: status, message: 'Validation failed', errors });
  }
  const newPet = { ...req.body, id: petIdCounter++ };
  pets.push(newPet);
  res.status(201).json(newPet);
});

app.get(`${BASE_PATH}/pets/:petId`, authenticate, (req, res) => {
  const petId = parseInt(req.params.petId, 10);
  const pet = pets.find(p => p.id === petId);
  if (!pet) {
    return res.status(404).json({ code: 404, message: 'Pet not found' });
  }
  res.json(pet);
});

// Unsupported methods
app.patch(`${BASE_PATH}/pets`, (req, res) => {
  res.status(405).json({ code: 405, message: 'Method Not Allowed' });
});
app.head(`${BASE_PATH}/pets/:petId`, (req, res) => {
  res.status(405).json({ code: 405, message: 'Method Not Allowed' });
});

app.listen(PORT, () => {
  console.log(`Mock server running at http://localhost:${PORT}${BASE_PATH}`);
  console.log(`API Key: ${API_KEY_DEFAULT}, Rate Limit Max: ${RATE_LIMIT_MAX}`);
});