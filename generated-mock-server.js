const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const crypto = require('crypto');

const PORT = process.env.MOCK_PORT || 3001;
const BASE_PATH = '/v1';
const API_KEY_DEFAULT = 'test-api-key';
const IS_TEST_ENV = process.env.NODE_ENV === 'test';
const ENABLE_RATE_LIMIT = process.env.ENABLE_RATE_LIMIT === 'true';
const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX || (IS_TEST_ENV ? 10000 : 20));
const PETS_ETAG = '"mockpets-etag"';

const app = express();
// -- CORS
app.use(cors({
  origin: '*',
  credentials: false,
  exposedHeaders: ['X-Total-Count', 'ETag', 'Last-Modified', 'X-Rate-Limit', 'X-Expires-After']
}));
app.options('*', cors());

// -- Body parser with large limit for tests
app.use(bodyParser.json({ limit: '2mb', strict: true }));

// -- Malformed JSON error handler (OpenAPI critical requirement)
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ code: 400, message: 'Malformed JSON' });
  }
  next();
});

//-----------------------------------------------------
// Storage
//-----------------------------------------------------
let pets = [];
let petIdSequence = 0;

let users = [];
let userIdSequence = 0;

const tokens = {}; // { username: { token, expiresAt } }

//-----------------------------------------------------
// Validation Functions
//-----------------------------------------------------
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

function error(code, message, details) {
  return { code, message, details };
}

function validationError(errors) {
  return { code: 422, message: 'Validation failed', errors };
}

function strictlyValidatePet(obj, isNew) {
  let errors = [];
  let allowedKeys = isNew
    ? ['name', 'category', 'photoUrls', 'tags', 'status']
    : ['id', 'name', 'category', 'photoUrls', 'tags', 'status'];
  // Only allowed properties
  Object.keys(obj).forEach(key => {
    if (!allowedKeys.includes(key)) {
      errors.push({ field: key, message: 'Field not allowed by schema' });
    }
  });

  // Required fields
  let required = isNew
    ? ['name', 'photoUrls']
    : ['name', 'photoUrls'];
  required.forEach(field => {
    if ((obj[field] === undefined || obj[field] === null) || (Array.isArray(obj[field]) && obj[field].length === 0)) {
      errors.push({ field, message: `${field} is required` });
    }
  });

  // Types / Length / Enum
  // name
  if (typeof obj.name !== 'string' || obj.name.length < 1 || obj.name.length > 100) {
    errors.push({ field: 'name', message: 'Name must be string 1-100 chars' });
  }
  if (containsDangerousPatterns(obj.name)) {
    errors.push({ field: 'name', message: 'Dangerous input detected' });
  }
  // category
  if (obj.category) {
    if (
      typeof obj.category !== 'object' ||
      typeof obj.category.name !== 'string' ||
      obj.category.name.length < 1 ||
      obj.category.name.length > 50 ||
      (obj.category.id !== undefined && typeof obj.category.id !== 'number')
    ) {
      errors.push({ field: 'category', message: 'Category invalid' });
    }
    if (containsDangerousPatterns(obj.category.name)) {
      errors.push({ field: 'category', message: 'Dangerous input detected' });
    }
  }
  // photoUrls
  if (!Array.isArray(obj.photoUrls) || obj.photoUrls.length === 0) {
    errors.push({ field: 'photoUrls', message: 'At least one photo URL required' });
  } else if (
    obj.photoUrls.some(u => typeof u !== 'string' || !/^https?:\/\/.+/.test(u) || u.length < 10 || u.length > 200)
  ) {
    errors.push({ field: 'photoUrls', message: 'All photoUrls must be valid URIs' });
  }
  // tags
  if (obj.tags !== undefined && obj.tags !== null) {
    if (!Array.isArray(obj.tags)) {
      errors.push({ field: 'tags', message: 'Tags must be array' });
    } else {
      for (const tag of obj.tags) {
        if (
          typeof tag !== 'object' ||
          typeof tag.name !== 'string' ||
          tag.name.length < 1 ||
          tag.name.length > 30 ||
          (tag.id !== undefined && typeof tag.id !== 'number')
        ) {
          errors.push({ field: 'tags', message: 'Tags invalid' });
        }
        if (containsDangerousPatterns(tag.name)) {
          errors.push({ field: 'tags', message: 'Dangerous input detected' });
        }
      }
    }
  }
  // status
  if (obj.status !== undefined) {
    if (!['available', 'pending', 'sold'].includes(obj.status)) {
      errors.push({ field: 'status', message: 'Invalid status value' });
    }
  }

  // Body size
  if (JSON.stringify(obj).length > 8192) {
    errors.push({ field: '_body', message: 'Payload too large' });
  }

  return errors;
}

function strictlyValidateUser(obj) {
  let errors = [];
  let allowedKeys = [
    'id',
    'username',
    'firstName',
    'lastName',
    'email',
    'password',
    'phone',
    'userStatus',
  ];
  Object.keys(obj).forEach(key => {
    if (!allowedKeys.includes(key)) {
      errors.push({ field: key, message: 'Field not allowed by schema' });
    }
  });
  // Required fields
  if (!obj.username || typeof obj.username !== 'string' || obj.username.length < 3 || obj.username.length > 50) {
    errors.push({ field: 'username', message: 'Username must be string 3-50 chars' });
  }
  if (!obj.password || typeof obj.password !== 'string' || obj.password.length < 6) {
    errors.push({ field: 'password', message: 'Password is required and must be min 6 chars' });
  }
  // XSS/SQL injection
  ['username', 'firstName', 'lastName', 'email', 'password', 'phone'].forEach(field => {
    if (obj[field] && containsDangerousPatterns(obj[field])) {
      errors.push({ field, message: 'Dangerous input detected' });
    }
  });
  // Email format
  if (obj.email && !/^.+@.+\..+$/.test(obj.email)) {
    errors.push({ field: 'email', message: 'Invalid email format' });
  }
  // userStatus
  if (obj.userStatus !== undefined && ![0,1,2].includes(obj.userStatus)) {
    errors.push({ field: 'userStatus', message: 'Invalid userStatus value' });
  }
  if (JSON.stringify(obj).length > 8192) {
    errors.push({ field: '_body', message: 'Payload too large' });
  }
  return errors;
}

function strictlyValidateLogin(qp) {
  let errors = [];
  if (
    !qp.username ||
    typeof qp.username !== 'string' ||
    qp.username.length < 3 ||
    qp.username.length > 50
  ) {
    errors.push({ field: 'username', message: 'Username must be string 3-50 chars' });
  }
  if (!qp.password || typeof qp.password !== 'string' || qp.password.length < 6) {
    errors.push({ field: 'password', message: 'Password must be min 6 chars' });
  }
  if (containsDangerousPatterns(qp.username)) {
    errors.push({ field: 'username', message: 'Dangerous input detected' });
  }
  if (containsDangerousPatterns(qp.password)) {
    errors.push({ field: 'password', message: 'Dangerous input detected' });
  }
  if (JSON.stringify(qp).length > 512 || (qp.username && qp.username.length > 200)) {
    errors.push({ field: '_body', message: 'Payload too large' });
  }
  return errors;
}

//-----------------------------------------------------
// AUTH Middleware - APIs that require auth (api_key + Bearer)
//-----------------------------------------------------
function requireAuth(apiScopes) {
  return (req, res, next) => {
    // Accept either: api_key header or Authorization Bearer token
    const apiKey = req.headers['api_key'];
    const authHeader = req.headers['authorization'];
    const bearerMatch = authHeader && authHeader.match(/^Bearer (.+)$/);

    // Implement logic: BOTH api_key AND Bearer for protected endpoints
    if (!apiKey || !authHeader || !bearerMatch) {
      return res
        .status(401)
        .json(error(401, 'Authentication required'));
    }

    if (apiKey !== API_KEY_DEFAULT) {
      return res
        .status(401)
        .json(error(401, 'Invalid API key'));
    }
    const token = bearerMatch[1];
    if (token === 'expired-token') {
      return res
        .status(401)
        .json(error(401, 'Token expired'));
    }
    // Accept ACCESS_TOKEN or dynamically generated tokens from login
    if (
      token !== process.env.ACCESS_TOKEN &&
      token !== 'fake-token' &&
      !Object.values(tokens).some(t => t.token === token)
    ) {
      return res
        .status(401)
        .json(error(401, 'Invalid token'));
    }
    next();
  };
}

//-----------------------------------------------------
// Rate Limiter (per endpoint, off during test mode)
//-----------------------------------------------------
let getPetsRequestCount = 0;
function rateLimitMiddleware(req, res, next) {
  if (!ENABLE_RATE_LIMIT || IS_TEST_ENV) return next();
  getPetsRequestCount++;
  if (getPetsRequestCount > RATE_LIMIT_MAX) {
    return res.status(429).json(error(429, 'Too Many Requests'));
  }
  next();
}

// Reset counters every hour (basic simulation)
setInterval(() => {
  getPetsRequestCount = 0;
}, 3600000);

//-----------------------------------------------------
// Endpoint Implementation
//-----------------------------------------------------

app.get(`${BASE_PATH}/pets`, rateLimitMiddleware, (req, res) => {
  // Support ?limit, ?status, ?category
  let { limit, status, category } = req.query;
  let data = pets.slice();
  if (status) {
    data = data.filter(pet => pet.status === status);
  }
  if (category) {
    data = data.filter(
      pet =>
        pet.category &&
        typeof pet.category.name === 'string' &&
        pet.category.name === category
    );
  }
  let totalCount = data.length;
  if (limit !== undefined) {
    limit = Number(limit);
    if (
      isNaN(limit) ||
      limit < 1 ||
      limit > 100
    ) {
      return res.status(400).json(error(400, 'Invalid limit parameter'));
    }
    data = data.slice(0, limit);
  }
  // ETag/If-None-Match
  const etag = PETS_ETAG;
  const lastModified = new Date(Date.now() - 2000).toUTCString();
  if (req.headers['if-none-match'] === etag) {
    return res.status(304).end();
  }
  if (req.headers['if-modified-since'] && new Date(req.headers['if-modified-since']) >= new Date(lastModified)) {
    return res.status(304).end();
  }
  res.set('X-Total-Count', String(totalCount));
  res.set('ETag', etag);
  res.set('Last-Modified', lastModified);
  res.json(data);
});

app.head(`${BASE_PATH}/pets`, (req, res) => {
  res.status(405).json(error(405, 'Method Not Allowed'));
});
app.patch(`${BASE_PATH}/pets`, (req, res) => {
  res.status(405).json(error(405, 'Method Not Allowed'));
});

app.post(`${BASE_PATH}/pets`, requireAuth(['write:pets', 'read:pets']), (req, res) => {
  if (req.headers['content-type'] !== 'application/json' && req.headers['content-type'] !== 'application/xml') {
    return res.status(415).json(error(415, 'Unsupported Content-Type'));
  }
  if (
    !req.body ||
    typeof req.body !== 'object'
  ) {
    return res.status(400).json(error(400, 'Invalid or missing request body'));
  }

  // Special trigger for 500 error for testing
  if (req.body.name === '__server_error__') {
    return res.status(500).json(error(500, 'Internal server error'));
  }

  const validationErrors = strictlyValidatePet(req.body, true);
  if (validationErrors.length > 0) {
    return res.status(422).json(validationError(validationErrors));
  }

  petIdSequence++;
  const newPet = {
    id: petIdSequence,
    ...req.body
  };
  pets.push(newPet);
  res.status(201).json(newPet);
});

app.get(`${BASE_PATH}/pets/:petId`, (req, res) => {
  const { petId } = req.params;
  const pidNum = Number(petId);
  if (isNaN(pidNum) || pidNum < 1) return res.status(400).json(error(400, 'Invalid ID'));
  const pet = pets.find(p => p.id === pidNum);
  if (!pet) return res.status(404).json(error(404, 'Pet not found'));
  res.json(pet);
});

app.head(`${BASE_PATH}/pets/:petId`, (req, res) => {
  res.status(405).json(error(405, 'Method Not Allowed'));
});
app.patch(`${BASE_PATH}/pets/:petId`, (req, res) => {
  res.status(405).json(error(405, 'Method Not Allowed'));
});

app.put(`${BASE_PATH}/pets/:petId`, requireAuth(['write:pets', 'read:pets']), (req, res) => {
  const { petId } = req.params;
  const pidNum = Number(petId);
  if (isNaN(pidNum) || pidNum < 1) return res.status(400).json(error(400, 'Invalid ID'));
  const i = pets.findIndex(p => p.id === pidNum);
  if (i === -1) return res.status(404).json(error(404, 'Pet not found'));

  if (
    !req.body ||
    typeof req.body !== 'object'
  ) {
    return res.status(400).json(error(400, 'Missing request body'));
  }
  // Validation
  const validationErrors = strictlyValidatePet(req.body, false);
  if (validationErrors.length > 0) {
    return res.status(422).json(validationError(validationErrors));
  }
  // Overwrite
  pets[i] = {
    ...pets[i],
    ...req.body,
    id: pidNum
  };
  res.json(pets[i]);
});

app.delete(`${BASE_PATH}/pets/:petId`, requireAuth(['write:pets']), (req, res) => {
  const { petId } = req.params;
  const pidNum = Number(petId);
  if (isNaN(pidNum) || pidNum < 1) return res.status(400).json(error(400, 'Invalid pet ID'));
  const i = pets.findIndex(p => p.id === pidNum);
  if (i === -1) return res.status(404).json(error(404, 'Pet not found'));
  pets.splice(i, 1);
  res.status(204).end();
});

// /pets/{petId}: PATCH and HEAD handled above

//-----------------------------------------------------
// USERS ENDPOINTS
//-----------------------------------------------------

app.post(`${BASE_PATH}/users`, (req, res) => {
  if (req.headers['content-type'] !== 'application/json') {
    return res.status(415).json(error(415, 'Unsupported Content-Type'));
  }
  if (!req.body || typeof req.body !== 'object') {
    return res.status(400).json(error(400, 'Missing or invalid request body'));
  }
  const validationErrors = strictlyValidateUser(req.body);
  if (validationErrors.length > 0) {
    return res.status(422).json(validationError(validationErrors));
  }
  userIdSequence++;
  const newUser = { ...req.body, id: userIdSequence };
  users.push(newUser);
  res.status(201).json(newUser);
});

app.head(`${BASE_PATH}/users`, (req, res) => {
  res.status(405).json(error(405, 'Method Not Allowed'));
});
app.patch(`${BASE_PATH}/users`, (req, res) => {
  res.status(405).json(error(405, 'Method Not Allowed'));
});

//-----------------------------------------------------
// USERS LOGIN ENDPOINT
//-----------------------------------------------------
app.get(`${BASE_PATH}/users/login`, (req, res) => {
  // Query: username, password
  const qp = req.query;
  const validationErrors = strictlyValidateLogin(qp);
  if (validationErrors.length > 0) {
    return res.status(400).json(error(400, 'Invalid username/password'));
  }
  const user = users.find(u => u.username === qp.username);
  if (!user || user.password !== qp.password) {
    return res.status(400).json(error(400, 'Invalid username/password'));
  }
  // Simulate session token
  const token = 'tok_' + crypto.randomBytes(18).toString('hex');
  // Token expiry: 2027
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  tokens[user.username] = { token, expiresAt };
  res.set('X-Rate-Limit', '500');
  res.set('X-Expires-After', expiresAt);
  res.json({ token, expiresAt });
});

app.head(`${BASE_PATH}/users/login`, (req, res) => {
  res.status(405).json(error(405, 'Method Not Allowed'));
});
app.patch(`${BASE_PATH}/users/login`, (req, res) => {
  res.status(405).json(error(405, 'Method Not Allowed'));
});

//-----------------------------------------------------
// Error: unsupported method fallback for any known endpoint
//-----------------------------------------------------
function unsupportedMethodHandler(req, res) {
  res.status(405).json(error(405, 'Method Not Allowed'));
}

[
  [`${BASE_PATH}/pets`, ['head', 'patch']],
  [`${BASE_PATH}/pets/:petId`, ['head', 'patch']],
  [`${BASE_PATH}/users`, ['head', 'patch']],
  [`${BASE_PATH}/users/login`, ['head', 'patch']]
].forEach(([route, methods]) => {
  methods.forEach(method => {
    app[method](route, unsupportedMethodHandler);
  });
});

//-----------------------------------------------------
// Error Middleware
//-----------------------------------------------------
app.use((req, res) => {
  // catch-all 404
  res.status(404).json(error(404, 'Not Found'));
});

//-----------------------------------------------------
// Startup Logging
//-----------------------------------------------------
function logStartup() {
  console.log(`\n--- Pet Store Mock Server ---`);
  console.log(`Listening on: http://localhost:${PORT}${BASE_PATH}`);
  console.log(`Test Mode: ${IS_TEST_ENV}`);
  console.log(`API Key: "${API_KEY_DEFAULT}"`);
  console.log(`Rate Limits enabled: ${ENABLE_RATE_LIMIT} (max: ${RATE_LIMIT_MAX})`);
  console.log(`Available endpoints:`);
  [
    'GET     /v1/pets',
    'POST    /v1/pets',
    'GET     /v1/pets/{petId}',
    'PUT     /v1/pets/{petId}',
    'DELETE  /v1/pets/{petId}',
    'POST    /v1/users',
    'GET     /v1/users/login'
  ].forEach(ep => console.log(`  - ${ep}`));
}

// Log each incoming request (minimal)
app.use((req, res, next) => {
  if (!IS_TEST_ENV) {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  }
  next();
});

//-----------------------------------------------------
// Start Server
//-----------------------------------------------------
app.listen(PORT, () => logStartup());