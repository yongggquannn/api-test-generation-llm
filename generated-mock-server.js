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

// In-memory storage
let pets = [];
let users = [];
let petIdCounter = 1;
let userIdCounter = 1;
let requestCount = 0;

// Auth middleware
function checkAuth(req, res, next) {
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
  next();
}

// Rate limiting middleware
app.use((req, res, next) => {
  requestCount++;
  if (requestCount > RATE_LIMIT_MAX) {
    return res.status(429).json({ code: 429, message: 'Too Many Requests' });
  }
  next();
});

// Validation helpers
function validatePet(pet) {
  const allowedFields = ['id', 'name', 'category', 'photoUrls', 'tags', 'status'];
  const errors = [];
  Object.keys(pet).forEach(field => {
    if (!allowedFields.includes(field)) {
      errors.push({ field, message: 'Unexpected field' });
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

// Endpoints
app.get(BASE_PATH + '/pets', (req, res) => {
  res.json(pets);
});

app.post(BASE_PATH + '/pets', checkAuth, (req, res) => {
  const errors = validatePet(req.body);
  if (errors.length) {
    return res.status(errors.some(e => e.message.includes('Dangerous')) ? 400 : 422).json({ code: errors.some(e => e.message.includes('Dangerous')) ? 400 : 422, message: 'Validation failed', errors });
  }
  const pet = { ...req.body, id: petIdCounter++ };
  pets.push(pet);
  res.status(201).json(pet);
});

app.get(BASE_PATH + '/pets/:petId', (req, res) => {
  const id = parseInt(req.params.petId, 10);
  const pet = pets.find(p => p.id === id);
  if (!pet) return res.status(404).json({ code: 404, message: 'Pet not found' });
  res.json(pet);
});

app.put(BASE_PATH + '/pets/:petId', checkAuth, (req, res) => {
  const id = parseInt(req.params.petId, 10);
  const petIndex = pets.findIndex(p => p.id === id);
  if (petIndex === -1) return res.status(404).json({ code: 404, message: 'Pet not found' });
  const errors = validatePet(req.body);
  if (errors.length) {
    return res.status(422).json({ code: 422, message: 'Validation failed', errors });
  }
  pets[petIndex] = { ...req.body, id };
  res.json(pets[petIndex]);
});

app.delete(BASE_PATH + '/pets/:petId', checkAuth, (req, res) => {
  const id = parseInt(req.params.petId, 10);
  const petIndex = pets.findIndex(p => p.id === id);
  if (petIndex === -1) return res.status(404).json({ code: 404, message: 'Pet not found' });
  pets.splice(petIndex, 1);
  res.status(204).send();
});

app.post(BASE_PATH + '/users', (req, res) => {
  const errors = validateUser(req.body);
  if (errors.length) {
    return res.status(400).json({ code: 400, message: 'Invalid user data', errors });
  }
  const user = { ...req.body, id: userIdCounter++ };
  users.push(user);
  res.status(201).json(user);
});

app.get(BASE_PATH + '/users/login', (req, res) => {
  const { username, password } = req.query;
  const user = users.find(u => u.username === username);
  if (!user || user.password !== password) {
    return res.status(400).json({ code: 400, message: 'Invalid username/password' });
  }
  res.json({ token: 'mock-token', expiresAt: new Date(Date.now() + 3600 * 1000).toISOString() });
});

// Unsupported methods
app.all(BASE_PATH + '/pets', (req, res, next) => {
  if (!['GET', 'POST'].includes(req.method)) {
    return res.status(405).json({ code: 405, message: 'Method Not Allowed' });
  }
  next();
});

app.listen(PORT, () => {
  console.log(`Mock server running at http://localhost:${PORT}${BASE_PATH}`);
  console.log(`API_KEY: ${API_KEY_DEFAULT}, Rate Limit: ${RATE_LIMIT_MAX}, Mode: ${process.env.NODE_ENV}`);
});