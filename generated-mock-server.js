const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');

const PORT = process.env.MOCK_PORT || 3001;
const BASE_PATH = '/v1';
const API_KEY_DEFAULT = 'test-api-key';
const IS_TEST_ENV = process.env.NODE_ENV === 'test';
const ENABLE_RATE_LIMIT = process.env.ENABLE_RATE_LIMIT === 'true';
const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX || (IS_TEST_ENV ? 10000 : 20));

let pets = [];
let users = [];
let petIdCounter = 1;
let userIdCounter = 1;
let requestCount = 0;

function rateLimitMiddleware(req, res, next) {
  if (!ENABLE_RATE_LIMIT || IS_TEST_ENV) return next();
  requestCount++;
  if (requestCount > RATE_LIMIT_MAX) {
    return res.status(429).json({ code: 429, message: 'Too Many Requests' });
  }
  next();
}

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

function validatePet(pet) {
  const allowedFields = ['id', 'name', 'category', 'photoUrls', 'tags', 'status'];
  const errors = [];
  Object.keys(pet).forEach(field => {
    if (!allowedFields.includes(field)) {
      errors.push({ field, message: 'Unexpected field' });
    }
  });
  if (!pet.name || typeof pet.name !== 'string') {
    errors.push({ field: 'name', message: 'Name is required' });
  }
  if (containsDangerousPatterns(pet.name)) {
    errors.push({ field: 'name', message: 'Dangerous input detected' });
  }
  if (!Array.isArray(pet.photoUrls) || pet.photoUrls.length < 1) {
    errors.push({ field: 'photoUrls', message: 'At least one photo URL is required' });
  }
  if (pet.status && !['available', 'pending', 'sold'].includes(pet.status)) {
    errors.push({ field: 'status', message: 'Invalid status' });
  }
  return errors;
}

function validateUser(user) {
  const allowedFields = ['id', 'username', 'firstName', 'lastName', 'email', 'password', 'phone', 'userStatus'];
  const errors = [];
  Object.keys(user).forEach(field => {
    if (!allowedFields.includes(field)) {
      errors.push({ field, message: 'Unexpected field' });
    }
  });
  if (!user.username || typeof user.username !== 'string' || user.username.length < 3) {
    errors.push({ field: 'username', message: 'Invalid username' });
  }
  if (containsDangerousPatterns(user.username)) {
    errors.push({ field: 'username', message: 'Dangerous input detected' });
  }
  if (!user.password || typeof user.password !== 'string' || user.password.length < 6) {
    errors.push({ field: 'password', message: 'Invalid password' });
  }
  return errors;
}

function checkAuth(req, res) {
  const apiKey = req.headers['api_key'];
  const authHeader = req.headers['authorization'];
  if (!apiKey || apiKey !== API_KEY_DEFAULT) return false;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  return true;
}

const app = express();
app.use(cors());
app.use(bodyParser.json());
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ code: 400, message: 'Malformed JSON' });
  }
  next();
});

// Pets endpoints
app.get(`${BASE_PATH}/pets`, rateLimitMiddleware, (req, res) => {
  res.set('X-Total-Count', pets.length);
  res.json(pets);
});

app.post(`${BASE_PATH}/pets`, (req, res) => {
  if (!checkAuth(req, res)) return res.status(401).json({ code: 401, message: 'Unauthorized' });
  const errors = validatePet(req.body);
  if (errors.length) return res.status(422).json({ code: 422, message: 'Validation failed', errors });
  const pet = { ...req.body, id: petIdCounter++ };
  pets.push(pet);
  res.status(201).json(pet);
});

app.get(`${BASE_PATH}/pets/:petId`, (req, res) => {
  const pet = pets.find(p => p.id === parseInt(req.params.petId));
  if (!pet) return res.status(404).json({ code: 404, message: 'Pet not found' });
  res.json(pet);
});

app.put(`${BASE_PATH}/pets/:petId`, (req, res) => {
  if (!checkAuth(req, res)) return res.status(401).json({ code: 401, message: 'Unauthorized' });
  const pet = pets.find(p => p.id === parseInt(req.params.petId));
  if (!pet) return res.status(404).json({ code: 404, message: 'Pet not found' });
  const errors = validatePet(req.body);
  if (errors.length) return res.status(422).json({ code: 422, message: 'Validation failed', errors });
  Object.assign(pet, req.body);
  res.json(pet);
});

app.delete(`${BASE_PATH}/pets/:petId`, (req, res) => {
  if (!checkAuth(req, res)) return res.status(401).json({ code: 401, message: 'Unauthorized' });
  const index = pets.findIndex(p => p.id === parseInt(req.params.petId));
  if (index === -1) return res.status(404).json({ code: 404, message: 'Pet not found' });
  pets.splice(index, 1);
  res.status(204).send();
});

// Users endpoints
app.post(`${BASE_PATH}/users`, (req, res) => {
  const errors = validateUser(req.body);
  if (errors.length) return res.status(400).json({ code: 400, message: 'Invalid user data', errors });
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

app.listen(PORT, () => {
  console.log(`Mock server running at http://localhost:${PORT}${BASE_PATH}`);
  console.log(`Config: API_KEY=${API_KEY_DEFAULT}, RateLimit=${RATE_LIMIT_MAX}, TestEnv=${IS_TEST_ENV}`);
});