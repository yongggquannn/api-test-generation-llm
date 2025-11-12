const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const Ajv = require('ajv').default;
const addFormats = require('ajv-formats');
const morgan = require('morgan');

const PORT = process.env.MOCK_PORT || 3001;
const BASE_PATH = '/v1';
const API_KEY_DEFAULT = 'test-api-key';
const IS_TEST_ENV = process.env.NODE_ENV === 'test';
const ENABLE_RATE_LIMIT = process.env.ENABLE_RATE_LIMIT === 'true';
const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX || (IS_TEST_ENV ? 10000 : 20));

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);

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

// --- SCHEMAS ---
const schemas = {
  Pet: {
    type: 'object',
    required: ['name', 'photoUrls'],
    properties: {
      id: { type: 'integer' },
      name: { type: 'string', minLength: 1, maxLength: 100 },
      category: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          name: { type: 'string', minLength: 1, maxLength: 50 },
        },
        additionalProperties: false,
      },
      photoUrls: {
        type: 'array',
        minItems: 1,
        items: { type: 'string', format: 'uri' },
      },
      tags: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            name: { type: 'string', minLength: 1, maxLength: 30 },
          },
          additionalProperties: false,
        },
      },
      status: {
        type: 'string',
        enum: ['available', 'pending', 'sold'],
        default: 'available',
      },
    },
    additionalProperties: false,
  },
  NewPet: {
    type: 'object',
    required: ['name', 'photoUrls'],
    properties: {
      name: { type: 'string', minLength: 1, maxLength: 100 },
      category: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          name: { type: 'string', minLength: 1, maxLength: 50 },
        },
        additionalProperties: false,
      },
      photoUrls: {
        type: 'array',
        minItems: 1,
        items: { type: 'string', format: 'uri' },
      },
      tags: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            name: { type: 'string', minLength: 1, maxLength: 30 },
          },
          additionalProperties: false,
        },
      },
      status: {
        type: 'string',
        enum: ['available', 'pending', 'sold'],
        default: 'available',
      },
    },
    additionalProperties: false,
  },
  User: {
    type: 'object',
    required: ['username', 'password'],
    properties: {
      id: { type: 'integer' },
      username: { type: 'string', minLength: 3, maxLength: 50 },
      firstName: { type: 'string', maxLength: 50 },
      lastName: { type: 'string', maxLength: 50 },
      email: { type: 'string', format: 'email' },
      password: { type: 'string', minLength: 6 }, // treat as writeOnly
      phone: { type: 'string' }, // ignoring pattern for brevity
      userStatus: {
        type: 'integer',
        enum: [0, 1, 2],
        default: 1,
      },
    },
    additionalProperties: false,
  },
  Error: {
    type: 'object',
    required: ['code', 'message'],
    properties: {
      code: { type: 'integer' },
      message: { type: 'string' },
      details: { type: 'string' },
    },
    additionalProperties: false,
  },
  ValidationError: {
    type: 'object',
    required: ['code', 'message', 'errors'],
    properties: {
      code: { type: 'integer', const: 422 },
      message: { type: 'string', const: 'Validation failed' },
      errors: {
        type: 'array',
        items: {
          type: 'object',
          required: ['field', 'message'],
          properties: {
            field: { type: 'string' },
            message: { type: 'string' },
          },
          additionalProperties: false,
        },
      },
    },
    additionalProperties: false,
  },
  LoginResponse: {
    type: 'object',
    properties: {
      token: { type: 'string' },
      expiresAt: { type: 'string', format: 'date-time' },
    },
    required: ['token', 'expiresAt'],
    additionalProperties: false,
  },
};

// Ajv validators
const validatorPet = ajv.compile(schemas.Pet);
const validatorNewPet = ajv.compile(schemas.NewPet);
const validatorUser = ajv.compile(schemas.User);
const validatorError = ajv.compile(schemas.Error);
const validatorValidationError = ajv.compile(schemas.ValidationError);
const validatorLoginResponse = ajv.compile(schemas.LoginResponse);

// --- MEMORY STATE ---
let pets = [];
let petsNextId = 1;
let users = [];
let usersNextId = 1;

// AUTH/ZEN: utils
function validateApiKey(key) {
  return key === API_KEY_DEFAULT;
}
function validateBearerToken(authHeader) {
  if (!authHeader) return false;
  const match = authHeader.match(/^Bearer (.+)$/);
  return match && match[1] === 'fake-token';
}

// RETURN ERRORS
function errorJson(code, message, details = undefined) {
  const err = { code, message };
  if (details) err.details = details;
  return err;
}
function validationError(errors) {
  return {
    code: 422,
    message: 'Validation failed',
    errors: errors,
  };
}

// AUTH MIDDLEWARES
function requirePetAuth(req, res, next) {
  const hasApiKey = req.header('api_key') && validateApiKey(req.header('api_key'));
  const hasBearer = req.header('Authorization') && validateBearerToken(req.header('Authorization'));
  if (!hasApiKey || !hasBearer) {
    return res.status(401).json(errorJson(401, 'Unauthorized: missing or invalid api_key or bearer token'));
  }
  next();
}

// Strict schema validation middleware
function validateBodyMiddleware(type) {
  return (req, res, next) => {
    // Check content-type
    if (!req.is('application/json')) {
      return res.status(415).json(errorJson(415, 'Unsupported Media Type: application/json required'));
    }
    const errors = [];
    // Security input validation for dangerous patterns
    function checkDangerous(obj, parentKey = '') {
      if (obj && typeof obj === 'object') {
        for (const key in obj) {
          if (!obj.hasOwnProperty(key)) continue;
          const value = obj[key];
          if (typeof value === 'string') {
            if (containsDangerousPatterns(value)) {
              errors.push({
                field: parentKey ? parentKey + '.' + key : key,
                message: 'Dangerous input detected: ' + value,
              });
            }
          }
          if (typeof value === 'object' && value !== null) {
            checkDangerous(value, parentKey ? parentKey + '.' + key : key);
          }
        }
      }
    }

    checkDangerous(req.body);

    // Strict schema validation: only allowed fields
    let schema;
    let validator;
    if (type === 'Pet') {
      schema = schemas.Pet;
      validator = validatorPet;
    } else if (type === 'NewPet') {
      schema = schemas.NewPet;
      validator = validatorNewPet;
    } else if (type === 'User') {
      schema = schemas.User;
      validator = validatorUser;
    } else {
      return res.status(500).json(errorJson(500, 'Server misconfigured validation'));
    }

    // Ajv validation
    const valid = validator(req.body);
    if (!valid || errors.length > 0) {
      const ajvErrors = (validator.errors || []).map(e => {
        return { field: e.instancePath.slice(1), message: e.message };
      });
      return res.status(422).json(validationError([...errors, ...ajvErrors]));
    }
    next();
  };
}

// --- RATE LIMIT ---
let rateLimits = {};
function rateLimitMiddleware(req, res, next) {
  if (!ENABLE_RATE_LIMIT || IS_TEST_ENV) return next();
  const route = req.baseUrl + req.path;
  rateLimits[route] = (rateLimits[route] || 0) + 1;
  if (rateLimits[route] > RATE_LIMIT_MAX) {
    return res.status(429).json(errorJson(429, 'Too Many Requests'));
  }
  next();
}

// --- SERVER SETUP ---
const app = express();

app.use(cors());
app.use((req, res, next) => {
  res.setHeader('X-Server', 'PetStoreMock');
  next();
});
app.use(bodyParser.json({ limit: '2mb' }));

// Error middleware for malformed JSON
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json(errorJson(400, 'Malformed JSON'));
  }
  next();
});
app.use(morgan('dev'));

// --- ENDPOINTS BEGIN ---


// List all pets
app.get(`${BASE_PATH}/pets`, rateLimitMiddleware, (req, res) => {
  // Simulate failure for injected 'fail-500' status query param
  if (req.query.status && req.query.status === 'fail-500') {
    return res.status(500).json(errorJson(500, 'Internal Server Error'));
  }

  let result = pets.slice();
  // Filtering & query param validation
  if (req.query.status) {
    if (!['available', 'pending', 'sold'].includes(req.query.status)) {
      return res.status(400).json(errorJson(400, 'Invalid status filter'));
    }
    result = result.filter(p => p.status === req.query.status);
  }
  if (req.query.category) {
    if (typeof req.query.category !== 'string' || req.query.category.length < 1 || req.query.category.length > 50) {
      return res.status(400).json(errorJson(400, 'Invalid category'));
    }
    result = result.filter(p => p.category && p.category.name === req.query.category);
  }
  if (req.query.limit) {
    let limit = Number(req.query.limit);
    if (isNaN(limit) || limit < 1 || limit > 100) {
      return res.status(400).json(errorJson(400, 'Invalid limit'));
    }
    result = result.slice(0, limit);
  } else {
    result = result.slice(0, 20); // default limit
  }
  res.setHeader('X-Total-Count', pets.length);
  res.setHeader('Content-Type', 'application/json');
  res.send(result);
});

// Create new pet
app.post(`${BASE_PATH}/pets`, requirePetAuth, validateBodyMiddleware('NewPet'), (req, res) => {
  // Create pet object (schema-compliant, assign id)
  const pet = {
    ...req.body,
    id: petsNextId++,
  };
  pets.push(pet);
  res.status(201).json(pet);
});

// Unsupported PATCH, HEAD
app.patch(`${BASE_PATH}/pets`, (req, res) => {
  res.status(405).json(errorJson(405, 'Method Not Allowed'));
});
app.head(`${BASE_PATH}/pets`, (req, res) => {
  res.status(405).json(errorJson(405, 'Method Not Allowed'));
});

// Get pet by ID
app.get(`${BASE_PATH}/pets/:petId`, requirePetAuth, (req, res) => {
  const petId = Number(req.params.petId);
  if (!Number.isInteger(petId) || petId < 1) {
    return res.status(400).json(errorJson(400, 'Invalid ID supplied'));
  }
  const pet = pets.find(p => p.id === petId);
  if (!pet) {
    return res.status(404).json(errorJson(404, 'Pet not found'));
  }
  res.json(pet);
});

// Update pet by ID
app.put(`${BASE_PATH}/pets/:petId`, requirePetAuth, validateBodyMiddleware('Pet'), (req, res) => {
  const petId = Number(req.params.petId);
  if (!Number.isInteger(petId) || petId < 1) {
    return res.status(400).json(errorJson(400, 'Invalid ID supplied'));
  }
  const petIdx = pets.findIndex(p => p.id === petId);
  if (petIdx === -1) {
    return res.status(404).json(errorJson(404, 'Pet not found'));
  }
  const updatedPet = {
    ...req.body,
    id: petId,
  };
  pets[petIdx] = updatedPet;
  res.json(updatedPet);
});

// Delete pet by ID
app.delete(`${BASE_PATH}/pets/:petId`, requirePetAuth, (req, res) => {
  const petId = Number(req.params.petId);
  if (!Number.isInteger(petId) || petId < 1) {
    return res.status(400).json(errorJson(400, 'Invalid pet ID'));
  }
  const idx = pets.findIndex(p => p.id === petId);
  if (idx === -1) {
    return res.status(404).json(errorJson(404, 'Pet not found'));
  }
  pets.splice(idx, 1);
  res.status(204).send();
});

// Unsupported PATCH, HEAD for petId
app.patch(`${BASE_PATH}/pets/:petId`, (req, res) => {
  res.status(405).json(errorJson(405, 'Method Not Allowed'));
});
app.head(`${BASE_PATH}/pets/:petId`, (req, res) => {
  res.status(405).json(errorJson(405, 'Method Not Allowed'));
});

// --- USERS ---

// Create user
app.post(`${BASE_PATH}/users`, validateBodyMiddleware('User'), (req, res) => {
  // Uniqueness: simple check
  if (users.find(u => u.username === req.body.username)) {
    return res.status(400).json(errorJson(400, 'Username already exists'));
  }
  const user = {
    ...req.body,
    id: usersNextId++,
  };
  // Remove password from output (writeOnly)
  const userOutput = { ...user };
  delete userOutput.password;
  users.push(user);
  res.status(201).json(userOutput);
});

// Unsupported PATCH, HEAD for users
app.patch(`${BASE_PATH}/users`, (req, res) => {
  res.status(405).json(errorJson(405, 'Method Not Allowed'));
});
app.head(`${BASE_PATH}/users`, (req, res) => {
  res.status(405).json(errorJson(405, 'Method Not Allowed'));
});

// --- LOGIN ---
app.get(`${BASE_PATH}/users/login`, (req, res) => {
  const { username, password } = req.query;
  if (!username || !password) {
    return res.status(400).json(errorJson(400, 'Username and password required'));
  }
  if (typeof username !== 'string' || username.length < 3 || username.length > 50) {
    return res.status(400).json(errorJson(400, 'Invalid username'));
  }
  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json(errorJson(400, 'Password too short'));
  }
  // Dangerous pattern check
  if (containsDangerousPatterns(username) || containsDangerousPatterns(password)) {
    return res.status(400).json(errorJson(400, 'Dangerous input detected'));
  }
  const user = users.find(u => u.username === username && u.password === password);
  if (!user) {
    return res.status(400).json(errorJson(400, 'Invalid username/password'));
  }
  // Generate token/fake
  const token = 'fake-session-token-' + user.id;
  const expiresAt = new Date(Date.now() + 3600 * 1000).toISOString();
  res.setHeader('X-Rate-Limit', '1000');
  res.setHeader('X-Expires-After', expiresAt);
  return res.status(200).json({ token, expiresAt });
});

// --- OPTIONS CORS (generic handler) ---
app.options('*', cors(), (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,api_key');
  res.status(200).end();
});

// --- Global 404 fallback ---
app.use((req, res) => {
  res.status(404).json(errorJson(404, 'Not Found: ' + req.originalUrl));
});

// --- Startup logging ---
function logStartup() {
  console.log('\n🐾 Pet Store Mock Server is running!');
  console.log('URL: http://localhost:' + PORT + BASE_PATH);
  console.log('Port:', PORT);
  console.log('API_KEY_DEFAULT:', API_KEY_DEFAULT);
  console.log('Rate Limiting:', ENABLE_RATE_LIMIT ? `Enabled (${RATE_LIMIT_MAX}/route)` : 'Disabled');
  console.log('Test Mode:', IS_TEST_ENV ? 'ON' : 'OFF');
  console.log('Available endpoints:');
  [
    'GET    /pets',
    'POST   /pets',
    'GET    /pets/:petId',
    'PUT    /pets/:petId',
    'DELETE /pets/:petId',
    'POST   /users',
    'GET    /users/login'
  ].forEach(ep => console.log('   ' + BASE_PATH + ep.replace(' ', '')));
  console.log();
}
logStartup();

// --- Start ---
app.listen(PORT, () => {
  // nothing, see logStartup
});

module.exports = app;