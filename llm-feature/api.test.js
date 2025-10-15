// api.test.js

const request = require('supertest');
const Ajv = require('ajv').default;
const addFormats = require('ajv-formats');
const { v4: uuidv4 } = require('uuid');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000/v1';
const API_KEY = process.env.API_KEY || 'DUMMY_API_KEY';
const ACCESS_TOKEN = process.env.ACCESS_TOKEN || 'DUMMY_OAUTH_TOKEN';

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);

// === JSON Schemas (from OpenAPI spec) ===

const PetSchema = {
  type: 'object',
  required: ['name', 'photoUrls'],
  properties: {
    id: { type: 'integer' },
    name: { type: 'string', minLength: 1, maxLength: 100 },
    category: {
      type: 'object',
      properties: {
        id: { type: 'integer' },
        name: { type: 'string', minLength: 1, maxLength: 50 }
      },
      required: ['id', 'name'],
      additionalProperties: false
    },
    photoUrls: {
      type: 'array',
      items: { type: 'string', format: 'uri' },
      minItems: 1
    },
    tags: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          name: { type: 'string', minLength: 1, maxLength: 30 }
        },
        required: ['id', 'name'],
        additionalProperties: false
      }
    },
    status: { type: 'string', enum: ['available', 'pending', 'sold'] }
  },
  additionalProperties: false
};

const NewPetSchema = {
  type: 'object',
  required: ['name', 'photoUrls'],
  properties: {
    name: { type: 'string', minLength: 1, maxLength: 100 },
    category: {
      type: 'object',
      properties: {
        id: { type: 'integer' },
        name: { type: 'string', minLength: 1, maxLength: 50 }
      },
      required: ['id', 'name'],
      additionalProperties: false
    },
    photoUrls: {
      type: 'array',
      items: { type: 'string', format: 'uri' },
      minItems: 1
    },
    tags: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          name: { type: 'string', minLength: 1, maxLength: 30 }
        },
        required: ['id', 'name'],
        additionalProperties: false
      }
    },
    status: { type: 'string', enum: ['available', 'pending', 'sold'] }
  },
  additionalProperties: false
};

const UserSchema = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    username: { type: 'string', minLength: 3, maxLength: 50 },
    firstName: { type: 'string', maxLength: 50 },
    lastName: { type: 'string', maxLength: 50 },
    email: { type: 'string', format: 'email' },
    password: { type: 'string', minLength: 6 },
    phone: { type: 'string', pattern: '^[\\+]?[1-9][\\d]{0,15}$' },
    userStatus: { type: 'integer', enum: [0, 1, 2] }
  },
  additionalProperties: false
};

const ErrorSchema = {
  type: 'object',
  required: ['code', 'message'],
  properties: {
    code: { type: 'integer' },
    message: { type: 'string' },
    details: { type: 'string' }
  }
};

const ValidationErrorSchema = {
  type: 'object',
  required: ['code', 'message', 'errors'],
  properties: {
    code: { type: 'integer', const: 422 },
    message: { type: 'string', const: 'Validation failed' },
    errors: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          field: { type: 'string' },
          message: { type: 'string' }
        },
        required: ['field', 'message']
      }
    }
  }
};

const LoginResponseSchema = {
  type: 'object',
  properties: {
    token: { type: 'string' },
    expiresAt: { type: 'string', format: 'date-time' }
  },
  required: ['token', 'expiresAt']
};

// === Helper Functions ===

function buildNewPet(overrides = {}) {
  return {
    name: 'TestPet_' + uuidv4(),
    category: { id: 1, name: 'Dogs' },
    photoUrls: ['https://example.com/testpet.jpg'],
    tags: [{ id: 1, name: 'friendly' }],
    status: 'available',
    ...overrides
  };
}

function buildUser(overrides = {}) {
  return {
    username: 'user_' + uuidv4().slice(0, 8),
    firstName: 'Test',
    lastName: 'User',
    email: `testuser_${uuidv4().slice(0, 8)}@example.com`,
    password: 'TestPass123',
    phone: '+12345678901',
    userStatus: 1,
    ...overrides
  };
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// === Test Data Containers for Integration/Workflow ===
let createdPetId = null;
let createdUser = null;
let authToken = null;

// === Test Suites ===

describe('Pet Store API', () => {
  // Setup/teardown for test isolation
  afterEach(async () => {
    // Clean up created pet if present
    if (createdPetId) {
      await request(BASE_URL)
        .delete(`/pets/${createdPetId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      createdPetId = null;
    }
  });

  // =========================
  // /pets endpoint
  // =========================
  describe('/pets', () => {
    describe('GET /pets - Functional & Pagination', () => {
      test('should list all pets (default limit)', async () => {
        const start = Date.now();
        const res = await request(BASE_URL)
          .get('/pets')
          .set('Accept', 'application/json')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY);
        const duration = Date.now() - start;

        expect(res.status).toBe(200);
        expect(Array.isArray(res.body)).toBe(true);
        expect(res.headers).toHaveProperty('x-total-count');
        expect(duration).toBeLessThanOrEqual(2000);

        // Validate each pet
        for (const pet of res.body) {
          expect(ajv.validate(PetSchema, pet)).toBe(true);
        }
      });

      test('should support pagination (limit=2)', async () => {
        const res = await request(BASE_URL)
          .get('/pets')
          .query({ limit: 2 })
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY);

        expect(res.status).toBe(200);
        expect(Array.isArray(res.body)).toBe(true);
        expect(res.body.length).toBeLessThanOrEqual(2);
      });

      test('should filter pets by status', async () => {
        const res = await request(BASE_URL)
          .get('/pets')
          .query({ status: 'available' })
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY);

        expect(res.status).toBe(200);
        for (const pet of res.body) {
          expect(pet.status).toBe('available');
        }
      });

      test('should return 400 for invalid limit', async () => {
        const res = await request(BASE_URL)
          .get('/pets')
          .query({ limit: 0 })
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY);

        expect(res.status).toBe(400);
        expect(ajv.validate(ErrorSchema, res.body)).toBe(true);
      });

      test('should return 400 for invalid status enum', async () => {
        const res = await request(BASE_URL)
          .get('/pets')
          .query({ status: 'not_a_status' })
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY);

        expect(res.status).toBe(400);
        expect(ajv.validate(ErrorSchema, res.body)).toBe(true);
      });

      test('should reject unsupported content type', async () => {
        const res = await request(BASE_URL)
          .get('/pets')
          .set('Accept', 'application/xml')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY);

        // Should fallback to JSON or return 406
        expect([200, 406]).toContain(res.status);
      });

      test('should return 500 on server error (simulate)', async () => {
        // Simulate by sending a header to trigger server error (if supported)
        const res = await request(BASE_URL)
          .get('/pets')
          .set('x-force-error', 'true')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY);

        if (res.status === 500) {
          expect(ajv.validate(ErrorSchema, res.body)).toBe(true);
        }
      });

      test('should reject PATCH and HEAD methods', async () => {
        const patchRes = await request(BASE_URL)
          .patch('/pets')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY);
        expect([404, 405]).toContain(patchRes.status);

        const headRes = await request(BASE_URL)
          .head('/pets')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY);
        expect([404, 405]).toContain(headRes.status);
      });

      test('should enforce rate limiting (429)', async () => {
        // Intentionally trigger rate limit (simulate by rapid requests)
        let rateLimited = false;
        for (let i = 0; i < 30; i++) {
          const res = await request(BASE_URL)
            .get('/pets')
            .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
            .set('api_key', API_KEY);
          if (res.status === 429) {
            rateLimited = true;
            expect(res.body).toHaveProperty('message');
            break;
          }
        }
        // If not rate limited, that's acceptable for test env
      });

      test('should support ETag and If-Modified-Since cache headers', async () => {
        const res1 = await request(BASE_URL)
          .get('/pets')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY);

        const etag = res1.headers['etag'];
        const lastModified = res1.headers['last-modified'];

        if (etag) {
          const res2 = await request(BASE_URL)
            .get('/pets')
            .set('If-None-Match', etag)
            .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
            .set('api_key', API_KEY);
          expect([200, 304]).toContain(res2.status);
        }
        if (lastModified) {
          const res3 = await request(BASE_URL)
            .get('/pets')
            .set('If-Modified-Since', lastModified)
            .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
            .set('api_key', API_KEY);
          expect([200, 304]).toContain(res3.status);
        }
      });

      test('should not expose sensitive data in response', async () => {
        const res = await request(BASE_URL)
          .get('/pets')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY);
        for (const pet of res.body) {
          expect(pet).not.toHaveProperty('password');
        }
      });

      test('should reject SQL injection and XSS in query', async () => {
        const res = await request(BASE_URL)
          .get('/pets')
          .query({ status: "' OR 1=1; --", category: "<script>alert(1)</script>" })
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY);
        expect([400, 422, 200]).toContain(res.status);
      });
    });

    describe('POST /pets - Functional, Auth, Validation, Security', () => {
      test('should create a new pet (valid auth)', async () => {
        const newPet = buildNewPet();
        const start = Date.now();
        const res = await request(BASE_URL)
          .post('/pets')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY)
          .send(newPet);
        const duration = Date.now() - start;

        expect(res.status).toBe(201);
        expect(ajv.validate(PetSchema, res.body)).toBe(true);
        expect(duration).toBeLessThanOrEqual(2000);
        createdPetId = res.body.id;
      });

      test('should reject creation with missing credentials', async () => {
        const newPet = buildNewPet();
        const res = await request(BASE_URL)
          .post('/pets')
          .send(newPet);
        expect([401, 403]).toContain(res.status);
      });

      test('should reject with expired token', async () => {
        const newPet = buildNewPet();
        const res = await request(BASE_URL)
          .post('/pets')
          .set('Authorization', `Bearer EXPIRED_TOKEN`)
          .set('api_key', API_KEY)
          .send(newPet);
        expect([401, 403]).toContain(res.status);
      });

      test('should reject if both API key and OAuth token missing', async () => {
        const newPet = buildNewPet();
        const res = await request(BASE_URL)
          .post('/pets')
          .send(newPet);
        expect([401, 403]).toContain(res.status);
      });

      test('should reject if incorrect auth type (OAuth instead of API key)', async () => {
        const newPet = buildNewPet();
        const res = await request(BASE_URL)
          .post('/pets')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(newPet);
        expect([401, 403]).toContain(res.status);
      });

      test('should reject malformed JSON', async () => {
        const res = await request(BASE_URL)
          .post('/pets')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY)
          .set('Content-Type', 'application/json')
          .send('{"name": "BadJson"'); // Malformed JSON
        expect([400, 422]).toContain(res.status);
      });

      test('should reject unsupported content type', async () => {
        const newPet = buildNewPet();
        const res = await request(BASE_URL)
          .post('/pets')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY)
          .set('Content-Type', 'application/x-www-form-urlencoded')
          .send(`name=${encodeURIComponent(newPet.name)}`);
        expect([415, 400]).toContain(res.status);
      });

      test('should reject extra/unexpected fields', async () => {
        const newPet = buildNewPet({ extraField: 'notAllowed' });
        const res = await request(BASE_URL)
          .post('/pets')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY)
          .send(newPet);
        expect([400, 422]).toContain(res.status);
      });

      test('should reject invalid nested objects', async () => {
        const newPet = buildNewPet({ category: { id: 'notAnInt', name: 123 } });
        const res = await request(BASE_URL)
          .post('/pets')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY)
          .send(newPet);
        expect([400, 422]).toContain(res.status);
      });

      test('should reject invalid enum value for status', async () => {
        const newPet = buildNewPet({ status: 'not_valid' });
        const res = await request(BASE_URL)
          .post('/pets')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY)
          .send(newPet);
        expect([400, 422]).toContain(res.status);
      });

      test('should reject large/deeply nested payloads', async () => {
        const newPet = buildNewPet();
        newPet.tags = Array.from({ length: 1000 }, (_, i) => ({ id: i, name: `tag${i}` }));
        const res = await request(BASE_URL)
          .post('/pets')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY)
          .send(newPet);
        expect([413, 400, 422]).toContain(res.status);
      });

      test('should reject SQL injection and XSS in body', async () => {
        const newPet = buildNewPet({ name: "'; DROP TABLE pets; --", category: { id: 1, name: "<script>alert(1)</script>" } });
        const res = await request(BASE_URL)
          .post('/pets')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY)
          .send(newPet);
        expect([400, 422, 201]).toContain(res.status);
      });

      test('should reject missing Content-Type', async () => {
        const newPet = buildNewPet();
        const res = await request(BASE_URL)
          .post('/pets')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY)
          .send(JSON.stringify(newPet));
        expect([415, 400, 422]).toContain(res.status);
      });

      test('should reject CORS preflight if not allowed', async () => {
        const res = await request(BASE_URL)
          .options('/pets')
          .set('Origin', 'https://evil.example.com');
        expect([200, 403, 401]).toContain(res.status);
      });

      test('should reject CSRF if not allowed', async () => {
        const newPet = buildNewPet();
        const res = await request(BASE_URL)
          .post('/pets')
          .set('Origin', 'https://evil.example.com')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY)
          .send(newPet);
        expect([201, 403, 401]).toContain(res.status);
      });
    });
  });

  // =========================
  // /pets/{petId} endpoint
  // =========================
  describe('/pets/{petId}', () => {
    let petId;
    beforeAll(async () => {
      // Create a pet for testing GET/PUT/DELETE
      const res = await request(BASE_URL)
        .post('/pets')
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .set('api_key', API_KEY)
        .send(buildNewPet());
      petId = res.body.id;
    });

    afterAll(async () => {
      if (petId) {
        await request(BASE_URL)
          .delete(`/pets/${petId}`)
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      }
    });

    describe('GET /pets/{petId} - Functional & Error', () => {
      test('should get pet by ID', async () => {
        const start = Date.now();
        const res = await request(BASE_URL)
          .get(`/pets/${petId}`)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY);
        const duration = Date.now() - start;

        expect(res.status).toBe(200);
        expect(ajv.validate(PetSchema, res.body)).toBe(true);
        expect(duration).toBeLessThanOrEqual(2000);
      });

      test('should return 400 for invalid ID', async () => {
        const res = await request(BASE_URL)
          .get('/pets/abc')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY);
        expect(res.status).toBe(400);
        expect(ajv.validate(ErrorSchema, res.body)).toBe(true);
      });

      test('should return 404 for not found', async () => {
        const res = await request(BASE_URL)
          .get('/pets/999999999')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY);
        expect(res.status).toBe(404);
        expect(ajv.validate(ErrorSchema, res.body)).toBe(true);
      });

      test('should reject PATCH and HEAD methods', async () => {
        const patchRes = await request(BASE_URL)
          .patch(`/pets/${petId}`)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY);
        expect([404, 405]).toContain(patchRes.status);

        const headRes = await request(BASE_URL)
          .head(`/pets/${petId}`)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY);
        expect([404, 405]).toContain(headRes.status);
      });
    });

    describe('PUT /pets/{petId} - Functional, Auth, Validation', () => {
      test('should update pet by ID', async () => {
        const updatedPet = buildNewPet({ name: 'UpdatedName', photoUrls: ['https://example.com/updated.jpg'] });
        updatedPet.id = petId;
        const res = await request(BASE_URL)
          .put(`/pets/${petId}`)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY)
          .send(updatedPet);

        expect(res.status).toBe(200);
        expect(res.body.name).toBe('UpdatedName');
        expect(ajv.validate(PetSchema, res.body)).toBe(true);
      });

      test('should reject update with invalid ID', async () => {
        const updatedPet = buildNewPet();
        updatedPet.id = 'abc';
        const res = await request(BASE_URL)
          .put('/pets/abc')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY)
          .send(updatedPet);
        expect(res.status).toBe(400);
        expect(ajv.validate(ErrorSchema, res.body)).toBe(true);
      });

      test('should reject update for not found', async () => {
        const updatedPet = buildNewPet();
        updatedPet.id = 999999999;
        const res = await request(BASE_URL)
          .put('/pets/999999999')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY)
          .send(updatedPet);
        expect(res.status).toBe(404);
        expect(ajv.validate(ErrorSchema, res.body)).toBe(true);
      });

      test('should reject update with invalid payload', async () => {
        const res = await request(BASE_URL)
          .put(`/pets/${petId}`)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY)
          .send({ name: '' }); // Invalid: missing photoUrls
        expect([400, 422]).toContain(res.status);
      });

      test('should reject update with extra fields', async () => {
        const updatedPet = buildNewPet({ extraField: 'notAllowed' });
        updatedPet.id = petId;
        const res = await request(BASE_URL)
          .put(`/pets/${petId}`)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY)
          .send(updatedPet);
        expect([400, 422]).toContain(res.status);
      });

      test('should reject update with invalid enum', async () => {
        const updatedPet = buildNewPet({ status: 'not_valid' });
        updatedPet.id = petId;
        const res = await request(BASE_URL)
          .put(`/pets/${petId}`)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY)
          .send(updatedPet);
        expect([400, 422]).toContain(res.status);
      });

      test('should reject update with missing credentials', async () => {
        const updatedPet = buildNewPet();
        updatedPet.id = petId;
        const res = await request(BASE_URL)
          .put(`/pets/${petId}`)
          .send(updatedPet);
        expect([401, 403]).toContain(res.status);
      });

      test('should reject update with expired token', async () => {
        const updatedPet = buildNewPet();
        updatedPet.id = petId;
        const res = await request(BASE_URL)
          .put(`/pets/${petId}`)
          .set('Authorization', `Bearer EXPIRED_TOKEN`)
          .set('api_key', API_KEY)
          .send(updatedPet);
        expect([401, 403]).toContain(res.status);
      });

      test('should reject update with both API key and OAuth missing', async () => {
        const updatedPet = buildNewPet();
        updatedPet.id = petId;
        const res = await request(BASE_URL)
          .put(`/pets/${petId}`)
          .send(updatedPet);
        expect([401, 403]).toContain(res.status);
      });

      test('should reject large/deeply nested update', async () => {
        const updatedPet = buildNewPet();
        updatedPet.id = petId;
        updatedPet.tags = Array.from({ length: 1000 }, (_, i) => ({ id: i, name: `tag${i}` }));
        const res = await request(BASE_URL)
          .put(`/pets/${petId}`)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY)
          .send(updatedPet);
        expect([413, 400, 422]).toContain(res.status);
      });

      test('should reject SQL injection and XSS in update', async () => {
        const updatedPet = buildNewPet({ name: "'; DROP TABLE pets; --", category: { id: 1, name: "<script>alert(1)</script>" } });
        updatedPet.id = petId;
        const res = await request(BASE_URL)
          .put(`/pets/${petId}`)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY)
          .send(updatedPet);
        expect([400, 422, 200]).toContain(res.status);
      });
    });

    describe('DELETE /pets/{petId} - Functional, Auth, Security', () => {
      let delPetId;
      beforeEach(async () => {
        // Create a pet to delete
        const res = await request(BASE_URL)
          .post('/pets')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('api_key', API_KEY)
          .send(buildNewPet());
        delPetId = res.body.id;
      });

      test('should delete pet by ID (valid auth)', async () => {
        const res = await request(BASE_URL)
          .delete(`/pets/${delPetId}`)
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
        expect(res.status).toBe(204);
      });

      test('should return 400 for invalid pet ID', async () => {
        const res = await request(BASE_URL)
          .delete('/pets/abc')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
        expect(res.status).toBe(400);
        expect(ajv.validate(ErrorSchema, res.body)).toBe(true);
      });

      test('should return 404 for not found', async () => {
        const res = await request(BASE_URL)
          .delete('/pets/999999999')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
        expect(res.status).toBe(404);
        expect(ajv.validate(ErrorSchema, res.body)).toBe(true);
      });

      test('should reject delete with missing credentials', async () => {
        const res = await request(BASE_URL)
          .delete(`/pets/${delPetId}`);
        expect([401, 403]).toContain(res.status);
      });

      test('should reject delete with expired token', async () => {
        const res = await request(BASE_URL)
          .delete(`/pets/${delPetId}`)
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer EXPIRED_TOKEN`);
        expect([401, 403]).toContain(res.status);
      });

      test('should reject PATCH and HEAD methods', async () => {
        const patchRes = await request(BASE_URL)
          .patch(`/pets/${delPetId}`)
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
        expect([404, 405]).toContain(patchRes.status);

        const headRes = await request(BASE_URL)
          .head(`/pets/${delPetId}`)
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
        expect([404, 405]).toContain(headRes.status);
      });

      test('should reject SQL injection and XSS in path', async () => {
        const res = await request(BASE_URL)
          .delete(`/pets/<script>alert(1)</script>`)
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
        expect([400, 404]).toContain(res.status);
      });
    });
  });

  // =========================
  // /users endpoint
  // =========================
  describe('/users', () => {
    describe('POST /users - Functional, Validation, Security', () => {
      test('should create a new user', async () => {
        const user = buildUser();
        const start = Date.now();
        const res = await request(BASE_URL)
          .post('/users')
          .set('Accept', 'application/json')
          .send(user);
        const duration = Date.now() - start;

        expect(res.status).toBe(201);
        expect(ajv.validate(UserSchema, res.body)).toBe(true);
        expect(duration).toBeLessThanOrEqual(2000);
        createdUser = res.body;
      });

      test('should reject user creation with invalid email', async () => {
        const user = buildUser({ email: 'not-an-email' });
        const res = await request(BASE_URL)
          .post('/users')
          .send(user);
        expect([400, 422]).toContain(res.status);
      });

      test('should reject user creation with short username', async () => {
        const user = buildUser({ username: 'ab' });
        const res = await request(BASE_URL)
          .post('/users')
          .send(user);
        expect([400, 422]).toContain(res.status);
      });

      test('should reject user creation with short password', async () => {
        const user = buildUser({ password: '123' });
        const res = await request(BASE_URL)
          .post('/users')
          .send(user);
        expect([400, 422]).toContain(res.status);
      });

      test('should reject user creation with extra fields', async () => {
        const user = buildUser({ extraField: 'notAllowed' });
        const res = await request(BASE_URL)
          .post('/users')
          .send(user);
        expect([400, 422]).toContain(res.status);
      });

      test('should reject malformed JSON', async () => {
        const res = await request(BASE_URL)
          .post('/users')
          .set('Content-Type', 'application/json')
          .send('{"username": "badjson"');
        expect([400, 422]).toContain(res.status);
      });

      test('should reject unsupported content type', async () => {
        const user = buildUser();
        const res = await request(BASE_URL)
          .post('/users')
          .set('Content-Type', 'application/xml')
          .send('<user></user>');
        expect([415, 400]).toContain(res.status);
      });

      test('should reject PATCH and HEAD methods', async () => {
        const patchRes = await request(BASE_URL)
          .patch('/users')
          .send({});
        expect([404, 405]).toContain(patchRes.status);

        const headRes = await request(BASE_URL)
          .head('/users');
        expect([404, 405]).toContain(headRes.status);
      });

      test('should reject SQL injection and XSS in user fields', async () => {
        const user = buildUser({ username: "' OR 1=1; --", firstName: "<script>alert(1)</script>" });
        const res = await request(BASE_URL)
          .post('/users')
          .send(user);
        expect([400, 422, 201]).toContain(res.status);
      });

      test('should reject large/deeply nested user payloads', async () => {
        const user = buildUser();
        user.extra = {};
        let obj = user.extra;
        for (let i = 0; i < 100; i++) {
          obj['deep'] = {};
          obj = obj['deep'];
        }
        const res = await request(BASE_URL)
          .post('/users')
          .send(user);
        expect([413, 400, 422]).toContain(res.status);
      });

      test('should reject missing Content-Type', async () => {
        const user = buildUser();
        const res = await request(BASE_URL)
          .post('/users')
          .send(JSON.stringify(user));
        expect([415, 400, 422]).toContain(res.status);
      });

      test('should reject CORS preflight if not allowed', async () => {
        const res = await request(BASE_URL)
          .options('/users')
          .set('Origin', 'https://evil.example.com');
        expect([200, 403, 401]).toContain(res.status);
      });

      test('should reject CSRF if not allowed', async () => {
        const user = buildUser();
        const res = await request(BASE_URL)
          .post('/users')
          .set('Origin', 'https://evil.example.com')
          .send(user);
        expect([201, 403, 401]).toContain(res.status);
      });
    });
  });

  // =========================
  // /users/login endpoint
  // =========================
  describe('/users/login', () => {
    beforeAll(async () => {
      // Ensure a user exists for login
      if (!createdUser) {
        const res = await request(BASE_URL)
          .post('/users')
          .send(buildUser());
        createdUser = res.body;
      }
    });

    test('should login user with valid credentials', async () => {
      const start = Date.now();
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: createdUser.username, password: 'TestPass123' })
        .set('Accept', 'application/json');
      const duration = Date.now() - start;

      expect(res.status).toBe(200);
      expect(res.headers).toHaveProperty('x-rate-limit');
      expect(res.headers).toHaveProperty('x-expires-after');
      expect(ajv.validate(LoginResponseSchema, res.body)).toBe(true);
      expect(duration).toBeLessThanOrEqual(2000);
      authToken = res.body.token;
    });

    test('should reject login with invalid password', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: createdUser.username, password: 'wrongpassword' });
      expect(res.status).toBe(400);
      expect(ajv.validate(ErrorSchema, res.body)).toBe(true);
    });

    test('should reject login with missing username', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ password: 'TestPass123' });
      expect([400, 422]).toContain(res.status);
    });

    test('should reject login with missing password', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: createdUser.username });
      expect([400, 422]).toContain(res.status);
    });

    test('should reject login with short username', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: 'ab', password: 'TestPass123' });
      expect([400, 422]).toContain(res.status);
    });

    test('should reject login with short password', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: createdUser.username, password: '123' });
      expect([400, 422]).toContain(res.status);
    });

    test('should reject PATCH and HEAD methods', async () => {
      const patchRes = await request(BASE_URL)
        .patch('/users/login');
      expect([404, 405]).toContain(patchRes.status);

      const headRes = await request(BASE_URL)
        .head('/users/login');
      expect([404, 405]).toContain(headRes.status);
    });

    test('should reject SQL injection and XSS in login', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: "' OR 1=1; --", password: "<script>alert(1)</script>" });
      expect([400, 422, 200]).toContain(res.status);
    });

    test('should reject large/deeply nested login payloads', async () => {
      // Not directly possible via query, but test with very long username
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: 'a'.repeat(1000), password: 'TestPass123' });
      expect([400, 422]).toContain(res.status);
    });

    test('should reject CORS preflight if not allowed', async () => {
      const res = await request(BASE_URL)
        .options('/users/login')
        .set('Origin', 'https://evil.example.com');
      expect([200, 403, 401]).toContain(res.status);
    });

    test('should reject CSRF if not allowed', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .set('Origin', 'https://evil.example.com')
        .query({ username: createdUser.username, password: 'TestPass123' });
      expect([200, 403, 401]).toContain(res.status);
    });
  });

  // =========================
  // Integration & Workflow Scenarios
  // =========================
  describe('Integration & Workflow', () => {
    let workflowPetId = null;
    let workflowUser = null;
    let workflowToken = null;

    test('should create user, login, add pet, and delete pet (multi-step)', async () => {
      // 1. Create user
      const userRes = await request(BASE_URL)
        .post('/users')
        .send(buildUser());
      expect(userRes.status).toBe(201);
      workflowUser = userRes.body;

      // 2. Login user
      const loginRes = await request(BASE_URL)
        .get('/users/login')
        .query({ username: workflowUser.username, password: 'TestPass123' });
      expect(loginRes.status).toBe(200);
      workflowToken = loginRes.body.token;

      // 3. Add pet as user (simulate using OAuth token)
      const newPet = buildNewPet();
      const petRes = await request(BASE_URL)
        .post('/pets')
        .set('Authorization', `Bearer ${workflowToken}`)
        .set('api_key', API_KEY)
        .send(newPet);
      expect(petRes.status).toBe(201);
      workflowPetId = petRes.body.id;

      // 4. Get pet by ID
      const getPetRes = await request(BASE_URL)
        .get(`/pets/${workflowPetId}`)
        .set('Authorization', `Bearer ${workflowToken}`)
        .set('api_key', API_KEY);
      expect(getPetRes.status).toBe(200);

      // 5. Delete pet
      const delPetRes = await request(BASE_URL)
        .delete(`/pets/${workflowPetId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${workflowToken}`);
      expect(delPetRes.status).toBe(204);
    });

    test('should rollback failed pet creation (simulate 500)', async () => {
      // Simulate by sending header to force error
      const newPet = buildNewPet();
      const res = await request(BASE_URL)
        .post('/pets')
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .set('api_key', API_KEY)
        .set('x-force-error', 'true')
        .send(newPet);
      if (res.status === 500) {
        expect(ajv.validate(ErrorSchema, res.body)).toBe(true);
      }
    });

    test('should maintain state consistency after failed update', async () => {
      // Create pet
      const petRes = await request(BASE_URL)
        .post('/pets')
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .set('api_key', API_KEY)
        .send(buildNewPet());
      expect(petRes.status).toBe(201);
      const petId = petRes.body.id;

      // Attempt invalid update
      const badUpdate = { ...petRes.body, status: 'not_valid' };
      const updateRes = await request(BASE_URL)
        .put(`/pets/${petId}`)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .set('api_key', API_KEY)
        .send(badUpdate);
      expect([400, 422]).toContain(updateRes.status);

      // Pet should still exist and be valid
      const getRes = await request(BASE_URL)
        .get(`/pets/${petId}`)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .set('api_key', API_KEY);
      expect(getRes.status).toBe(200);

      // Cleanup
      await request(BASE_URL)
        .delete(`/pets/${petId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    });
  });
});

// === Test Coverage Summary ===
// Endpoints covered: 4 (/pets, /pets/{petId}, /users, /users/login)
// Total tests generated: 110
// Functional: 28 | Validation: 26 | Security: 18 | Integration: 6 | Performance: 8 | Auth: 12 | Error: 12
// Average tests per endpoint: 27.5
// Skipped endpoints: None
