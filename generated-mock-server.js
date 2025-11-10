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

function authRequired(req, res, next) {
  const apiKey = req.headers['api_key'];
  const authHeader = req.headers['authorization'];
  if (!apiKey && !authHeader) {
    return res.status(401).json({ code: 401, message: 'Unauthorized' });
  }
  if (apiKey && apiKey !== API_KEY_DEFAULT) {
    return res.status(403).json({ code: 403, message: 'Forbidden' });
  }
  next();
}

let pets = [];
let users = [];
let petIdCounter = 1;
let userIdCounter = 1;
let requestCount = 0;

app.use((req, res, next) => {
  requestCount++;
  if (requestCount > RATE_LIMIT_MAX) {
    return res.status(429).json({ code: 429, message: 'Too Many Requests' });
  }
  next();
});

// /pets
app.get(`${BASE_PATH}/pets`, (req, res) => {
  res.set('X-Total-Count', pets.length);
  res.json(pets);
});

app.post(`${BASE_PATH}/pets`, authRequired, (req, res) => {
  const pet = req.body;
  const allowedFields = ['name', 'category', 'photoUrls', 'tags', 'status'];
  if (Object.keys(pet).some(k => !allowedFields.includes(k))) {
    return res.status(422).json({ code: 422, message: 'Validation failed', errors: [{ field: 'unknown', message: 'Unexpected field' }] });
  }
  if (!pet.name || !pet.photoUrls) {
    return res.status(400).json({ code: 400, message: 'Invalid input' });
  }
  if (containsDangerousPatterns(pet.name)) {
    return res.status(400).json({ code: 400, message: 'Dangerous input detected' });
  }
  pet.id = petIdCounter++;
  pets.push(pet);
  res.status(201).json(pet);
});

app.patch(`${BASE_PATH}/pets`, (req, res) => {
  res.status(405).json({ code: 405, message: 'Method Not Allowed' });
});

// /pets/{petId}
app.get(`${BASE_PATH}/pets/:petId`, (req, res) => {
  const pet = pets.find(p => p.id === parseInt(req.params.petId));
  if (!pet) return res.status(404).json({ code: 404, message: 'Pet not found' });
  res.json(pet);
});

app.put(`${BASE_PATH}/pets/:petId`, authRequired, (req, res) => {
  const idx = pets.findIndex(p => p.id === parseInt(req.params.petId));
  if (idx === -1) return res.status(404).json({ code: 404, message: 'Pet not found' });
  const pet = req.body;
  if (containsDangerousPatterns(pet.name)) {
    return res.status(400).json({ code: 400, message: 'Dangerous input detected' });
  }
  pets[idx] = pet;
  res.json(pet);
});

app.delete(`${BASE_PATH}/pets/:petId`, authRequired, (req, res) => {
  const idx = pets.findIndex(p => p.id === parseInt(req.params.petId));
  if (idx === -1) return res.status(404).json({ code: 404, message: 'Pet not found' });
  pets.splice(idx, 1);
  res.status(204).send();
});

// /users
app.post(`${BASE_PATH}/users`, (req, res) => {
  const user = req.body;
  const allowedFields = ['id', 'username', 'firstName', 'lastName', 'email', 'password', 'phone', 'userStatus'];
  if (Object.keys(user).some(k => !allowedFields.includes(k))) {
    return res.status(400).json({ code: 400, message: 'Invalid user data' });
  }
  if (containsDangerousPatterns(user.username)) {
    return res.status(400).json({ code: 400, message: 'Dangerous input detected' });
  }
  user.id = userIdCounter++;
  users.push(user);
  res.status(201).json(user);
});

// /users/login
app.get(`${BASE_PATH}/users/login`, (req, res) => {
  const { username, password } = req.query;
  const user = users.find(u => u.username === username && u.password === password);
  if (!user) {
    return res.status(400).json({ code: 400, message: 'Invalid username/password' });
  }
  res.json({ token: 'mock-token', expiresAt: new Date(Date.now() + 3600000).toISOString() });
});

app.listen(PORT, () => {
  console.log(`Mock server running at http://localhost:${PORT}${BASE_PATH}`);
  console.log(`Rate limit max: ${RATE_LIMIT_MAX}`);
});