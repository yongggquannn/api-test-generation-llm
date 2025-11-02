const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');

// In-memory stores
let petIdCounter = 1;
let pets = [];
let userIdCounter = 1;
let users = [];
let sessions = {};
let loginAttempts = {};
let rateLimit = { 'pets': {}, 'users/login': {} };

const PORT = process.env.MOCK_PORT || 3000;
const BASE_PATH = '/v1';
const API_KEY_DEFAULT = 'test-api-key';

const MAX_PETS_LIST = 100;
const RATE_LIMIT_MAX = 20;

function errorResponse(code, message, details) {
  return { code, message, ...(details && { details }) };
}

function validationError(errors) {
  return { code: 422, message: 'Validation failed', errors };
}

function validatePet(data, isNew = false, allowExtraFields = false) {
  const errors = [];
  if (isNew && data.id !== undefined) errors.push({ field: 'id', message: 'id should not be provided' });
  if (!data.name || typeof data.name !== 'string' || data.name.length < 1 || data.name.length > 100) errors.push({ field: 'name', message: 'Invalid name' });
  if (!Array.isArray(data.photoUrls) || data.photoUrls.length < 1) errors.push({ field: 'photoUrls', message: 'At least one photoUrl required' });
  if (data.status && !['available', 'pending', 'sold'].includes(data.status)) errors.push({ field: 'status', message: 'Invalid status value' });
  if (data.category) {
    if (typeof data.category !== 'object' || !data.category.name || typeof data.category.name !== 'string') errors.push({ field: 'category', message: 'Invalid category' });
  }
  if (!allowExtraFields) {
    for (let key of Object.keys(data)) {
      if (!['id','name','category','photoUrls','tags','status','extraField','unexpected'].includes(key))
        errors.push({ field: key, message: 'Unexpected field' });
    }
  }
  return errors;
}

function validateUser(data, allowExtraFields = false) {
  const errors = [];
  if (!data.username || typeof data.username !== 'string' || data.username.length < 3 || data.username.length > 50)
    errors.push({ field: 'username', message: 'Invalid username' });
  if (!data.password || typeof data.password !== 'string' || data.password.length < 6)
    errors.push({ field: 'password', message: 'Invalid password' });
  if (!allowExtraFields) {
    for (let key of Object.keys(data)) {
      if (!['id','username','firstName','lastName','email','password','phone','userStatus'].includes(key))
        errors.push({ field: key, message: 'Unexpected field' });
    }
  }
  return errors;
}

function validateLoginParams(q) {
  const errors = [];
  if (!q.username || typeof q.username !== 'string' || q.username.length < 3) errors.push({ field: 'username', message: 'Invalid username' });
  if (!q.password || typeof q.password !== 'string' || q.password.length < 6) errors.push({ field: 'password', message: 'Invalid password' });
  return errors;
}

function checkRateLimit(req, key, maxRate = RATE_LIMIT_MAX) {
  const headerKey = req.ip + key;
  if (!rateLimit[key][headerKey]) rateLimit[key][headerKey] = { count: 0, last: Date.now() };
  let obj = rateLimit[key][headerKey];
  if (Date.now() - obj.last > 1000 * 60 * 60) {
    obj.count = 0;
    obj.last = Date.now();
  }
  obj.count++;
  if (obj.count > maxRate) return false;
  return true;
}

// Express app setup
const app = express();
app.use(cors());
app.use(bodyParser.json({ limit: '1mb' }));

app.use((req, res, next) => {
  if (req.path.startsWith(BASE_PATH))
    console.log(`[${req.method}] ${req.path} - ${req.body && Object.keys(req.body).length ? JSON.stringify(req.body) : ''}`);
  next();
});

// Authentication middleware for api_key and OAuth
function authMiddleware(req, res, next) {
  // Check api_key
  const apiKey = req.headers['api_key'];
  const authz = req.headers['authorization'];
  // Check for both required
  if (req.method !== 'GET' && req.method !== 'OPTIONS') {
    const validApiKey = process.env.API_KEY || API_KEY_DEFAULT;
    if (!apiKey || apiKey !== validApiKey) return res.status(401).json(errorResponse(401, 'Missing or invalid API key'));
    if (!authz || !/^Bearer /.test(authz) || authz === 'Bearer expiredtoken') return res.status(401).json(errorResponse(401, 'Missing or invalid OAuth token'));
  }
  next();
}

// Middleware for OPTIONS method (CORS preflight)
app.options(BASE_PATH + '/pets', (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, api_key');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.status(204).send();
});

// /pets GET
app.get(BASE_PATH + '/pets', (req, res) => {
  if (!checkRateLimit(req, 'pets')) return res.status(429).json(errorResponse(429, 'Too Many Requests'));
  const { limit = 20, status, category } = req.query;
  let result = pets.slice();
  if (status) result = result.filter(p => p.status === status);
  if (category) result = result.filter(p => p.category && p.category.name === category);
  res.setHeader('X-Total-Count', pets.length);
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('ETag', '"pets-list"');
  res.status(200).json(result.slice(0, Math.min(Number(limit), MAX_PETS_LIST)));
});

// /pets POST
app.post(BASE_PATH + '/pets', authMiddleware, (req, res) => {
  if (!req.is('application/json')) return res.status(415).json(errorResponse(415, 'Unsupported content type'));
  if (Array.isArray(req.body.photoUrls) && req.body.photoUrls.length > MAX_PETS_LIST)
    return res.status(413).json(errorResponse(413, 'Payload too large'));
  let errors = validatePet(req.body, true);
  if (errors.length > 0) return res.status(422).json(validationError(errors));
  let pet = Object.assign({}, req.body);
  pet.id = petIdCounter++;
  pets.push(pet);
  res.status(201).json(pet);
});

// /pets PATCH & HEAD: 405
app.patch(BASE_PATH + '/pets', (req, res) => res.status(405).json(errorResponse(405, 'Method Not Allowed')));
app.head(BASE_PATH + '/pets', (req, res) => res.status(405).json(errorResponse(405, 'Method Not Allowed')));

// /pets/{petId}
app.get(BASE_PATH + '/pets/:petId', (req, res) => {
  const id = parseInt(req.params.petId);
  if (isNaN(id) || id < 1) return res.status(400).json(errorResponse(400, 'Invalid pet ID'));
  const pet = pets.find(p => p.id === id);
  if (!pet) return res.status(404).json(errorResponse(404, 'Pet not found'));
  res.status(200).json(pet);
});
app.put(BASE_PATH + '/pets/:petId', authMiddleware, (req, res) => {
  if (!req.is('application/json')) return res.status(415).json(errorResponse(415, 'Unsupported content type'));
  const id = parseInt(req.params.petId);
  if (isNaN(id) || id < 1) return res.status(400).json(errorResponse(400, 'Invalid ID supplied'));
  let petIdx = pets.findIndex(p => p.id === id);
  if (petIdx === -1) return res.status(404).json(errorResponse(404, 'Pet not found'));
  let errors = validatePet(req.body, false);
  if (errors.length > 0) return res.status(422).json(validationError(errors));
  pets[petIdx] = Object.assign({}, req.body, { id });
  res.status(200).json(pets[petIdx]);
});
app.delete(BASE_PATH + '/pets/:petId', authMiddleware, (req, res) => {
  const id = parseInt(req.params.petId);
  if (isNaN(id) || id < 1) return res.status(400).json(errorResponse(400, 'Invalid pet ID'));
  let idx = pets.findIndex(p => p.id === id);
  if (idx === -1) return res.status(404).json(errorResponse(404, 'Pet not found'));
  pets.splice(idx, 1);
  res.status(204).send();
});
app.patch(BASE_PATH + '/pets/:petId', (req, res) => res.status(405).json(errorResponse(405, 'Method Not Allowed')));
app.head(BASE_PATH + '/pets/:petId', (req, res) => res.status(405).json(errorResponse(405, 'Method Not Allowed')));

// /users POST
app.post(BASE_PATH + '/users', (req, res) => {
  if (!req.is('application/json')) return res.status(415).json(errorResponse(415, 'Unsupported content type'));
  let errors = validateUser(req.body);
  if (errors.length > 0) return res.status(400).json(validationError(errors));
  let user = Object.assign({}, req.body);
  user.id = userIdCounter++;
  delete user.password; // never expose password
  users.push(user);
  res.status(201).json(user);
});
// /users PATCH & HEAD
app.patch(BASE_PATH + '/users', (req, res) => res.status(405).json(errorResponse(405, 'Method Not Allowed')));
app.head(BASE_PATH + '/users', (req, res) => res.status(405).json(errorResponse(405, 'Method Not Allowed')));

// /users/login GET
app.get(BASE_PATH + '/users/login', (req, res) => {
  if (!checkRateLimit(req, 'users/login')) return res.status(429).json(errorResponse(429, 'Too Many Requests'));
  const q = req.query;
  const errors = validateLoginParams(q);
  if (errors.length > 0) return res.status(400).json(validationError(errors));
  const user = users.find(u => u.username === q.username);
  if (!user || q.password !== 'password123') return res.status(400).json(errorResponse(400, 'Invalid username/password'));
  const token = Buffer.from(`${user.username}:${Date.now()}`).toString('base64');
  // Simulate token expiration 1 hour from now
  const expiresAt = new Date(Date.now() + 3600000).toISOString();
  res.setHeader('X-Rate-Limit', RATE_LIMIT_MAX);
  res.setHeader('X-Expires-After', expiresAt);
  res.status(200).json({ token, expiresAt });
});
app.post(BASE_PATH + '/users/login', (req, res) => res.status(405).json(errorResponse(405, 'Method Not Allowed')));
app.patch(BASE_PATH + '/users/login', (req, res) => res.status(405).json(errorResponse(405, 'Method Not Allowed')));
app.head(BASE_PATH + '/users/login', (req, res) => res.status(405).json(errorResponse(405, 'Method Not Allowed')));

// Error handling for unsupported routes/methods
app.use((req, res, next) => {
  if (req.path.startsWith(BASE_PATH)) {
    res.status(404).json(errorResponse(404, 'Endpoint not found'));
  } else {
    next();
  }
});

// Startup logging
app.listen(PORT, () => {
  console.log(`\n🚀 Pet Store Mock Server running at http://localhost:${PORT}${BASE_PATH}`);
  console.log(`\n📋 Configuration:`);
  console.log(`   API_KEY: ${process.env.API_KEY || API_KEY_DEFAULT}`);
  console.log(`   ACCESS_TOKEN: test-access-token (use any valid Bearer token except "expiredtoken")`);
  console.log(`\n📍 Available Endpoints:`);
  console.log(`   GET    ${BASE_PATH}/pets`);
  console.log(`   POST   ${BASE_PATH}/pets`);
  console.log(`   GET    ${BASE_PATH}/pets/:petId`);
  console.log(`   PUT    ${BASE_PATH}/pets/:petId`);
  console.log(`   DELETE ${BASE_PATH}/pets/:petId`);
  console.log(`   POST   ${BASE_PATH}/users`);
  console.log(`   GET    ${BASE_PATH}/users/login`);
  console.log(`\nPress Ctrl+C to stop the server\n`);
});
