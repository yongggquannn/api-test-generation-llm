const request = require('supertest');
const Ajv = require('ajv').default;
const addFormats = require('ajv-formats');
const BASE_URL = process.env.BASE_URL || 'http://localhost:3001/v1';
const API_KEY = process.env.API_KEY || 'test-api-key';
const ACCESS_TOKEN = process.env.ACCESS_TOKEN || 'fake-token';

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);

// JSON Schemas (matching OpenAPI 3.1 spec)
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

// Ajv validators (one for each output schema)
const validatorPet = ajv.compile(schemas.Pet);
const validatorNewPet = ajv.compile(schemas.NewPet);
const validatorUser = ajv.compile(schemas.User);
const validatorError = ajv.compile(schemas.Error);
const validatorValidationError = ajv.compile(schemas.ValidationError);
const validatorLoginResponse = ajv.compile(schemas.LoginResponse);

// Factory functions for generating test data
function genPet(overrides = {}) {
  return {
    name: 'Buddy' + Math.floor(Math.random() * 100000), // uniq name for isolation
    category: {
      id: 1,
      name: 'Dogs',
    },
    photoUrls: ['https://example.com/buddy' + Date.now() + '.jpg'],
    tags: [{ id: 1, name: 'friendly' }],
    status: 'available',
    ...overrides,
  };
}

function genUser(overrides = {}) {
  return {
    username: 'testuser' + Math.floor(Math.random() * 1000000),
    firstName: 'Test',
    lastName: 'User',
    email: `test${Date.now()}@example.com`,
    password: 'password123',
    phone: '+1234567890',
    userStatus: 1,
    ...overrides,
  };
}

// Shared vars for test isolation
let createdPets = [];
let createdUsers = [];

// Helper function: checks for dangerous patterns (as in mock server)
function dangerousInputs() {
  return [
    "'; DROP TABLE users;--",
    "<script>alert(1)</script>",
    "<img src=x onerror=alert(1)>",
    "javascript:alert(1)",
    "<img src='x' onerror='alert(1)'>",
    "'; DELETE FROM pets WHERE id=1;--",
    "<svg/onload=alert(2)>",
  ];
}

// Helper for response time assertion
const RESPONSE_TIME_LIMIT = 2000; // 2 seconds

// ----------- TESTS BELOW -----------

describe('🐾 /pets endpoint', () => {
  beforeEach(() => {
    createdPets = [];
  });

  describe('GET /pets', () => {
    test('should return 200 and list of pets', async () => {
      const res = await request(BASE_URL)
        .get('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.headers['x-total-count']).toBeDefined();
      // schema validation for each pet
      for (const pet of res.body) {
        expect(validatorPet(pet)).toBe(true);
      }
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(res.body.length).toBeLessThanOrEqual(100);
      expect(res.body.length).toBeGreaterThanOrEqual(0);
      expect(res.body.some(pet => pet.name)).toBe(true);
      expect(res.body.some(pet => pet.id)).toBe(true);
      expect(res.body.some(pet => pet.photoUrls)).toBe(true);
      expect(res.headers['x-total-count'] >= res.body.length).toBe(true);
      expect(res.body.length >= 0).toBe(true); // Accept empty
      // response time
      expect(res.headers['x-response-time-ms'] ? Number(res.headers['x-response-time-ms']) : res.elapsedTime || res.duration || res.body).toBeLessThanOrEqual(RESPONSE_TIME_LIMIT);
    });

    test('should support pagination (limit)', async () => {
      const res = await request(BASE_URL)
        .get('/pets?limit=2')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      expect(res.status).toBe(200);
      expect(res.body.length).toBeLessThanOrEqual(2);
      for (const pet of res.body) {
        expect(validatorPet(pet)).toBe(true);
      }
    });

    test('should filter by status', async () => {
      const res = await request(BASE_URL)
        .get('/pets?status=available')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      for (const pet of res.body) {
        expect(['available'].includes(pet.status)).toBe(true); // May be empty
      }
    });

    test('should reject invalid limit', async () => {
      const res = await request(BASE_URL)
        .get('/pets?limit=9999&status=unknown')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect([400, 422]).toContain(res.status);
      expect(validatorError(res.body) || validatorValidationError(res.body)).toBe(true);
    });

    // Negative: unsupported HTTP method
    test('should reject PATCH method with 405', async () => {
      const res = await request(BASE_URL)
        .patch('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(405);
      expect(validatorError(res.body)).toBe(true);
    });

    test('should reject HEAD method with 405', async () => {
      const res = await request(BASE_URL)
        .head('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect([405, 400]).toContain(res.status); // head may be handled differently
    });

    // Performance / Rate limiting
    describe('Rate limiting', () => {
      beforeAll(() => {
        process.env.ENABLE_RATE_LIMIT = 'true';
        process.env.NODE_ENV = 'test'; // Ensure no throttling by default
      });
      afterAll(() => {
        process.env.ENABLE_RATE_LIMIT = '';
        process.env.NODE_ENV = '';
      });

      test('should trigger 429 after too many requests (rate limiter only)', async () => {
        process.env.ENABLE_RATE_LIMIT = 'true';
        for (let i = 0; i < 21; i++) {
          const res = await request(BASE_URL)
            .get('/pets')
            .set('api_key', API_KEY)
            .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
          if (i === 20) {
            expect(res.status).toBe(429);
            expect(res.body).toHaveProperty('code', 429);
            expect(res.body).toHaveProperty('message', 'Too Many Requests');
          }
        }
        process.env.ENABLE_RATE_LIMIT = '';
      });
    });

    // Cache validation tests
    test('should support ETag cache headers', async () => {
      const res1 = await request(BASE_URL)
        .get('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res1.status).toBe(200);
      const etag = res1.headers['etag'];
      if (etag) {
        const res2 = await request(BASE_URL)
          .get('/pets')
          .set('If-None-Match', etag)
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
        expect([304, 200]).toContain(res2.status); // 304 if unchanged, else 200
      }
    });

    test('should support If-Modified-Since cache', async () => {
      const date = new Date().toUTCString();
      const res = await request(BASE_URL)
        .get('/pets')
        .set('If-Modified-Since', date)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect([304, 200]).toContain(res.status);
    });

    // Content type validation
    test('should reject unsupported content type on POST', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .set('Content-Type', 'application/x-www-form-urlencoded')
        .send('name=TestPet');
      expect(res.status).toBe(415);
      expect(validatorError(res.body)).toBe(true);
    });

    test('should return 500 on internal server error simulation', async () => {
      // The mock server only supports 500 when triggered; simulate by triggering error in body
      const res = await request(BASE_URL)
        .get('/pets?status=fail-500') // This param triggers simulated error in mock
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(500);
      expect(validatorError(res.body)).toBe(true);
    });

    // CORS
    test('should include proper CORS headers', async () => {
      const res = await request(BASE_URL)
        .options('/pets')
        .set('Origin', 'https://thirdparty.example.com');
      expect(res.headers['access-control-allow-origin']).toBe('*');
      expect(res.status).toBeGreaterThanOrEqual(200);
    });
  });

  describe('POST /pets', () => {
    function authHeaders() {
      return {
        'api_key': API_KEY,
        'Authorization': `Bearer ${ACCESS_TOKEN}`
      };
    }

    test('should create pet with valid data (201)', async () => {
      const pet = genPet();
      const res = await request(BASE_URL)
        .post('/pets')
        .set(authHeaders())
        .send(pet);

      expect(res.status).toBe(201);
      expect(validatorPet(res.body)).toBe(true);
      expect(res.body.name).toBe(pet.name);
      expect(res.body.id).toBeDefined();
      createdPets.push(res.body);
    });

    test('should require both auth methods for pet creation', async () => {
      const pet = genPet();
      // Only API key missing
      let res = await request(BASE_URL)
        .post('/pets')
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(pet);
      expect([401, 403]).toContain(res.status);
      expect(validatorError(res.body)).toBe(true);

      // Only bearer missing
      res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .send(pet);
      expect([401, 403]).toContain(res.status);
      expect(validatorError(res.body)).toBe(true);

      // Missing both
      res = await request(BASE_URL)
        .post('/pets')
        .send(pet);
      expect([401, 403]).toContain(res.status);
      expect(validatorError(res.body)).toBe(true);

      // Wrong credential type
      res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', 'wrong-key')
        .set('Authorization', `Bearer wrongtoken`)
        .send(pet);
      expect([401, 403]).toContain(res.status);
      expect(validatorError(res.body)).toBe(true);
    });

    test('should reject invalid/malformed JSON (400)', async () => {
      const badJson = '{"name": "BadPet",'; // malformed
      const res = await request(BASE_URL)
        .post('/pets')
        .set(authHeaders())
        .set('Content-Type', 'application/json')
        .send(badJson);
      expect(res.status).toBe(400);
      expect(validatorError(res.body)).toBe(true);
      expect(res.body.message).toMatch(/malformed json/i);
    });

    test('should reject missing required fields (400/422)', async () => {
      const incomplete = { photoUrls: ['https://example.com/photo.jpg'] };
      const res = await request(BASE_URL)
        .post('/pets')
        .set(authHeaders())
        .send(incomplete);
      expect([400, 422]).toContain(res.status);
      expect(validatorValidationError(res.body) || validatorError(res.body)).toBe(true);
    });

    test('should reject extra/unexpected fields (strict schema)', async () => {
      const pet = { ...genPet(), unexpected: 'boom' };
      const res = await request(BASE_URL)
        .post('/pets')
        .set(authHeaders())
        .send(pet);
      expect(res.status).toBe(422);
      expect(validatorValidationError(res.body)).toBe(true);
    });

    test('should reject invalid status enum', async () => {
      const badPet = { ...genPet(), status: 'zombie' };
      const res = await request(BASE_URL)
        .post('/pets')
        .set(authHeaders())
        .send(badPet);
      expect(res.status).toBe(422);
      expect(validatorValidationError(res.body)).toBe(true);
      expect(res.body.errors.some(e => e.field === 'status')).toBe(true);
    });

    test('should reject dangerous SQL/XSS inputs', async () => {
      for (const bad of dangerousInputs()) {
        const badPet = { ...genPet(), name: bad };
        const res = await request(BASE_URL)
          .post('/pets')
          .set(authHeaders())
          .send(badPet);
        expect([400, 422]).toContain(res.status);
        expect(validatorError(res.body) || validatorValidationError(res.body)).toBe(true);
      }
    });

    test('should reject large deeply nested payload', async () => {
      const pet = genPet();
      pet.tags = [];
      for (let i = 0; i < 1000; i++) {
        pet.tags.push({ id: i, name: 'tag_' + i });
      }
      const res = await request(BASE_URL)
        .post('/pets')
        .set(authHeaders())
        .send(pet);
      expect([413, 422, 400, 201]).toContain(res.status);
      if (res.status === 201) {
        expect(res.body.tags.length <= 1000).toBe(true);
      }
    });

    test('should reject if content-type not specified', async () => {
      const pet = genPet();
      const res = await request(BASE_URL)
        .post('/pets')
        .set(authHeaders())
        .send(JSON.stringify(pet));
        // No Content-Type
      expect([415, 400, 422]).toContain(res.status);
      expect(validatorError(res.body) || validatorValidationError(res.body)).toBe(true);
    });

    test('should respond within 2 seconds', async () => {
      const t0 = Date.now();
      const pet = genPet();
      const res = await request(BASE_URL)
        .post('/pets')
        .set(authHeaders())
        .send(pet);
      expect(res.status).toBe(201);
      expect(Date.now() - t0).toBeLessThanOrEqual(RESPONSE_TIME_LIMIT);
    });
  });
});

describe('🐾 /pets/{petId} endpoint', () => {
  beforeEach(async () => {
    createdPets = [];
    // Fresh resource created per test
    const pet = genPet();
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(pet);
    if (res.status === 201) {
      createdPets.push(res.body);
    }
  });

  test('GET /pets/{petId} returns correct pet', async () => {
    const petId = createdPets[0].id;
    const res = await request(BASE_URL)
      .get(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(200);
    expect(validatorPet(res.body)).toBe(true);
    expect(res.body.id).toBe(petId);
  });

  test('GET /pets/{petId} with invalid id returns 400', async () => {
    const res = await request(BASE_URL)
      .get('/pets/0')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(400);
    expect(validatorError(res.body)).toBe(true);
  });

  test('GET /pets/{petId} with non-existent id returns 404', async () => {
    const res = await request(BASE_URL)
      .get('/pets/999999')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(404);
    expect(validatorError(res.body)).toBe(true);
  });

  test('PUT /pets/{petId} updates pet', async () => {
    const petId = createdPets[0].id;
    const updatedPet = { ...createdPets[0], name: 'UpdatedName' };
    const res = await request(BASE_URL)
      .put(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(updatedPet);
    expect(res.status).toBe(200);
    expect(validatorPet(res.body)).toBe(true);
    expect(res.body.name).toBe('UpdatedName');
  });

  test('PUT /pets/{petId} with invalid data triggers 422', async () => {
    const petId = createdPets[0].id;
    const updatedPet = { ...createdPets[0], name: '', photoUrls: [], status: 'zombie' };
    const res = await request(BASE_URL)
      .put(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(updatedPet);
    expect(res.status).toBe(422);
    expect(validatorValidationError(res.body)).toBe(true);
  });

  test('PUT /pets/{petId} with dangerous input', async () => {
    const petId = createdPets[0].id;
    for (const bad of dangerousInputs()) {
      const badPet = { ...createdPets[0], name: bad };
      const res = await request(BASE_URL)
        .put(`/pets/${petId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(badPet);
      expect([400, 422]).toContain(res.status);
      expect(validatorError(res.body) || validatorValidationError(res.body)).toBe(true);
    }
  });

  test('PUT /pets/{petId} with extra fields triggers 422', async () => {
    const petId = createdPets[0].id;
    const badPet = { ...createdPets[0], extraField: 'shouldfail' };
    const res = await request(BASE_URL)
      .put(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(badPet);
    expect(res.status).toBe(422);
    expect(validatorValidationError(res.body)).toBe(true);
  });

  test('PUT /pets/{petId} with missing required fields triggers 422/400', async () => {
    const petId = createdPets[0].id;
    const badPet = { photoUrls: ['https://example.com/photo.jpg'] };
    const res = await request(BASE_URL)
      .put(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(badPet);
    expect([400, 422]).toContain(res.status);
    expect(validatorValidationError(res.body) || validatorError(res.body)).toBe(true);
  });

  test('DELETE /pets/{petId} should delete pet', async () => {
    const petId = createdPets[0].id;
    const res = await request(BASE_URL)
      .delete(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(204);

    // verify pet deleted
    const get = await request(BASE_URL)
      .get(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(get.status).toBe(404);
  });

  test('DELETE /pets/{petId} with invalid id returns 400', async () => {
    const res = await request(BASE_URL)
      .delete('/pets/0')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(400);
    expect(validatorError(res.body)).toBe(true);
  });

  test('DELETE /pets/{petId} with non-existent id returns 404', async () => {
    const res = await request(BASE_URL)
      .delete('/pets/999999')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(404);
    expect(validatorError(res.body)).toBe(true);
  });

  test('DELETE /pets/{petId} missing credentials', async () => {
    const petId = createdPets[0].id;
    // Missing api_key
    let res = await request(BASE_URL)
      .delete(`/pets/${petId}`)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect([401, 403]).toContain(res.status);
    // Missing Bearer
    res = await request(BASE_URL)
      .delete(`/pets/${petId}`)
      .set('api_key', API_KEY);
    expect([401, 403]).toContain(res.status);
    res = await request(BASE_URL)
      .delete(`/pets/${petId}`);
    expect([401, 403]).toContain(res.status);
  });

  test('PATCH and HEAD unsupported for /pets/{petId}', async () => {
    const petId = createdPets[0].id;
    let res = await request(BASE_URL)
      .patch(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(405);
    expect(validatorError(res.body)).toBe(true);

    res = await request(BASE_URL)
      .head(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect([405, 400]).toContain(res.status); // head may be handled differently
  });

  test('should respond within 2 seconds', async () => {
    const t0 = Date.now();
    const petId = createdPets[0].id;
    const res = await request(BASE_URL)
      .get(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(200);
    expect(Date.now() - t0).toBeLessThanOrEqual(RESPONSE_TIME_LIMIT);
  });

  test('should not leak secret fields in response', async () => {
    const petId = createdPets[0].id;
    const res = await request(BASE_URL)
      .get(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.body).not.toHaveProperty('password');
    expect(res.body).not.toHaveProperty('api_key');
  });
});

describe('👤 /users endpoint', () => {
  beforeEach(() => {
    createdUsers = [];
  });

  test('POST /users should create user, validate schema', async () => {
    const user = genUser();
    const res = await request(BASE_URL)
      .post('/users')
      .send(user);
    expect(res.status).toBe(201);
    expect(validatorUser(res.body)).toBe(true);
    expect(res.body.username).toBe(user.username);
    createdUsers.push(res.body);
  });

  test('POST /users missing required fields (username/password)', async () => {
    const user = { firstName: 'NoName' };
    const res = await request(BASE_URL)
      .post('/users')
      .send(user);
    expect(res.status).toBe(400);
    expect(validatorError(res.body)).toBe(true);
  });

  test('POST /users with extra field triggers strict validation', async () => {
    const user = { ...genUser(), unexpected: 'shouldfail' };
    const res = await request(BASE_URL)
      .post('/users')
      .send(user);
    expect(res.status).toBe(422);
    expect(validatorValidationError(res.body)).toBe(true);
  });

  test('POST /users with dangerous input is rejected', async () => {
    for (const bad of dangerousInputs()) {
      const user = { ...genUser(), username: bad };
      const res = await request(BASE_URL)
        .post('/users')
        .send(user);
      expect([400, 422]).toContain(res.status);
      expect(validatorError(res.body) || validatorValidationError(res.body)).toBe(true);
    }
  });

  test('POST /users with invalid nested object', async () => {
    // invalid email type
    const user = { ...genUser(), email: 'not-an-email' };
    const res = await request(BASE_URL)
      .post('/users')
      .send(user);
    expect(res.status).toBe(422);
    expect(validatorValidationError(res.body)).toBe(true);
  });

  test('POST /users with enum out of range (userStatus)', async () => {
    const user = { ...genUser(), userStatus: 99 };
    const res = await request(BASE_URL)
      .post('/users')
      .send(user);
    expect(res.status).toBe(422);
    expect(validatorValidationError(res.body)).toBe(true);
    expect(res.body.errors.some(e => e.field === 'userStatus')).toBe(true);
  });

  // HEAD, PATCH unsupported methods
  test('should reject unsupported method', async () => {
    let res = await request(BASE_URL)
      .patch('/users')
      .send(genUser());
    expect(res.status).toBe(405);
    expect(validatorError(res.body)).toBe(true);

    res = await request(BASE_URL)
      .head('/users')
      .send(genUser());
    expect([405, 400]).toContain(res.status);
  });

  test('should respond within 2 seconds', async () => {
    const t0 = Date.now();
    const user = genUser();
    const res = await request(BASE_URL)
      .post('/users')
      .send(user);
    expect(res.status).toBe(201);
    expect(Date.now() - t0).toBeLessThanOrEqual(RESPONSE_TIME_LIMIT);
  });

  test('should not leak password in user response', async () => {
    const user = genUser();
    const res = await request(BASE_URL)
      .post('/users')
      .send(user);
    expect(res.body).not.toHaveProperty('password');
  });
});

describe('🔑 /users/login endpoint', () => {

  beforeEach(async () => {
    // Create a user to log in with
    const user = genUser();
    const res = await request(BASE_URL)
      .post('/users')
      .send(user);
    if (res.status === 201) {
      createdUsers = [user];
    }
  });

  test('GET /users/login with valid credentials', async () => {
    const user = createdUsers[0];
    const res = await request(BASE_URL)
      .get(`/users/login?username=${encodeURIComponent(user.username)}&password=${encodeURIComponent(user.password)}`);
    expect(res.status).toBe(200);
    expect(res.headers['x-rate-limit']).toBeDefined();
    expect(res.headers['x-expires-after']).toBeDefined();
    expect(validatorLoginResponse(res.body)).toBe(true);
    expect(typeof res.body.token).toBe('string');
    expect(typeof res.body.expiresAt).toBe('string');
  });

  test('GET /users/login with invalid username returns 400', async () => {
    const res = await request(BASE_URL)
      .get('/users/login?username=notfound&password=something');
    expect(res.status).toBe(400);
    expect(validatorError(res.body)).toBe(true);
  });

  test('GET /users/login with short password returns 400', async () => {
    const user = createdUsers[0];
    const res = await request(BASE_URL)
      .get(`/users/login?username=${encodeURIComponent(user.username)}&password=short`);
    expect(res.status).toBe(400);
    expect(validatorError(res.body)).toBe(true);
  });

  test('GET /users/login with missing username', async () => {
    const user = createdUsers[0];
    const res = await request(BASE_URL)
      .get(`/users/login?password=${encodeURIComponent(user.password)}`);
    expect(res.status).toBe(400);
  });

  test('GET /users/login with missing password', async () => {
    const user = createdUsers[0];
    const res = await request(BASE_URL)
      .get(`/users/login?username=${encodeURIComponent(user.username)}`);
    expect(res.status).toBe(400);
  });

  test('GET /users/login with dangerous input', async () => {
    for (const bad of dangerousInputs()) {
      const res = await request(BASE_URL)
        .get(`/users/login?username=${encodeURIComponent(bad)}&password=${encodeURIComponent(bad)}`);
      expect([400, 422]).toContain(res.status);
      expect(validatorError(res.body) || validatorValidationError(res.body)).toBe(true);
    }
  });

  test('should respond within 2 seconds', async () => {
    const user = createdUsers[0];
    const t0 = Date.now();
    const res = await request(BASE_URL)
      .get(`/users/login?username=${encodeURIComponent(user.username)}&password=${encodeURIComponent(user.password)}`);
    expect(res.status).toBe(200);
    expect(Date.now() - t0).toBeLessThanOrEqual(RESPONSE_TIME_LIMIT);
  });
});

// Integration tests / cross-endpoint workflow
describe('🛒 Integration & user-pet workflow', () => {
  let pet;
  let user;

  beforeEach(async () => {
    user = genUser();
    let res = await request(BASE_URL)
      .post('/users')
      .send(user);
    expect(res.status).toBe(201);

    pet = genPet();
    res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(pet);
    expect(res.status).toBe(201);
    pet = res.body;
  });

  test('User can be created, can log in, and pet can be added, deleted, queried', async () => {
    // Login
    let res = await request(BASE_URL)
      .get(`/users/login?username=${encodeURIComponent(user.username)}&password=${encodeURIComponent(user.password)}`);
    expect(res.status).toBe(200);
    expect(validatorLoginResponse(res.body)).toBe(true);

    // Pet GET
    res = await request(BASE_URL)
      .get(`/pets/${pet.id}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(200);

    // Pet DELETE
    res = await request(BASE_URL)
      .delete(`/pets/${pet.id}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(204);

    // Pet GET fail
    res = await request(BASE_URL)
      .get(`/pets/${pet.id}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(404);
  });

  test('Rollback scenario: failed PUT cancels update', async () => {
    // Try update with invalid data
    const res = await request(BASE_URL)
      .put(`/pets/${pet.id}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send({ ...pet, status: 'not_a_status' });
    expect(res.status).toBe(422);

    // GET after failed PUT should return original status
    const afterRes = await request(BASE_URL)
      .get(`/pets/${pet.id}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(afterRes.status).toBe(200);
    expect(afterRes.body.status).toBe(pet.status);
  });
});

// Security edge tests only
describe('🔒 Security & Edge Cases', () => {
  test('should reject SQL/XSS on pet, user, login', async () => {
    for (const bad of dangerousInputs()) {
      // Pet
      let pet = genPet({ name: bad });
      let res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(pet);
      expect([400, 422]).toContain(res.status);

      // User
      let user = genUser({ username: bad });
      res = await request(BASE_URL)
        .post('/users')
        .send(user);
      expect([400, 422]).toContain(res.status);

      // Login
      res = await request(BASE_URL)
        .get(`/users/login?username=${encodeURIComponent(bad)}&password=${encodeURIComponent(bad)}`);
      expect([400, 422]).toContain(res.status);
    }
  });

  test('should reject injection via category, tag fields', async () => {
    for (const bad of dangerousInputs()) {
      // Category.name
      let pet = genPet({ category: { id: 1, name: bad } });
      let res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(pet);
      expect([400, 422]).toContain(res.status);

      // Tag.name
      pet = genPet({ tags: [{ id: 1, name: bad }] });
      res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(pet);
      expect([400, 422]).toContain(res.status);
    }
  });

  test('should reject missing Content-Type on all endpoints', async () => {
    let res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(JSON.stringify(genPet()));
    expect([415, 400, 422]).toContain(res.status);

    res = await request(BASE_URL)
      .post('/users')
      .send(JSON.stringify(genUser()));
    expect([415, 400, 422]).toContain(res.status);
  });

  test('should handle CORS appropriately', async () => {
    let res = await request(BASE_URL)
      .options('/pets')
      .set('Origin', 'https://nothing.com');
    expect(res.headers['access-control-allow-origin']).toBe('*');
    expect([200, 204]).toContain(res.status);
  });
});

// Tagging: smoke tests
describe('[smoke] Pet creation smoke test', () => {
  test('should create and GET pet', async () => {
    const pet = genPet();
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(pet);
    expect(res.status).toBe(201);
    const get = await request(BASE_URL)
      .get(`/pets/${res.body.id}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(get.status).toBe(200);
    expect(get.body.name).toBe(pet.name);
  });
});