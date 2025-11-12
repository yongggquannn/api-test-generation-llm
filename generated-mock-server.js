const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');

const PORT = process.env.MOCK_PORT || 3001;
const BASE_PATH = '/v1';
const API_KEY_DEFAULT = 'test-api-key';
const IS_TEST_ENV = process.env.NODE_ENV === 'test';
const ENABLE_RATE_LIMIT = process.env.ENABLE_RATE_LIMIT === 'true';
const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX || (IS_TEST_ENV ? 10000 : 20));

const app = express();
app.use(cors());
app.use(bodyParser.json());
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

function rateLimitMiddleware(req, res, next) {
  if (!ENABLE_RATE_LIMIT || IS_TEST_ENV) return next();
  req._count = (req._count || 0) + 1;
  if (req._count > RATE_LIMIT_MAX) {
    return res.status(429).json({ code: 429, message: 'Too Many Requests' });
  }
  next();
}

function requireAuth(req, res, next) {
  const apiKey = req.header('api_key');
  const authHeader = req.header('Authorization');
  if (!apiKey || apiKey !== API_KEY_DEFAULT) {
    return res.status(401).json({ code: 401, message: 'Missing or invalid API key' });
  }
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ code: 401, message: 'Missing or invalid OAuth token' });
  }
  next();
}

let pets = [];
let users = [];
let petIdCounter = 1;
let userIdCounter = 1;

function validatePet(pet, isNew = true) {
  const errors = [];
  const allowedFields = ['id', 'name', 'category', 'photoUrls', 'tags', 'status'];
  Object.keys(pet).forEach(field => {
    if (!allowedFields.includes(field)) {
      errors.push({ field, message: 'Unexpected field' });
    }
  });
  if (isNew && !pet.name) errors.push({ field: 'name', message: 'Name is required' });
  if (isNew && !pet.photoUrls) errors.push({ field: 'photoUrls', message: 'Photo URLs required' });
  if (containsDangerousPatterns(pet.name)) errors.push({ field: 'name', message: 'Dangerous input detected' });
  return errors;
}

function validateUser(user) {
  const errors = [];
  const allowedFields = ['id', 'username', 'firstName', 'lastName', 'email', 'password', 'phone', 'userStatus'];
  Object.keys(user).forEach(field => {
    if (!allowedFields.includes(field)) {
      errors.push({ field, message: 'Unexpected field' });
    }
  });
  if (!user.username || user.username.length < 3) errors.push({ field: 'username', message: 'Invalid username' });
  if (containsDangerousPatterns(user.username)) errors.push({ field: 'username', message: 'Dangerous input detected' });
  return errors;
}

app.get(`${BASE_PATH}/pets`, rateLimitMiddleware, (req, res) => {
  const { limit, status } = req.query;
  if (limit && (isNaN(limit) || limit < 1)) {
    return res.status(400).json({ code: 400, message: 'Invalid limit' });
  }
  let result = pets;
  if (status) result = result.filter(p => p.status === status);
  res.set('X-Total-Count', result.length);
  res.json(result.slice(0, limit || result.length));
});

app.post(`${BASE_PATH}/pets`, requireAuth, (req, res) => {
  if (req.headers['content-type'] && !req.headers['content-type'].includes('application/json')) {
    return res.status(415).json({ code: 415, message: 'Unsupported content type' });
  }
  const errors = validatePet(req.body, true);
  if (errors.length) {
    return res.status(errors.some(e => e.message.includes('Dangerous')) ? 400 : 422).json({ code: errors.some(e => e.message.includes('Dangerous')) ? 400 : 422, message: 'Validation failed', errors });
  }
  const pet = { ...req.body, id: petIdCounter++ };
  pets.push(pet);
  res.status(201).json(pet);
});

app.get(`${BASE_PATH}/pets/:petId`, (req, res) => {
  const id = parseInt(req.params.petId);
  if (isNaN(id) || id < 1) return res.status(400).json({ code: 400, message: 'Invalid ID' });
  const pet = pets.find(p => p.id === id);
  if (!pet) return res.status(404).json({ code: 404, message: 'Pet not found' });
  res.json(pet);
});

app.put(`${BASE_PATH}/pets/:petId`, requireAuth, (req, res) => {
  const id = parseInt(req.params.petId);
  const pet = pets.find(p => p.id === id);
  if (!pet) return res.status(404).json({ code: 404, message: 'Pet not found' });
  const errors = validatePet(req.body, false);
  if (errors.length) return res.status(422).json({ code: 422, message: 'Validation failed', errors });
  Object.assign(pet, req.body);
  res.json(pet);
});

app.delete(`${BASE_PATH}/pets/:petId`, requireAuth, (req, res) => {
  const id = parseInt(req.params.petId);
  const idx = pets.findIndex(p => p.id === id);
  if (idx === -1) return res.status(404).json({ code: 404, message: 'Pet not found' });
  pets.splice(idx, 1);
  res.status(204).send();
});

app.post(`${BASE_PATH}/users`, (req, res) => {
  const errors = validateUser(req.body);
  if (errors.length) return res.status(errors.some(e => e.message.includes('Dangerous')) ? 400 : 400).json({ code: 400, message: 'Validation failed', errors });
  const user = { ...req.body, id: userIdCounter++ };
  users.push(user);
  res.status(201).json(user);
});

app.get(`${BASE_PATH}/users/login`, (req, res) => {
  const { username, password } = req.query;
  const user = users.find(u => u.username === username && u.password === password);
  if (!user) return res.status(400).json({ code: 400, message: 'Invalid username/password' });
  res.json({ token: 'mock-token', expiresAt: new Date(Date.now() + 3600000).toISOString() });
});

app.all(`${BASE_PATH}/pets`, (req, res) => {
  if (!['GET', 'POST'].includes(req.method)) {
    return res.status(405).json({ code: 405, message: 'Method Not Allowed' });
  }
});

app.listen(PORT, () => {
  console.log(`Mock server running at http://localhost:${PORT}${BASE_PATH}`);
  console.log(`API_KEY_DEFAULT: ${API_KEY_DEFAULT}, Rate limit enabled: ${ENABLE_RATE_LIMIT}, Max: ${RATE_LIMIT_MAX}`);
});