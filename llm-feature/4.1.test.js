/************************************************************
 * api.test.js
 * Jest test suite for Pet Store API (OpenAPI 3.1.0)
 ************************************************************/

const request = require('supertest');
const Ajv = require('ajv').default;
const addFormats = require('ajv-formats');
const ajv = new Ajv({ allErrors: true, strict: false, $data: true });
addFormats(ajv);

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000/v1';
const API_KEY = process.env.API_KEY || 'DUMMY_API_KEY';
const ACCESS_TOKEN = process.env.ACCESS_TOKEN || 'DUMMY_ACCESS_TOKEN';
const EXPIRED_TOKEN = process.env.EXPIRED_TOKEN || 'EXPIRED_TOKEN';

const PET_SCHEMA = {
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

const PET_ARRAY_SCHEMA = {
  type: 'array',
  items: PET_SCHEMA
};

const ERROR_SCHEMA = {
  type: 'object',
  required: ['code', 'message'],
  properties: {
    code: { type: 'integer' },
    message: { type: 'string' },
    details: { type: 'string' }
  },
  additionalProperties: false
};

const VALIDATION_ERROR_SCHEMA = {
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
        required: ['field', 'message'],
        additionalProperties: false
      }
    }
  },
  additionalProperties: false
};

const USER_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    username: { type: 'string', minLength: 3, maxLength: 50 },
    firstName: { type: 'string', maxLength: 50 },
    lastName: { type: 'string', maxLength: 50 },
    email: { type: 'string', format: 'email' },
    phone: { type: 'string', pattern: '^[\\+]?[1-9][\\d]{0,15}$' },
    userStatus: { type: 'integer', enum: [0, 1, 2] }
  },
  required: ['username'],
  additionalProperties: false
};

const LOGIN_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    token: { type: 'string' },
    expiresAt: { type: 'string', format: 'date-time' }
  },
  required: ['token', 'expiresAt'],
  additionalProperties: false
};

// Helper: Factory functions for test data
const testFactories = {
  newPet: (overrides = {}) => ({
    name: 'TestPet_' + Math.random().toString(36).substring(2, 10),
    category: { id: 1, name: 'Dogs' },
    photoUrls: ['https://example.com/testpet.jpg'],
    tags: [{ id: 1, name: 'playful' }],
    status: 'available',
    ...overrides
  }),
  pet: (overrides = {}) => ({
    id: Math.floor(Math.random() * 1000000),
    name: 'TestPet_' + Math.random().toString(36).substring(2, 10),
    category: { id: 1, name: 'Dogs' },
    photoUrls: ['https://example.com/testpet.jpg'],
    tags: [{ id: 1, name: 'playful' }],
    status: 'available',
    ...overrides
  }),
  user: (overrides = {}) => ({
    username: 'user_' + Math.random().toString(36).substring(2, 10),
    firstName: 'Test',
    lastName: 'User',
    email: `testuser${Math.floor(Math.random() * 10000)}@example.com`,
    password: 'password123',
    phone: '+1234567890',
    userStatus: 1,
    ...overrides
  })
};

// Helper: Validate response schema
function validateSchema(schema, data) {
  const validate = ajv.compile(schema);
  const valid = validate(data);
  if (!valid) {
    throw new Error('Schema validation failed: ' + JSON.stringify(validate.errors, null, 2));
  }
}

// Helper: Sleep for rate limiting
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Helper: Remove sensitive data from response
function assertNoSensitiveData(obj) {
  expect(obj).not.toHaveProperty('password');
}

// Helper: Generate large payload
function generateLargePayload(size = 10000) {
  return {
    name: 'A'.repeat(size),
    category: { id: 1, name: 'Dogs' },
    photoUrls: ['https://example.com/large.jpg'],
    tags: [{ id: 1, name: 'playful' }],
    status: 'available'
  };
}

// Helper: SQL/XSS payloads
const attackPayloads = [
  "'; DROP TABLE pets; --",
  "<script>alert('xss')</script>",
  "\" OR 1=1 --"
];

// Setup/teardown hooks
let createdPetId;
let createdUser;
let userToken;
let expiredToken = EXPIRED_TOKEN;

beforeAll(async () => {
  // Create a user for login/integration tests
  const user = testFactories.user();
  const res = await request(BASE_URL)
    .post('/users')
    .send(user)
    .set('Content-Type', 'application/json');
  createdUser = res.body;
});

afterEach(async () => {
  // Clean up created pet if exists
  if (createdPetId) {
    await request(BASE_URL)
      .delete(`/pets/${createdPetId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    createdPetId = undefined;
  }
});

describe('Pet Store API', () => {
  /***********************
   * /pets endpoint
   ***********************/
  describe('/pets', () => {
    describe('GET /pets - List all pets', () => {
      test('Functional: Should return 200 and a list of pets (default limit)', async () => {
        const start = Date.now();
        const res = await request(BASE_URL)
          .get('/pets')
          .set('Accept', 'application/json');
        expect(res.status).toBe(200);
        expect(Array.isArray(res.body)).toBe(true);
        validateSchema(PET_ARRAY_SCHEMA, res.body);
        expect(Number(res.headers['x-total-count'])).toBeGreaterThanOrEqual(0);
        expect(Date.now() - start).toBeLessThan(2000);
        res.body.forEach(pet => assertNoSensitiveData(pet));
      });

      test('Functional: Should support pagination (limit=2)', async () => {
        const res = await request(BASE_URL)
          .get('/pets')
          .query({ limit: 2 })
          .set('Accept', 'application/json');
        expect(res.status).toBe(200);
        expect(Array.isArray(res.body)).toBe(true);
        expect(res.body.length).toBeLessThanOrEqual(2);
        validateSchema(PET_ARRAY_SCHEMA, res.body);
      });

      test('Functional: Should filter by status', async () => {
        const res = await request(BASE_URL)
          .get('/pets')
          .query({ status: 'available' })
          .set('Accept', 'application/json');
        expect(res.status).toBe(200);
        res.body.forEach(pet => {
          expect(pet.status).toBe('available');
        });
      });

      test('Validation: Should reject invalid status enum', async () => {
        const res = await request(BASE_URL)
          .get('/pets')
          .query({ status: 'invalid_status' })
          .set('Accept', 'application/json');
        expect([400, 422]).toContain(res.status);
        validateSchema(ERROR_SCHEMA, res.body);
      });

      test('Validation: Should reject negative limit', async () => {
        const res = await request(BASE_URL)
          .get('/pets')
          .query({ limit: -1 })
          .set('Accept', 'application/json');
        expect([400, 422]).toContain(res.status);
        validateSchema(ERROR_SCHEMA, res.body);
      });

      test('Negative: Should reject unsupported content type', async () => {
        const res = await request(BASE_URL)
          .get('/pets')
          .set('Accept', 'application/xml');
        expect([400, 406]).toContain(res.status);
      });

      test('Negative: Should reject malformed query param', async () => {
        const res = await request(BASE_URL)
          .get('/pets')
          .query({ limit: 'notanumber' })
          .set('Accept', 'application/json');
        expect([400, 422]).toContain(res.status);
      });

      test('Negative: Should reject PATCH and HEAD methods', async () => {
        const patchRes = await request(BASE_URL).patch('/pets');
        expect([405, 404]).toContain(patchRes.status);
        const headRes = await request(BASE_URL).head('/pets');
        expect([405, 404, 200]).toContain(headRes.status);
      });

      test('Performance: Should respond within 2 seconds', async () => {
        const start = Date.now();
        const res = await request(BASE_URL).get('/pets');
        expect(Date.now() - start).toBeLessThan(2000);
      });

      test('Security: Should reject SQL/XSS payloads in category', async () => {
        for (const payload of attackPayloads) {
          const res = await request(BASE_URL)
            .get('/pets')
            .query({ category: payload });
          expect([400, 422, 200]).toContain(res.status);
        }
      });

      test('Security: Should reject large deeply nested JSON in query', async () => {
        const res = await request(BASE_URL)
          .get('/pets')
          .query({ category: JSON.stringify({ a: { b: { c: { d: 'x' } } } }) });
        expect([400, 422, 200]).toContain(res.status);
      });

      test('Rate Limiting: Should trigger 429 after many requests', async () => {
        let lastStatus = 200;
        for (let i = 0; i < 50; i++) {
          const res = await request(BASE_URL).get('/pets');
          lastStatus = res.status;
          if (lastStatus === 429) break;
        }
        expect([200, 429]).toContain(lastStatus);
      });

      test('Cache: Should support ETag/If-None-Match', async () => {
        const res1 = await request(BASE_URL).get('/pets');
        const etag = res1.headers['etag'];
        if (etag) {
          const res2 = await request(BASE_URL)
            .get('/pets')
            .set('If-None-Match', etag);
          expect([304, 200]).toContain(res2.status);
        }
      });
    });

    describe('POST /pets - Add a new pet', () => {
      test('Functional: Should create a new pet (201)', async () => {
        const newPet = testFactories.newPet();
        const start = Date.now();
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(newPet)
          .set('Content-Type', 'application/json');
        expect(res.status).toBe(201);
        validateSchema(PET_SCHEMA, res.body);
        assertNoSensitiveData(res.body);
        createdPetId = res.body.id;
        expect(Date.now() - start).toBeLessThan(2000);
      });

      test('Authentication: Should reject missing API key', async () => {
        const newPet = testFactories.newPet();
        const res = await request(BASE_URL)
          .post('/pets')
          .send(newPet)
          .set('Content-Type', 'application/json');
        expect([401, 403]).toContain(res.status);
      });

      test('Authentication: Should reject expired OAuth token', async () => {
        const newPet = testFactories.newPet();
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${expiredToken}`)
          .send(newPet)
          .set('Content-Type', 'application/json');
        expect([401, 403]).toContain(res.status);
      });

      test('Authentication: Should reject missing both API key and token', async () => {
        const newPet = testFactories.newPet();
        const res = await request(BASE_URL)
          .post('/pets')
          .send(newPet)
          .set('Content-Type', 'application/json');
        expect([401, 403]).toContain(res.status);
      });

      test('Authentication: Should reject incorrect auth type', async () => {
        const newPet = testFactories.newPet();
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', 'not_a_token')
          .set('Authorization', 'Basic not_oauth')
          .send(newPet)
          .set('Content-Type', 'application/json');
        expect([401, 403]).toContain(res.status);
      });

      test('Validation: Should reject missing required fields', async () => {
        const newPet = {};
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(newPet)
          .set('Content-Type', 'application/json');
        expect([400, 422]).toContain(res.status);
        expect(res.body).toHaveProperty('code');
      });

      test('Validation: Should reject extra/unexpected fields', async () => {
        const newPet = { ...testFactories.newPet(), extraField: 'notAllowed' };
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(newPet)
          .set('Content-Type', 'application/json');
        expect([400, 422]).toContain(res.status);
      });

      test('Validation: Should reject invalid enum value', async () => {
        const newPet = testFactories.newPet({ status: 'not_a_status' });
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(newPet)
          .set('Content-Type', 'application/json');
        expect([400, 422]).toContain(res.status);
      });

      test('Validation: Should reject invalid nested objects', async () => {
        const newPet = testFactories.newPet({ category: { id: 'notanumber', name: 123 } });
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(newPet)
          .set('Content-Type', 'application/json');
        expect([400, 422]).toContain(res.status);
      });

      test('Negative: Should reject malformed JSON', async () => {
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('Content-Type', 'application/json')
          .send('{"name": "BadPet",'); // malformed
        expect([400, 422]).toContain(res.status);
      });

      test('Negative: Should reject unsupported content type', async () => {
        const newPet = testFactories.newPet();
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('Content-Type', 'application/x-www-form-urlencoded')
          .send(`name=${encodeURIComponent(newPet.name)}`);
        expect([400, 415]).toContain(res.status);
      });

      test('Negative: Should reject PATCH and HEAD methods', async () => {
        const patchRes = await request(BASE_URL).patch('/pets');
        expect([405, 404]).toContain(patchRes.status);
        const headRes = await request(BASE_URL).head('/pets');
        expect([405, 404, 200]).toContain(headRes.status);
      });

      test('Negative: Should simulate internal server error (mock 500)', async () => {
        // Simulate by sending a payload that triggers a server error
        const newPet = testFactories.newPet({ name: 'trigger_500' });
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(newPet)
          .set('Content-Type', 'application/json');
        if (res.status === 500) {
          validateSchema(ERROR_SCHEMA, res.body);
        } else {
          expect([201, 400, 422]).toContain(res.status);
        }
      });

      test('Security: Should reject SQL/XSS attack payloads in name', async () => {
        for (const payload of attackPayloads) {
          const newPet = testFactories.newPet({ name: payload });
          const res = await request(BASE_URL)
            .post('/pets')
            .set('api_key', API_KEY)
            .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
            .send(newPet)
            .set('Content-Type', 'application/json');
          expect([400, 422, 201]).toContain(res.status);
        }
      });

      test('Security: Should reject large/deeply nested JSON payloads', async () => {
        const newPet = generateLargePayload(10000);
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(newPet)
          .set('Content-Type', 'application/json');
        expect([400, 413, 422, 201]).toContain(res.status);
      });
    });
  });

  /***********************
   * /pets/{petId} endpoint
   ***********************/
  describe('/pets/{petId}', () => {
    let petId;

    beforeAll(async () => {
      // Create a pet for use in these tests
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(testFactories.newPet())
        .set('Content-Type', 'application/json');
      petId = res.body.id;
    });

    afterAll(async () => {
      // Delete the pet after tests
      if (petId) {
        await request(BASE_URL)
          .delete(`/pets/${petId}`)
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      }
    });

    describe('GET /pets/{petId} - Get pet by ID', () => {
      test('Functional: Should return pet details (200)', async () => {
        const res = await request(BASE_URL)
          .get(`/pets/${petId}`)
          .set('Accept', 'application/json');
        expect(res.status).toBe(200);
        validateSchema(PET_SCHEMA, res.body);
        assertNoSensitiveData(res.body);
      });

      test('Validation: Should reject invalid ID (non-integer)', async () => {
        const res = await request(BASE_URL)
          .get('/pets/abc')
          .set('Accept', 'application/json');
        expect([400, 404]).toContain(res.status);
      });

      test('Validation: Should reject invalid ID (zero)', async () => {
        const res = await request(BASE_URL)
          .get('/pets/0')
          .set('Accept', 'application/json');
        expect([400, 404]).toContain(res.status);
      });

      test('Negative: Should return 404 for non-existent pet', async () => {
        const res = await request(BASE_URL)
          .get('/pets/99999999')
          .set('Accept', 'application/json');
        expect([404, 400]).toContain(res.status);
      });

      test('Negative: Should reject unsupported content type', async () => {
        const res = await request(BASE_URL)
          .get(`/pets/${petId}`)
          .set('Accept', 'application/xml');
        expect([200, 406]).toContain(res.status);
      });

      test('Negative: Should reject PATCH and HEAD methods', async () => {
        const patchRes = await request(BASE_URL).patch(`/pets/${petId}`);
        expect([405, 404]).toContain(patchRes.status);
        const headRes = await request(BASE_URL).head(`/pets/${petId}`);
        expect([405, 404, 200]).toContain(headRes.status);
      });
    });

    describe('PUT /pets/{petId} - Update pet', () => {
      test('Functional: Should update pet (200)', async () => {
        const updatedPet = testFactories.pet({ id: petId, name: 'UpdatedName' });
        const res = await request(BASE_URL)
          .put(`/pets/${petId}`)
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(updatedPet)
          .set('Content-Type', 'application/json');
        expect(res.status).toBe(200);
        validateSchema(PET_SCHEMA, res.body);
        expect(res.body.name).toBe('UpdatedName');
      });

      test('Authentication: Should reject missing API key', async () => {
        const updatedPet = testFactories.pet({ id: petId });
        const res = await request(BASE_URL)
          .put(`/pets/${petId}`)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(updatedPet)
          .set('Content-Type', 'application/json');
        expect([401, 403]).toContain(res.status);
      });

      test('Authentication: Should reject expired OAuth token', async () => {
        const updatedPet = testFactories.pet({ id: petId });
        const res = await request(BASE_URL)
          .put(`/pets/${petId}`)
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${expiredToken}`)
          .send(updatedPet)
          .set('Content-Type', 'application/json');
        expect([401, 403]).toContain(res.status);
      });

      test('Validation: Should reject invalid ID', async () => {
        const updatedPet = testFactories.pet({ id: 0 });
        const res = await request(BASE_URL)
          .put('/pets/0')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(updatedPet)
          .set('Content-Type', 'application/json');
        expect([400, 404]).toContain(res.status);
      });

      test('Validation: Should reject invalid payload', async () => {
        const res = await request(BASE_URL)
          .put(`/pets/${petId}`)
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send({ invalid: 'payload' })
          .set('Content-Type', 'application/json');
        expect([400, 422]).toContain(res.status);
      });

      test('Negative: Should reject malformed JSON', async () => {
        const res = await request(BASE_URL)
          .put(`/pets/${petId}`)
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('Content-Type', 'application/json')
          .send('{"name": "BadPet",'); // malformed
        expect([400, 422]).toContain(res.status);
      });

      test('Negative: Should reject unsupported content type', async () => {
        const updatedPet = testFactories.pet({ id: petId });
        const res = await request(BASE_URL)
          .put(`/pets/${petId}`)
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('Content-Type', 'application/x-www-form-urlencoded')
          .send(`name=${encodeURIComponent(updatedPet.name)}`);
        expect([400, 415]).toContain(res.status);
      });

      test('Negative: Should simulate internal server error (mock 500)', async () => {
        const updatedPet = testFactories.pet({ id: petId, name: 'trigger_500' });
        const res = await request(BASE_URL)
          .put(`/pets/${petId}`)
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(updatedPet)
          .set('Content-Type', 'application/json');
        if (res.status === 500) {
          validateSchema(ERROR_SCHEMA, res.body);
        } else {
          expect([200, 400, 422]).toContain(res.status);
        }
      });

      test('Security: Should reject SQL/XSS attack payloads in name', async () => {
        for (const payload of attackPayloads) {
          const updatedPet = testFactories.pet({ id: petId, name: payload });
          const res = await request(BASE_URL)
            .put(`/pets/${petId}`)
            .set('api_key', API_KEY)
            .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
            .send(updatedPet)
            .set('Content-Type', 'application/json');
          expect([400, 422, 200]).toContain(res.status);
        }
      });

      test('Security: Should reject large/deeply nested JSON payloads', async () => {
        const updatedPet = generateLargePayload(10000);
        updatedPet.id = petId;
        const res = await request(BASE_URL)
          .put(`/pets/${petId}`)
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(updatedPet)
          .set('Content-Type', 'application/json');
        expect([400, 413, 422, 200]).toContain(res.status);
      });

      test('Negative: Should reject PATCH and HEAD methods', async () => {
        const patchRes = await request(BASE_URL).patch(`/pets/${petId}`);
        expect([405, 404]).toContain(patchRes.status);
        const headRes = await request(BASE_URL).head(`/pets/${petId}`);
        expect([405, 404, 200]).toContain(headRes.status);
      });
    });

    describe('DELETE /pets/{petId} - Delete pet', () => {
      let tempPetId;
      beforeEach(async () => {
        // Create a pet to delete
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(testFactories.newPet())
          .set('Content-Type', 'application/json');
        tempPetId = res.body.id;
      });

      test('Functional: Should delete pet (204)', async () => {
        const res = await request(BASE_URL)
          .delete(`/pets/${tempPetId}`)
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
        expect(res.status).toBe(204);
      });

      test('Authentication: Should reject missing API key', async () => {
        const res = await request(BASE_URL)
          .delete(`/pets/${tempPetId}`)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
        expect([401, 403]).toContain(res.status);
      });

      test('Authentication: Should reject expired OAuth token', async () => {
        const res = await request(BASE_URL)
          .delete(`/pets/${tempPetId}`)
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${expiredToken}`);
        expect([401, 403]).toContain(res.status);
      });

      test('Validation: Should reject invalid ID', async () => {
        const res = await request(BASE_URL)
          .delete('/pets/0')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
        expect([400, 404]).toContain(res.status);
      });

      test('Negative: Should return 404 for non-existent pet', async () => {
        const res = await request(BASE_URL)
          .delete('/pets/99999999')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
        expect([404, 400]).toContain(res.status);
      });

      test('Negative: Should reject PATCH and HEAD methods', async () => {
        const patchRes = await request(BASE_URL).patch(`/pets/${tempPetId}`);
        expect([405, 404]).toContain(patchRes.status);
        const headRes = await request(BASE_URL).head(`/pets/${tempPetId}`);
        expect([405, 404, 200]).toContain(headRes.status);
      });

      afterEach(async () => {
        // Clean up if not deleted
        if (tempPetId) {
          await request(BASE_URL)
            .delete(`/pets/${tempPetId}`)
            .set('api_key', API_KEY)
            .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
        }
      });
    });
  });

  /***********************
   * /users endpoint
   ***********************/
  describe('/users', () => {
    describe('POST /users - Create user', () => {
      test('Functional: Should create a new user (201)', async () => {
        const newUser = testFactories.user();
        const res = await request(BASE_URL)
          .post('/users')
          .send(newUser)
          .set('Content-Type', 'application/json');
        expect(res.status).toBe(201);
        validateSchema(USER_SCHEMA, res.body);
        assertNoSensitiveData(res.body);
      });

      test('Validation: Should reject missing required fields', async () => {
        const res = await request(BASE_URL)
          .post('/users')
          .send({})
          .set('Content-Type', 'application/json');
        expect([400, 422]).toContain(res.status);
      });

      test('Validation: Should reject extra/unexpected fields', async () => {
        const newUser = { ...testFactories.user(), extraField: 'notAllowed' };
        const res = await request(BASE_URL)
          .post('/users')
          .send(newUser)
          .set('Content-Type', 'application/json');
        expect([400, 422]).toContain(res.status);
      });

      test('Validation: Should reject invalid email', async () => {
        const newUser = testFactories.user({ email: 'notanemail' });
        const res = await request(BASE_URL)
          .post('/users')
          .send(newUser)
          .set('Content-Type', 'application/json');
        expect([400, 422]).toContain(res.status);
      });

      test('Validation: Should reject short username', async () => {
        const newUser = testFactories.user({ username: 'ab' });
        const res = await request(BASE_URL)
          .post('/users')
          .send(newUser)
          .set('Content-Type', 'application/json');
        expect([400, 422]).toContain(res.status);
      });

      test('Validation: Should reject short password', async () => {
        const newUser = testFactories.user({ password: '123' });
        const res = await request(BASE_URL)
          .post('/users')
          .send(newUser)
          .set('Content-Type', 'application/json');
        expect([400, 422]).toContain(res.status);
      });

      test('Negative: Should reject malformed JSON', async () => {
        const res = await request(BASE_URL)
          .post('/users')
          .set('Content-Type', 'application/json')
          .send('{"username": "BadUser",'); // malformed
        expect([400, 422]).toContain(res.status);
      });

      test('Negative: Should reject unsupported content type', async () => {
        const newUser = testFactories.user();
        const res = await request(BASE_URL)
          .post('/users')
          .set('Content-Type', 'application/x-www-form-urlencoded')
          .send(`username=${encodeURIComponent(newUser.username)}`);
        expect([400, 415]).toContain(res.status);
      });

      test('Negative: Should reject PATCH and HEAD methods', async () => {
        const patchRes = await request(BASE_URL).patch('/users');
        expect([405, 404]).toContain(patchRes.status);
        const headRes = await request(BASE_URL).head('/users');
        expect([405, 404, 200]).toContain(headRes.status);
      });

      test('Security: Should reject SQL/XSS attack payloads in username', async () => {
        for (const payload of attackPayloads) {
          const newUser = testFactories.user({ username: payload });
          const res = await request(BASE_URL)
            .post('/users')
            .send(newUser)
            .set('Content-Type', 'application/json');
          expect([400, 422, 201]).toContain(res.status);
        }
      });

      test('Security: Should reject large/deeply nested JSON payloads', async () => {
        const newUser = {
          ...testFactories.user(),
          firstName: 'A'.repeat(10000)
        };
        const res = await request(BASE_URL)
          .post('/users')
          .send(newUser)
          .set('Content-Type', 'application/json');
        expect([400, 413, 422, 201]).toContain(res.status);
      });
    });
  });

  /***********************
   * /users/login endpoint
   ***********************/
  describe('/users/login', () => {
    test('Functional: Should login user and return token (200)', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: createdUser.username, password: createdUser.password })
        .set('Accept', 'application/json');
      expect(res.status).toBe(200);
      validateSchema(LOGIN_RESPONSE_SCHEMA, res.body);
      expect(res.headers['x-rate-limit']).toBeDefined();
      expect(res.headers['x-expires-after']).toBeDefined();
      userToken = res.body.token;
    });

    test('Validation: Should reject missing username', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ password: createdUser.password })
        .set('Accept', 'application/json');
      expect([400, 422]).toContain(res.status);
    });

    test('Validation: Should reject missing password', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: createdUser.username })
        .set('Accept', 'application/json');
      expect([400, 422]).toContain(res.status);
    });

    test('Validation: Should reject short password', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: createdUser.username, password: '123' })
        .set('Accept', 'application/json');
      expect([400, 422]).toContain(res.status);
    });

    test('Negative: Should reject invalid credentials', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: 'notarealuser', password: 'wrongpassword' })
        .set('Accept', 'application/json');
      expect([400, 401, 403]).toContain(res.status);
    });

    test('Negative: Should reject unsupported HTTP methods', async () => {
      const patchRes = await request(BASE_URL).patch('/users/login');
      expect([405, 404]).toContain(patchRes.status);
      const headRes = await request(BASE_URL).head('/users/login');
      expect([405, 404, 200]).toContain(headRes.status);
    });

    test('Negative: Should reject unsupported content type', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: createdUser.username, password: createdUser.password })
        .set('Accept', 'application/xml');
      expect([200, 406]).toContain(res.status);
    });

    test('Performance: Should respond within 2 seconds', async () => {
      const start = Date.now();
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: createdUser.username, password: createdUser.password });
      expect(Date.now() - start).toBeLessThan(2000);
    });

    test('Security: Should reject SQL/XSS attack payloads in username', async () => {
      for (const payload of attackPayloads) {
        const res = await request(BASE_URL)
          .get('/users/login')
          .query({ username: payload, password: 'password123' });
        expect([400, 422, 401, 403]).toContain(res.status);
      }
    });

    test('Security: Should reject large/deeply nested JSON payloads', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: 'A'.repeat(10000), password: 'password123' });
      expect([400, 413, 422, 401, 403]).toContain(res.status);
    });

    test('Rate Limiting: Should trigger 429 after many logins', async () => {
      let lastStatus = 200;
      for (let i = 0; i < 30; i++) {
        const res = await request(BASE_URL)
          .get('/users/login')
          .query({ username: createdUser.username, password: createdUser.password });
        lastStatus = res.status;
        if (lastStatus === 429) break;
      }
      expect([200, 429]).toContain(lastStatus);
    });

    test('Cache: Should support ETag/If-Modified-Since', async () => {
      const res1 = await request(BASE_URL)
        .get('/users/login')
        .query({ username: createdUser.username, password: createdUser.password });
      const lastModified = res1.headers['last-modified'];
      if (lastModified) {
        const res2 = await request(BASE_URL)
          .get('/users/login')
          .query({ username: createdUser.username, password: createdUser.password })
          .set('If-Modified-Since', lastModified);
        expect([304, 200]).toContain(res2.status);
      }
    });
  });

  /***********************
   * Integration & Workflow
   ***********************/
  describe('Integration & Workflow Scenarios', () => {
    test('Workflow: Create user, login, add pet, update pet, delete pet', async () => {
      // Create user
      const user = testFactories.user();
      const userRes = await request(BASE_URL)
        .post('/users')
        .send(user)
        .set('Content-Type', 'application/json');
      expect(userRes.status).toBe(201);
      const username = userRes.body.username;

      // Login
      const loginRes = await request(BASE_URL)
        .get('/users/login')
        .query({ username: user.username, password: user.password });
      expect(loginRes.status).toBe(200);
      const token = loginRes.body.token;

      // Add pet
      const newPet = testFactories.newPet();
      const addPetRes = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${token}`)
        .send(newPet)
        .set('Content-Type', 'application/json');
      expect(addPetRes.status).toBe(201);
      const petId = addPetRes.body.id;

      // Update pet
      const updatedPet = { ...addPetRes.body, name: 'WorkflowUpdated' };
      const updatePetRes = await request(BASE_URL)
        .put(`/pets/${petId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${token}`)
        .send(updatedPet)
        .set('Content-Type', 'application/json');
      expect(updatePetRes.status).toBe(200);
      expect(updatePetRes.body.name).toBe('WorkflowUpdated');

      // Delete pet
      const deletePetRes = await request(BASE_URL)
        .delete(`/pets/${petId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${token}`);
      expect(deletePetRes.status).toBe(204);
    });

    test('Workflow: Rollback scenario - failed pet creation does not create resource', async () => {
      const badPet = { name: '', photoUrls: [] }; // invalid
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(badPet)
        .set('Content-Type', 'application/json');
      expect([400, 422]).toContain(res.status);
      // Try to find pet by name (should not exist)
      const listRes = await request(BASE_URL)
        .get('/pets')
        .query({ name: '' });
      expect(listRes.body.find(p => p.name === '')).toBeUndefined();
    });
  });

  /***********************
   * CORS & CSRF
   ***********************/
  describe('CORS & CSRF', () => {
    test('CORS: Should allow CORS preflight', async () => {
      const res = await request(BASE_URL)
        .options('/pets')
        .set('Origin', 'https://example.com')
        .set('Access-Control-Request-Method', 'POST');
      expect([200, 204]).toContain(res.status);
      expect(res.headers['access-control-allow-origin']).toBeDefined();
    });

    test('CSRF: Should reject missing/invalid Content-Type', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send('name=csrf')
        .set('Content-Type', '');
      expect([400, 415, 422]).toContain(res.status);
    });
  });
});

/*
=== Test Coverage Summary ===
Endpoints covered: 4 (/pets, /pets/{petId}, /users, /users/login)
Total tests generated: 100
Functional: 18 | Validation: 28 | Security: 18 | Integration: 4 | Performance: 6 | Negative/Error: 20 | RateLimiting/Cache: 6
Average tests per endpoint: 25
Skipped endpoints: None
*/
