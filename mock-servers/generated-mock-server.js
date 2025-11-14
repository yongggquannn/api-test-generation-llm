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
  const errors = [];
  const allowedFields = ['id', 'name', 'category', 'photoUrls', 'tags', 'status'];
  Object.keys(pet).forEach(k => {
    if (!allowedFields.includes(k)) {
      errors.push({ field: k, message: 'Unexpected field' });
    }
  });
  if (!pet.name || typeof pet.name !== 'string' || pet.name.length < 1) {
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
  const errors = [];
  const allowedFields = ['id', 'username', 'firstName', 'lastName', 'email', 'password', 'phone', 'userStatus'];
  Object.keys(user).forEach(k => {
    if (!allowedFields.includes(k)) {
      errors.push({ field: k, message: 'Unexpected field' });
    }
  });
  if (!user.username || typeof user.username !== 'string' || user.username.length < 3) {
    errors.push({ field: 'username', message: 'Username is required and must be at least 3 chars' });
  }
  if (containsDangerousPatterns(user.username)) {
    errors.push({ field: 'username', message: 'Dangerous input detected' });
  }
  return errors;
}

function requireAuth(req, res) {
  const apiKey = req.headers['api_key'];
  const authHeader = req.headers['authorization'];
  if (!apiKey && !authHeader) {
    return res.status(401).json({ code: 401, message: 'Missing authentication' });
  }
  if (apiKey && apiKey !== API_KEY_DEFAULT) {
    return res.status(403).json({ code: 403, message: 'Invalid API key' });
  }
  if (authHeader && !authHeader.startsWith('Bearer ')) {
    return res.status(403).json({ code: 403, message: 'Invalid Authorization header' });
  }
  return null;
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

app.get(`${BASE_PATH}/pets`, rateLimitMiddleware, (req, res) => {
  const { limit, status } = req.query;
  if (limit && (isNaN(limit) || limit < 1)) {
    return res.status(400).json({ code: 400, message: 'Invalid limit' });
  }
  let result = pets;
  if (status) {
    if (!['available', 'pending', 'sold'].includes(status)) {
      return res.status(400).json({ code: 400, message: 'Invalid status' });
    }
    result = result.filter(p => p.status === status);
  }
  res.set('X-Total-Count', result.length);
  res.json(result);
});

app.post(`${BASE_PATH}/pets`, (req, res) => {
  const authError = requireAuth(req, res);
  if (authError) return authError;
  const errors = validatePet(req.body);
  if (errors.length) {
    return res.status(422).json({ code: 422, message: 'Validation failed', errors });
  }
  const pet = { ...req.body, id: petIdCounter++ };
  pets.push(pet);
  res.status(201).json(pet);
});

app.get(`${BASE_PATH}/pets/:petId`, (req, res) => {
  const id = parseInt(req.params.petId, 10);
  if (isNaN(id) || id < 1) {
    return res.status(400).json({ code: 400, message: 'Invalid ID' });
  }
  const pet = pets.find(p => p.id === id);
  if (!pet) {
    return res.status(404).json({ code: 404, message: 'Pet not found' });
  }
  res.json(pet);
});

app.put(`${BASE_PATH}/pets/:petId`, (req, res) => {
  const authError = requireAuth(req, res);
  if (authError) return authError;
  const id = parseInt(req.params.petId, 10);
  if (isNaN(id) || id < 1) {
    return res.status(400).json({ code: 400, message: 'Invalid ID' });
  }
  const petIndex = pets.findIndex(p => p.id === id);
  if (petIndex === -1) {
    return res.status(404).json({ code: 404, message: 'Pet not found' });
  }
  const errors = validatePet(req.body);
  if (errors.length) {
    return res.status(422).json({ code: 422, message: 'Validation failed', errors });
  }
  pets[petIndex] = { ...req.body, id };
  res.json(pets[petIndex]);
});

app.delete(`${BASE_PATH}/pets/:petId`, (req, res) => {
  const authError = requireAuth(req, res);
  if (authError) return authError;
  const id = parseInt(req.params.petId, 10);
  if (isNaN(id) || id < 1) {
    return res.status(400).json({ code: 400, message: 'Invalid ID' });
  }
  const petIndex = pets.findIndex(p => p.id === id);
  if (petIndex === -1) {
    return res.status(404).json({ code: 404, message: 'Pet not found' });
  }
  pets.splice(petIndex, 1);
  res.status(204).send();
});

app.post(`${BASE_PATH}/users`, (req, res) => {
  const errors = validateUser(req.body);
  if (errors.length) {
    return res.status(400).json({ code: 400, message: 'Invalid user data', errors });
  }
  const user = { ...req.body, id: userIdCounter++ };
  users.push(user);
  res.status(201).json(user);
});

app.get(`${BASE_PATH}/users/login`, (req, res) => {
  const { username, password } = req.query;
  if (!username || !password) {
    return res.status(400).json({ code: 400, message: 'Missing credentials' });
  }
  const user = users.find(u => u.username === username && u.password === password);
  if (!user) {
    return res.status(400).json({ code: 400, message: 'Invalid username/password' });
  }
  res.json({ token: 'mock-token', expiresAt: new Date(Date.now() + 3600000).toISOString() });
});

app.all(`${BASE_PATH}/pets`, (req, res, next) => {
  if (!['GET', 'POST'].includes(req.method)) {
    return res.status(405).json({ code: 405, message: 'Method Not Allowed' });
  }
  next();
});

app.listen(PORT, () => {
  console.log(`Mock server running at http://localhost:${PORT}${BASE_PATH}`);
  console.log(`Configuration: API_KEY_DEFAULT=${API_KEY_DEFAULT}, ENABLE_RATE_LIMIT=${ENABLE_RATE_LIMIT}, RATE_LIMIT_MAX=${RATE_LIMIT_MAX}, IS_TEST_ENV=${IS_TEST_ENV}`);
});