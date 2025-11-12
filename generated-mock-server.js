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

// In-memory storage
let pets = [];
let users = [];
let petIdCounter = 1;
let userIdCounter = 1;

const orderCount = {}; // not implemented; kept for state simulation

const app = express();
app.use(cors({
  origin: '*',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS']
}));
app.use((req, res, next) => {
  res.set('X-Server', 'api-mock-server.js');
  next();
});
app.use((req, res, next) => {
  req._startTime = Date.now();
  next();
});
app.use(bodyParser.json({ limit: '500kb' }));

// Error handler for malformed JSON
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ code: 400, message: 'Malformed JSON' });
  }
  next();
});

// Helper: Strict schema descriptions
const petAllowedFields = ['id','name','category','photoUrls','tags','status'];
const newPetAllowedFields = ['name','category','photoUrls','tags','status'];
const categoryAllowedFields = ['id','name'];
const tagAllowedFields = ['id','name'];
const userAllowedFields = ['id','username','firstName','lastName','email','password','phone','userStatus'];

// Helper: security validation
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
function validateTextFields(obj, allowedFields, path=[]) {
  const errors = [];
  if (!obj) return errors;
  for (const field of allowedFields) {
    if (obj[field] && typeof obj[field] === 'string') {
      if (containsDangerousPatterns(obj[field])) {
        errors.push({
          field: path.concat([field]).join('.'),
          message: 'Dangerous input detected'
        });
      }
    }
  }
  // Nested Category
  if (obj.category && typeof obj.category === 'object') {
    if ('name' in obj.category && typeof obj.category.name === 'string') {
      if (containsDangerousPatterns(obj.category.name)) {
        errors.push({
          field: path.concat(['category','name']).join('.'),
          message: 'Dangerous input detected in category.name'
        });
      }
    }
  }
  // Nested tags
  if (Array.isArray(obj.tags)) {
    obj.tags.forEach((tag, idx) => {
      if (tag.name && containsDangerousPatterns(tag.name)) {
        errors.push({
          field: path.concat(['tags',idx,'name']).join('.'),
          message: 'Dangerous input detected in tag.name'
        });
      }
    });
  }
  return errors;
}
function validateUserInput(obj) {
  const errors = [];
  ['username','firstName','lastName','email','phone','password'].forEach(f => {
    if (obj[f] && containsDangerousPatterns(obj[f])) {
      errors.push({ field: f, message: 'Dangerous input detected' });
    }
  });
  return errors;
}
// Helper: Strict field validation
function strictFieldValidation(obj, allowedFields) {
  const errors = [];
  for (const key of Object.keys(obj)) {
    if (!allowedFields.includes(key)) {
      errors.push({ field: key, message: 'Unexpected field' });
    }
  }
  return errors;
}
function validateEnum(obj, key, allowed) {
  if (key in obj && !allowed.includes(obj[key])) {
    return [{ field: key, message: `Invalid value: ${obj[key]}` }];
  }
  return [];
}
function validateRequired(obj, required) {
  const errors = [];
  for (const field of required) {
    if ((!obj[field] && obj[field] !== 0) || obj[field] === '') {
      errors.push({ field, message: `${field} is required` });
    }
    // Special nested validations
    if (field === 'photoUrls' && (!Array.isArray(obj.photoUrls) || obj.photoUrls.length === 0)) {
      errors.push({ field: 'photoUrls', message: 'At least one photo URL is required' });
    }
  }
  return errors;
}
function validateDataTypes(obj, schemaFields) {
  const errors = [];
  for (const key of Object.keys(obj)) {
    const check = schemaFields[key];
    if (!check) continue;
    const value = obj[key];
    if (check.type === 'string' && typeof value !== 'string') {
      errors.push({ field: key, message: 'Must be a string' });
    }
    if (check.type === 'integer' && typeof value !== 'number') {
      errors.push({ field: key, message: 'Must be an integer' });
    }
    if (check.type === 'array' && !Array.isArray(value)) {
      errors.push({ field: key, message: 'Must be an array' });
    }
    if (check.format === 'email') {
      const isValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
      if (!isValid) errors.push({ field: key, message: 'Invalid email format' });
    }
  }
  return errors;
}
// Authentication checking
function checkAuth(req, requiredScopes) {
  const apiKey = req.get('api_key');
  const auth = req.get('Authorization');
  let isApiKeyValid = apiKey && apiKey === API_KEY_DEFAULT;
  let isOAuthValid = auth && /^Bearer /.test(auth) && auth !== 'Bearer wrong-token' && auth !== 'Bearer expired-token';

  // For endpoints with both required, must provide one
  if (requiredScopes && requiredScopes.length) {
    if (!isApiKeyValid && !isOAuthValid) {
      return { valid: false, code: 401, message: 'Missing API key or token' };
    }
  } else {
    // For endpoints with only OAuth
    if (!isOAuthValid) {
      return { valid: false, code: 401, message: 'Missing Bearer token' };
    }
  }
  return { valid: true };
}
// Rate limiting per-route
let requestCounts = {};
function rateLimitMiddleware(req, res, next) {
  if (!ENABLE_RATE_LIMIT || IS_TEST_ENV) return next();
  const key = req.path;
  requestCounts[key] = requestCounts[key] || 0;
  requestCounts[key]++;
  if (requestCounts[key] > RATE_LIMIT_MAX) {
    return res.status(429).json({ code: 429, message: 'Too Many Requests' });
  }
  next();
}
// Response time header
app.use((req,res,next)=>{
  const _send = res.send;
  res.send = function (...args) {
    const ms = Date.now()-req._startTime;
    res.set('X-Response-Time', ms.toString());
    return _send.apply(res, args);
  };
  next();
});

// Utility: ETag header for /pets GET
function computeETag(data) {
  return crypto.createHash('md5').update(JSON.stringify(data)).digest('hex');
}

// Startup logging
function listEndpoints() {
  return [
    'GET    /v1/pets',
    'POST   /v1/pets',
    'GET    /v1/pets/:petId',
    'PUT    /v1/pets/:petId',
    'DELETE /v1/pets/:petId',
    'POST   /v1/users',
    'GET    /v1/users/login'
  ];
}
console.log('========== Pet Store Mock Server ==========');
console.log(`Listening on port ${PORT}, base path: ${BASE_PATH}`);
console.log(`Environment: ${IS_TEST_ENV ? 'TEST' : process.env.NODE_ENV || 'development'}`);
console.log(`API Key default: ${API_KEY_DEFAULT}`);
console.log(`Rate limiting: ${ENABLE_RATE_LIMIT ? 'ENABLED' : 'DISABLED'}, max: ${RATE_LIMIT_MAX}`);
console.log('Exposed endpoints:\n' + listEndpoints().map(x=>`  ${x}`).join('\n'));
console.log('===========================================');

// ========== Endpoint definitions ==========

// OPTIONS handler for CORS
app.options(`${BASE_PATH}/pets`, (req, res) => {
  res.set({
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Origin, X-Requested-With, Content-Type, Accept, api_key, Authorization'
  });
  res.sendStatus(200);
});

// GET /pets
app.get(`${BASE_PATH}/pets`, rateLimitMiddleware, (req, res) => {
  // Auth: required
  const authCheck = checkAuth(req, ['write:pets','read:pets']);
  if (!authCheck.valid) return res.status(authCheck.code).json({ code: authCheck.code, message: authCheck.message });

  let result = pets.slice(0);

  // Filtering
  let { limit=20, status, category } = req.query;
  if (limit) {
    limit = parseInt(limit, 10);
    if (isNaN(limit) || limit < 1 || limit > 100) {
      return res.status(400).json({ code: 400, message: 'Invalid limit' });
    }
  }
  if (status && !['available','pending','sold'].includes(status)) {
    return res.status(400).json({ code: 400, message: 'Invalid status filter' });
  }
  if (category) {
    result = result.filter(p=>p.category && p.category.name===category);
  }
  if (status) {
    result = result.filter(p=>p.status === status);
  }
  result = result.slice(0, limit);
  res.set('X-Total-Count', pets.length);
  // Caching: ETag/If-Modified-Since
  const etag = computeETag(result);
  res.set('ETag', etag);
  if (req.headers['if-none-match'] && req.headers['if-none-match'] === etag) {
    return res.sendStatus(304);
  }
  res.json(result);
});

// POST /pets
app.post(`${BASE_PATH}/pets`, rateLimitMiddleware, (req, res) => {
  // Auth
  const authCheck = checkAuth(req, ['write:pets','read:pets']);
  if (!authCheck.valid) return res.status(authCheck.code).json({ code: authCheck.code, message: authCheck.message });

  if (!req.is('application/json'))
    return res.status(415).json({ code: 415, message: 'Unsupported content type' });

  let newPet = req.body;
  // 1. Strict validation
  let errors = [];
  errors = errors.concat(strictFieldValidation(newPet, newPetAllowedFields));
  errors = errors.concat(validateRequired(newPet, ['name','photoUrls']));
  errors = errors.concat(validateEnum(newPet, 'status', ['available','pending','sold']));
  // Validate category subobject
  if ('category' in newPet && newPet.category) {
    errors = errors.concat(strictFieldValidation(newPet.category, categoryAllowedFields).map(e => ({...e, field: 'category.'+e.field})));
  }
  if ('tags' in newPet && Array.isArray(newPet.tags)) {
    newPet.tags.forEach((tag,i) => {
      errors = errors.concat(strictFieldValidation(tag, tagAllowedFields).map(e => ({...e, field: `tags.${i}.${e.field}` })));
    });
  }
  // 2. Data types
  errors = errors.concat(validateDataTypes(newPet, {
    name: { type: 'string' },
    photoUrls: { type: 'array' },
    status: { type: 'string' }
  }));
  // 3. Security validation
  errors = errors.concat(validateTextFields(newPet, newPetAllowedFields));

  // 4. Cross-field: status must be enum, name required, etc.
  // Handled above

  // 5. Reject dangerous input
  if (errors.length) {
    return res.status(422).json({
      code: 422,
      message: 'Validation failed',
      errors
    });
  }
  // 6. Assign id, store in memory
  const pet = Object.assign({}, newPet);
  pet.id = petIdCounter++;
  // Deep clone category/tags
  if (pet.category) pet.category = { ...pet.category };
  if (pet.tags) pet.tags = pet.tags.map(tag=>({ ...tag }));
  pets.push(pet);
  res.status(201).json(pet);
});

// GET /pets/:petId
app.get(`${BASE_PATH}/pets/:petId`, rateLimitMiddleware, (req, res) => {
  const authCheck = checkAuth(req, ['write:pets','read:pets']);
  if (!authCheck.valid) return res.status(authCheck.code).json({ code: authCheck.code, message: authCheck.message });
  const pid = Number(req.params.petId);
  if (!pid || pid < 1) return res.status(400).json({ code: 400, message: 'Invalid ID supplied' });
  const pet = pets.find(p=>p.id === pid);
  if (!pet) return res.status(404).json({ code: 404, message: 'Pet not found' });
  res.json(pet);
});

// PUT /pets/:petId
app.put(`${BASE_PATH}/pets/:petId`, rateLimitMiddleware, (req, res) => {
  const authCheck = checkAuth(req, ['write:pets','read:pets']);
  if (!authCheck.valid) return res.status(authCheck.code).json({ code: authCheck.code, message: authCheck.message });

  if (!req.is('application/json'))
    return res.status(415).json({ code: 415, message: 'Unsupported content type' });

  const pid = Number(req.params.petId);
  if (!pid || pid < 1) return res.status(400).json({ code: 400, message: 'Invalid ID supplied' });

  let update = req.body;
  // Strict field validation
  let errors = [];
  errors = errors.concat(strictFieldValidation(update, petAllowedFields));
  errors = errors.concat(validateRequired(update, ['name','photoUrls']));
  errors = errors.concat(validateEnum(update, 'status', ['available','pending','sold']));
  // Validate category subobject
  if ('category' in update && update.category) {
    errors = errors.concat(strictFieldValidation(update.category, categoryAllowedFields).map(e=>({ ...e, field: 'category.'+e.field })));
  }
  if ('tags' in update && Array.isArray(update.tags)) {
    update.tags.forEach((tag,i) => {
      errors = errors.concat(strictFieldValidation(tag, tagAllowedFields).map(e => ({...e, field: `tags.${i}.${e.field}` })));
    });
  }
  errors = errors.concat(validateDataTypes(update, {
    name: { type: 'string' },
    photoUrls: { type: 'array' },
    status: { type: 'string' }
  }));
  errors = errors.concat(validateTextFields(update, petAllowedFields));
  if (errors.length) {
    return res.status(422).json({
      code: 422,
      message: 'Validation failed',
      errors
    });
  }
  // Find pet
  const petidx = pets.findIndex(p=>p.id===pid);
  if (petidx < 0) return res.status(404).json({ code: 404, message: 'Pet not found' });
  pets[petidx] = { ...update, id: pid };
  res.json(pets[petidx]);
});

// DELETE /pets/:petId
app.delete(`${BASE_PATH}/pets/:petId`, rateLimitMiddleware, (req, res) => {
  const authCheck = checkAuth(req, ['write:pets']);
  if (!authCheck.valid) return res.status(authCheck.code).json({ code: authCheck.code, message: authCheck.message });

  const pid = Number(req.params.petId);
  if (!pid || pid < 1) return res.status(400).json({ code: 400, message: 'Invalid pet ID' });

  const idx = pets.findIndex(p=>p.id===pid);
  if (idx < 0) return res.status(404).json({ code: 404, message: 'Pet not found' });
  pets.splice(idx,1);
  res.status(204).end();
});

// Unsupported methods for /pets and /pets/:petId
const unsupported = ['patch','head'];
for (const m of unsupported) {
  app[m](`${BASE_PATH}/pets`, (req,res)=>res.status(405).json({ code: 405, message: 'Method Not Allowed' }));
  app[m](`${BASE_PATH}/pets/:petId`, (req,res)=>res.status(405).json({ code: 405, message: 'Method Not Allowed' }));
}

// ========== /users endpoints ==========
app.post(`${BASE_PATH}/users`, rateLimitMiddleware, (req, res) => {
  if (!req.is('application/json'))
    return res.status(415).json({ code: 415, message: 'Unsupported content type' });
  let user = req.body;
  let errors = [];
  errors = errors.concat(strictFieldValidation(user, userAllowedFields));
  // Validate required
  errors = errors.concat(validateRequired(user, ['username','email','password']));
  // Validate data types
  errors = errors.concat(validateDataTypes(user, {
    username: { type: 'string' },
    firstName: { type: 'string' },
    lastName: { type: 'string' },
    email: { type: 'string', format: 'email' },
    password: { type: 'string' },
    phone: { type: 'string' }
  }));
  // Validate text fields for security
  errors = errors.concat(validateUserInput(user));
  // Validate enum value
  errors = errors.concat(validateEnum(user, 'userStatus', [0,1,2]));
  if (errors.length) {
    return res.status(422).json({
      code: 422,
      message: 'Validation failed',
      errors
    });
  }
  user.id = userIdCounter++;
  // Don't expose password in response
  const userOut = { ...user };
  delete userOut.password;
  users.push(user);
  res.status(201).json(userOut);
});
app.patch(`${BASE_PATH}/users`, (req, res) => {
  res.status(405).json({ code: 405, message: 'Method Not Allowed' });
});

// ========== /users/login endpoint ==========
app.get(`${BASE_PATH}/users/login`, rateLimitMiddleware, (req, res) => {
  let { username, password } = req.query;
  username = username || '';
  password = password || '';
  // Validate fields required
  if (typeof username !== 'string' || username.length < 3 || username.length > 50
    || typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ code: 400, message: 'Invalid username/password' });
  }
  // Reject SQL/XSS
  if (containsDangerousPatterns(username) || containsDangerousPatterns(password)) {
    return res.status(422).json({
      code: 422,
      message: 'Validation failed',
      errors: [{ field: 'username', message: 'Dangerous input detected' }]
    });
  }
  const user = users.find(u=>u.username===username && u.password===password);
  if (!user) {
    return res.status(400).json({ code: 400, message: 'Invalid username/password' });
  }
  const token = crypto.randomBytes(16).toString('hex');
  const expiry = new Date(Date.now()+3600e3).toISOString();
  res.set('X-Rate-Limit', RATE_LIMIT_MAX || 20);
  res.set('X-Expires-After', expiry);
  res.json({ token, expiresAt: expiry });
});
app.patch(`${BASE_PATH}/users/login`, (req, res) => {
  res.status(405).json({ code: 405, message: 'Method Not Allowed' });
});

// ========== Handle head method unsupported globally for all resource endpoints ==========
const unsupportedGlobal = ['head'];
for (const m of unsupportedGlobal) {
  app[m](`${BASE_PATH}/pets`, (req,res)=>res.status(405).json({ code: 405, message: 'Method Not Allowed' }));
  app[m](`${BASE_PATH}/pets/:petId`, (req,res)=>res.status(405).json({ code: 405, message: 'Method Not Allowed' }));
  app[m](`${BASE_PATH}/users`, (req,res)=>res.status(405).json({ code: 405, message: 'Method Not Allowed' }));
  app[m](`${BASE_PATH}/users/login`, (req,res)=>res.status(405).json({ code: 405, message: 'Method Not Allowed' }));
}

// ========== 404 handler ==========
app.use((req, res) => {
  res.status(404).json({ code: 404, message: 'Not found' });
});

app.listen(PORT, () => {
  console.log(`[petstore-mock-server] Running on http://localhost:${PORT}${BASE_PATH}`);
});