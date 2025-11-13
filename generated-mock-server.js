const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const app = express();

const PORT = process.env.MOCK_PORT || 3001;
const BASE_PATH = '/v1';
const API_KEY_DEFAULT = 'test-api-key';
const IS_TEST_ENV = process.env.NODE_ENV === 'test';
const ENABLE_RATE_LIMIT = process.env.ENABLE_RATE_LIMIT === 'true';
const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX || (IS_TEST_ENV ? 10000 : 20));

const morgan = require('morgan');
const crypto = require('crypto');

// ----------- In-memory Storage -----------
let pets = [];
let users = [];
let nextPetId = 1;
let nextUserId = 1;

// For login tokens (simulate)
let sessions = {};

function generateToken() {
  return crypto.randomBytes(16).toString('hex');
}

// ----------- Rate Limiter (per endpoint) -----------
let requestCounts = {};
function rateLimitMiddleware(route) {
  return function(req, res, next) {
    if (!ENABLE_RATE_LIMIT || IS_TEST_ENV) return next();
    requestCounts[route] = (requestCounts[route] || 0) + 1;
    if (requestCounts[route] > RATE_LIMIT_MAX) {
      return res.status(429).json({ code: 429, message: 'Too Many Requests' });
    }
    next();
  };
}

// ----------- Security Validation -----------
function containsDangerousPatterns(str) {
  if (typeof str !== 'string') return false;
  const dangerousPatterns = [
    /<script/i,           // XSS: script tags
    /javascript:/i,       // XSS: javascript protocol
    /onerror=/i,          // XSS: event handlers
    /onclick=/i,          // XSS: event handlers
    /';.*drop/i,          // SQL: DROP statements
    /';.*delete/i,        // SQL: DELETE statements
    /';.*insert/i,        // SQL: INSERT statements
    /';.*update/i,        // SQL: UPDATE statements
    /--$/,                // SQL: comment markers
    /<img.*onerror/i      // XSS: img with onerror
  ];
  return dangerousPatterns.some(pattern => pattern.test(str));
}

function checkTextFields(input, props, pathPrefix = '', errors = []) {
  if (!input) return;
  for (const key in input) {
    if (typeof input[key] === 'object' && input[key] !== null) {
      // Do not recurse into arrays, but do for objects
      if (Array.isArray(input[key])) {
        for (let i = 0; i < input[key].length; i++) {
          if (typeof input[key][i] === 'object' && input[key][i] !== null) {
            checkTextFields(input[key][i], props[key]?.items?.properties || {}, `${pathPrefix}${key}[${i}].`, errors);
          } else {
            // String in array
            if (typeof input[key][i] === 'string' && containsDangerousPatterns(input[key][i])) {
              errors.push({ field: `${pathPrefix}${key}[${i}]`, message: 'Dangerous pattern detected' });
            }
          }
        }
      } else {
        checkTextFields(input[key], props[key]?.properties || {}, `${pathPrefix}${key}.`, errors);
      }
    } else if (typeof input[key] === 'string') {
      if (containsDangerousPatterns(input[key])) {
        errors.push({ field: `${pathPrefix}${key}`, message: 'Dangerous pattern detected' });
      }
    }
  }
  return errors;
}

// ----------- Authentication -----------
function isValidApiKey(req) {
  return (
    req.header('api_key') === API_KEY_DEFAULT
    || req.header('x-api-key') === API_KEY_DEFAULT
  );
}
function isValidToken(req) {
  const auth = req.header('Authorization');
  if (!auth || !auth.startsWith('Bearer ')) return false;
  const token = auth.slice('Bearer '.length);
  // simulate token lookup
  if (token === 'fake-token') return true;
  for (const sessionToken in sessions) {
    if (sessionToken === token) return true;
  }
  if (token === 'expired-token') return false;
  return false;
}
function requireAuthPet(req, res, next) {
  if (isValidApiKey(req) && isValidToken(req)) return next();
  return res.status(401).json({ code: 401, message: 'Unauthorized: missing or invalid authentication' });
}
// For endpoints that accept at least one: require one of the two
function requireAnyAuth(req, res, next) {
  if (isValidApiKey(req) || isValidToken(req)) return next();
  return res.status(401).json({ code: 401, message: 'Unauthorized: missing or invalid authentication' });
}

// ----------- General Schema Validation Helpers -----------
function validateNewPet(body) {
  const errors = [];
  // Required fields
  if (typeof body.name !== 'string' || !body.name.trim()) {
    errors.push({ field: 'name', message: 'Name is required' });
  } else if (body.name.length > 100) {
    errors.push({ field: 'name', message: 'Max length 100' });
  }
  if (!Array.isArray(body.photoUrls) || body.photoUrls.length < 1) {
    errors.push({ field: 'photoUrls', message: 'At least one photo URL is required' });
  }

  // Enum
  if (body.status !== undefined && !['available', 'pending', 'sold'].includes(body.status)) {
    errors.push({ field: 'status', message: "Invalid value" });
  }

  if (body.category) {
    if (typeof body.category !== 'object' || typeof body.category.name !== 'string') {
      errors.push({ field: 'category', message: 'Category.name required if category set' });
    }
    // min/max
    if (body.category.name && body.category.name.length > 50) {
      errors.push({ field: 'category.name', message: 'Max length 50' });
    }
  }

  if (body.tags) {
    if (!Array.isArray(body.tags)) errors.push({ field: 'tags', message: 'Must be an array' });
    else {
      for (let i = 0; i < body.tags.length; i++) {
        if (typeof body.tags[i].name !== 'string' || body.tags[i].name.length < 1) errors.push({ field: `tags[${i}].name`, message: 'Tag name required' });
        if (body.tags[i].name && body.tags[i].name.length > 30) errors.push({ field: `tags[${i}].name`, message: 'Max length 30' });
      }
    }
  }
  // Strict field check
  const allowed = ['name', 'category', 'photoUrls', 'tags', 'status'];
  for (const key in body) {
    if (!allowed.includes(key)) {
      errors.push({ field: key, message: 'Unexpected field' });
    }
  }
  // Security validation
  checkTextFields(body, {
    name: {},
    category: { properties: { name: {} } },
    tags: { items: { properties: { name: {} } } },
    photoUrls: {},
    status: {}
  }, '', errors);
  if (errors.length === 0) return null;
  return { code: 422, message: 'Validation failed', errors };
}

function validatePet(body) {
  // All "NewPet" fields + id (integer, required)
  if (typeof body.id !== 'number' || !Number.isInteger(body.id) || body.id < 1) {
    return { code: 400, message: 'Invalid ID supplied' };
  }
  // Validate rest as NewPet
  const err = validateNewPet(body);
  if (!err) return null;
  return err;
}

function validateUser(body, requireAll = false) {
  const errors = [];
  // Required fields
  if (!body.username || typeof body.username !== 'string' || body.username.length < 3 || body.username.length > 50) {
    errors.push({ field: 'username', message: 'Username 3-50 chars required' });
  }
  if (!body.password || typeof body.password !== 'string' || body.password.length < 6) {
    errors.push({ field: 'password', message: 'Password min length 6' });
  }
  // Optionals
  if (body.firstName && body.firstName.length > 50) errors.push({ field: 'firstName', message: 'Max length 50' });
  if (body.lastName && body.lastName.length > 50) errors.push({ field: 'lastName', message: 'Max length 50' });
  if (body.email && !/^[^@]+@[^@]+\.[^@]+$/.test(body.email)) errors.push({ field: 'email', message: 'Invalid email' });
  // Strict fields
  const allowed = ['id', 'username', 'firstName', 'lastName', 'email', 'password', 'phone', 'userStatus'];
  for (const key in body) {
    if (!allowed.includes(key)) {
      errors.push({ field: key, message: 'Unexpected field' });
    }
  }
  // Security validation
  checkTextFields(body, {
    username: {},
    firstName: {},
    lastName: {},
    email: {},
    password: {},
    phone: {},
  }, '', errors);
  if (errors.length === 0) return null;
  return { code: 422, message: 'Validation failed', errors };
}

function validateLoginQuery(q) {
  const errors = [];
  if (!q.username || typeof q.username !== 'string' || q.username.length < 3 || q.username.length > 50) {
    errors.push({ field: 'username', message: 'Username 3-50 chars required' });
  }
  if (!q.password || typeof q.password !== 'string' || q.password.length < 6) {
    errors.push({ field: 'password', message: 'Password min length 6' });
  }
  // Security
  checkTextFields(q, { username: {}, password: {} }, '', errors);

  if (errors.length === 0) return null;
  return { code: 422, message: 'Validation failed', errors };
}

// ----------- CORS and Middleware -----------
app.use(cors());
app.use(bodyParser.json({ limit: '20kb' }));

// Error handler for malformed JSON
app.use(function (err, req, res, next) {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ code: 400, message: 'Malformed JSON' });
  }
  next(err);
});

// Enable logging unless mute
if (!IS_TEST_ENV && !process.env.QA_MOCK_DISABLE_LOG) app.use(morgan('dev'));

// ----------- Mock Endpoints -----------
// List all endpoints for startup
const allRoutes = [];

// Add OPTIONS automatic support
app.options('/*', (req, res) => {
  res.header('access-control-allow-origin', '*');
  res.header('access-control-allow-methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.header('access-control-allow-headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, api_key, x-api-key');
  res.sendStatus(204);
});

// /v1/pets (GET)
app.get(`${BASE_PATH}/pets`, rateLimitMiddleware('/pets'), requireAuthPet, (req, res) => {
  // Filtering
  let results = [...pets];
  const { limit, status, category } = req.query;

  if (status && ['available', 'pending', 'sold'].includes(status)) {
    results = results.filter(p => p.status === status);
  } else if (status) {
    return res.status(400).json({ code: 400, message: 'Invalid status filter' });
  }
  if (category && typeof category === 'string') {
    results = results.filter(p => p.category && p.category.name === category);
  }

  let list = results;
  let max = 20;
  if (limit !== undefined) {
    const lim = Number(limit);
    if (!Number.isInteger(lim) || lim < 1 || lim > 100) {
      return res.status(400).json({ code: 400, message: 'Invalid limit' });
    }
    list = results.slice(0, lim);
    max = lim;
  } else {
    list = results.slice(0, 20);
  }
  res.set('X-Total-Count', String(results.length));
  // ETag caching: simple hash
  const etag = '"' + crypto.createHash('sha1').update(JSON.stringify(list)).digest('hex') + '"';
  res.set('ETag', etag);

  if (req.header('If-None-Match') === etag) {
    res.status(304).end();
    return;
  }
  res.status(200).json(list.map(o => {
    // omit sensitive data (none present)
    return o;
  }));
});
allRoutes.push('GET /v1/pets');

// /v1/pets (POST)
app.post(`${BASE_PATH}/pets`, requireAuthPet, (req, res) => {
  if (req.get('Content-Type') && !req.get('Content-Type').match(/application\/json/)) {
    return res.status(415).json({ code: 415, message: 'Unsupported content type' });
  }
  if (req.get('X-Trigger-Error') === 'true') {
    return res.status(500).json({ code: 500, message: 'Internal server error' });
  }
  const err = validateNewPet(req.body);
  if (err) return res.status(422).json(err);

  const pet = Object.assign({}, req.body, {
    id: nextPetId++,
  });
  pets.push(pet);
  res.status(201).json(pet);
});
allRoutes.push('POST /v1/pets');

// /v1/pets/{petId} (GET)
app.get(`${BASE_PATH}/pets/:petId`, requireAuthPet, (req, res) => {
  const petId = Number(req.params.petId);
  if (isNaN(petId) || petId < 1) {
    return res.status(400).json({ code: 400, message: 'Invalid ID supplied' });
  }
  const pet = pets.find(p => p.id === petId);
  if (!pet) return res.status(404).json({ code: 404, message: 'Pet not found' });
  res.status(200).json(pet);
});
allRoutes.push('GET /v1/pets/{petId}');

// /v1/pets/{petId} (PUT)
app.put(`${BASE_PATH}/pets/:petId`, requireAuthPet, (req, res) => {
  if (req.get('Content-Type') && !req.get('Content-Type').match(/application\/json/)) {
    return res.status(415).json({ code: 415, message: 'Unsupported content type' });
  }
  const petId = Number(req.params.petId);
  if (isNaN(petId) || petId < 1) {
    return res.status(400).json({ code: 400, message: 'Invalid ID supplied' });
  }
  const idx = pets.findIndex(p => p.id === petId);
  if (idx < 0) return res.status(404).json({ code: 404, message: 'Pet not found' });

  const body = req.body;
  if (body.id !== petId) return res.status(400).json({ code: 400, message: 'ID mismatch' });
  const err = validatePet(body);
  if (err) return res.status(422).json(err);

  pets[idx] = { ...body };
  res.status(200).json(pets[idx]);
});
allRoutes.push('PUT /v1/pets/{petId}');

// /v1/pets/{petId} (DELETE)
app.delete(`${BASE_PATH}/pets/:petId`, requireAuthPet, (req, res) => {
  const petId = Number(req.params.petId);
  if (isNaN(petId) || petId < 1) {
    return res.status(400).json({ code: 400, message: 'Invalid pet ID' });
  }
  const idx = pets.findIndex(p => p.id === petId);
  if (idx < 0) return res.status(404).json({ code: 404, message: 'Pet not found' });

  pets.splice(idx, 1);
  res.status(204).end();
});
allRoutes.push('DELETE /v1/pets/{petId}');

// /v1/pets: 405 for non-defined methods
const petMethods = ['get', 'post'];
app.all(`${BASE_PATH}/pets`, (req, res, next) => {
  if (!petMethods.includes(req.method.toLowerCase())) {
    return res.status(405).json({ code: 405, message: 'Method Not Allowed' });
  }
  next();
});
// /v1/pets/{petId}: 405 for non-defined methods
const petIdMethods = ['get', 'put', 'delete'];
app.all(`${BASE_PATH}/pets/:petId`, (req, res, next) => {
  if (!petIdMethods.includes(req.method.toLowerCase())) {
    return res.status(405).json({ code: 405, message: 'Method Not Allowed' });
  }
  next();
});

// /v1/users (POST)
app.post(`${BASE_PATH}/users`, (req, res) => {
  if (!req.get('Content-Type') || !req.get('Content-Type').match(/application\/json/)) {
    return res.status(415).json({ code: 415, message: 'Unsupported content type' });
  }
  const err = validateUser(req.body, true);
  if (err) return res.status(422).json(err);

  const user = Object.assign({}, req.body, {
    id: nextUserId++,
    password: req.body.password // Store for test login
  });
  users.push(user);
  const respUser = { ...user };
  // Strip password for response
  delete respUser.password;
  res.status(201).json(respUser);
});
allRoutes.push('POST /v1/users');
// /v1/users: 405 for others
app.all(`${BASE_PATH}/users`, (req, res, next) => {
  if (req.method.toLowerCase() !== 'post') {
    return res.status(405).json({ code: 405, message: 'Method Not Allowed' });
  }
  next();
});

// /v1/users/login (GET)
app.get(`${BASE_PATH}/users/login`, (req, res) => {
  const err = validateLoginQuery(req.query);
  if (err) return res.status(422).json(err);

  const { username, password } = req.query;
  const found = users.find(
    u => u.username === username && u.password === password
  );
  if (!found) return res.status(400).json({ code: 400, message: 'Invalid username/password' });

  // Generate auth token, expires in 1h
  const token = generateToken();
  const expires = new Date(Date.now() + 60 * 60 * 1000);
  sessions[token] = { username, expires: expires.toISOString() };
  res.set('X-Rate-Limit', '1000');
  res.set('X-Expires-After', expires.toISOString());
  res.status(200).json({
    token,
    expiresAt: expires.toISOString()
  });
});
allRoutes.push('GET /v1/users/login');
app.head(`${BASE_PATH}/users/login`, (req, res) => {
  res.status(405).json({ code: 405, message: 'Method Not Allowed' });
});
app.all(`${BASE_PATH}/users/login`, (req, res, next) => {
  if (!['get', 'head'].includes(req.method.toLowerCase())) {
    return res.status(405).json({ code: 405, message: 'Method Not Allowed' });
  }
  next();
});

// Catch-all Content-Type error for main endpoints
app.use((req, res, next) => {
  // Only catch for unused supported endpoints/paths
  if (req.path.startsWith(BASE_PATH)) {
    return res.status(404).json({ code: 404, message: 'Not Found' });
  }
  next();
});

// ----------- Startup Logging -----------
app.listen(PORT, () => {
  console.log(`\n🦄 Pet Store MOCK server running on: http://localhost:${PORT}${BASE_PATH}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}  |  Rate limiting: ${ENABLE_RATE_LIMIT ? 'ENABLED' : 'DISABLED'} (max ${RATE_LIMIT_MAX})`);
  console.log(`API key: ${API_KEY_DEFAULT}`);
  console.log('Available endpoints:\n  ' + allRoutes.join('\n  '));
});

// ----------- Error-handling Middleware -----------
app.use(function (err, req, res, next) {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ code: 400, message: 'Malformed JSON' });
  }
  res.status(500).json({ code: 500, message: 'Internal server error' });
});