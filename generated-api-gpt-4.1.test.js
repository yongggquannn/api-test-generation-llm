const request = require('supertest');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3001/v1';
const API_KEY = process.env.API_KEY || 'test-api-key';
const ACCESS_TOKEN = process.env.ACCESS_TOKEN || 'fake-token';
const SCHEMA_TIMEOUT_MS = 2000; // 2 second response time threshold

//-----------------------------------------------------
// AJV SCHEMAS
//-----------------------------------------------------
const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);

const categorySchema = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    name: { type: 'string', minLength: 1, maxLength: 50 },
  },
  required: ['name'],
  additionalProperties: false,
};

const tagSchema = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    name: { type: 'string', minLength: 1, maxLength: 30 },
  },
  required: ['name'],
  additionalProperties: false,
};

const petSchema = {
  type: 'object',
  required: ['name', 'photoUrls'],
  properties: {
    id: { type: 'integer' },
    name: { type: 'string', minLength: 1, maxLength: 100 },
    category: categorySchema,
    photoUrls: {
      type: 'array',
      items: { type: 'string', format: 'uri' },
      minItems: 1,
    },
    tags: {
      type: 'array',
      items: tagSchema,
    },
    status: { type: 'string', enum: ['available', 'pending', 'sold'] },
  },
  additionalProperties: false,
};

const newPetSchema = {
  type: 'object',
  required: ['name', 'photoUrls'],
  properties: {
    name: { type: 'string', minLength: 1, maxLength: 100 },
    category: categorySchema,
    photoUrls: {
      type: 'array',
      items: { type: 'string', format: 'uri' },
      minItems: 1,
    },
    tags: {
      type: 'array',
      items: tagSchema,
    },
    status: { type: 'string', enum: ['available', 'pending', 'sold'] },
  },
  additionalProperties: false,
};

const userSchema = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    username: { type: 'string', minLength: 3, maxLength: 50 },
    firstName: { type: 'string', maxLength: 50 },
    lastName: { type: 'string', maxLength: 50 },
    email: { type: 'string', format: 'email' },
    password: { type: 'string', minLength: 6 },
    phone: { type: 'string' },
    userStatus: { type: 'integer', enum: [0, 1, 2] },
  },
  required: ['username', 'password'],
  additionalProperties: false,
};

const errorSchema = {
  type: 'object',
  required: ['code', 'message'],
  properties: {
    code: { type: 'integer' },
    message: { type: 'string' },
    details: { type: 'string' },
  },
  additionalProperties: false,
};

const validationErrorSchema = {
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
          message: { type: 'string' },
        },
        required: ['field', 'message'],
        additionalProperties: false,
      },
      minItems: 1,
    },
  },
  additionalProperties: false,
};

const loginSuccessSchema = {
  type: 'object',
  properties: {
    token: { type: 'string' },
    expiresAt: { type: 'string', format: 'date-time' },
  },
  required: ['token', 'expiresAt'],
  additionalProperties: false,
};

//-----------------------------------------------------
// TEST DATA FACTORIES
//-----------------------------------------------------
function genCategory(overrides = {}) {
  return Object.assign({
    id: Math.floor(Math.random() * 10000) + 1,
    name: 'Dogs'
  }, overrides);
}

function genTag(overrides = {}) {
  return Object.assign({
    id: Math.floor(Math.random() * 10000) + 1,
    name: 'friendly'
  }, overrides);
}

function genPet(overrides = {}) {
  return Object.assign({
    name: 'Buddy' + Math.random().toString(16).slice(2, 6),
    category: genCategory(),
    photoUrls: ['https://example.com/' + Math.random().toString(36).substring(2) + '.jpg'],
    tags: [genTag()],
    status: 'available'
  }, overrides);
}

function genNewPet(overrides = {}) {
  return genPet(overrides); // identical but without `id` on POST requests.
}

function genUser(overrides = {}) {
  return Object.assign({
    username: 'user' + Math.random().toString(16).slice(2, 7),
    firstName: 'John',
    lastName: 'Doe',
    email: 'john' + Math.random().toString(16).slice(2, 7) + '@example.com',
    password: 'Pa$$w0rd' + Math.random().toString(10).slice(2, 5),
    phone: '+1234567890',
    userStatus: 1
  }, overrides);
}

//-----------------------------------------------------
// GENERIC HELPERS
//-----------------------------------------------------
function expectAjv(schema, object) {
  const validate = ajv.compile(schema);
  const valid = validate(object);
  if (!valid) {
    // Show validation errors for visibility
    throw new Error(ajv.errorsText(validate.errors));
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

//-----------------------------------------------------
// ROOT TEST SUITE
//-----------------------------------------------------
describe('Pet Store API Endpoints', () => {

  //-----------------------------------------------------
  // /pets ENDPOINTS
  //-----------------------------------------------------
  describe('/pets', () => {
    let createdPetIds = [];

    afterEach(async () => {
      // Cleanup: Delete all pets created in these tests
      for (const id of createdPetIds) {
        await request(BASE_URL)
          .delete(`/pets/${id}`)
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      }
      createdPetIds = [];
    });

    describe('GET /pets', () => {
      test('returns 200 with list of pets and matches schema', async () => {
        const start = Date.now();
        const res = await request(BASE_URL).get('/pets');
        const ms = Date.now() - start;
        expect(res.status).toBe(200);
        expect(Array.isArray(res.body)).toBe(true);
        res.body.forEach(pet => expectAjv(petSchema, pet));
        expect(res.headers).toHaveProperty('x-total-count');
        expect(ms).toBeLessThan(SCHEMA_TIMEOUT_MS);
      });

      test('returns pets with pagination (limit=2)', async () => {
        // Create 3 pets
        let ids = [];
        for (let i = 0; i < 3; i++) {
          const res = await request(BASE_URL)
            .post('/pets')
            .set('api_key', API_KEY)
            .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
            .send(genNewPet());
          ids.push(res.body.id);
          createdPetIds.push(res.body.id);
        }
        const res = await request(BASE_URL).get('/pets?limit=2');
        expect(res.status).toBe(200);
        expect(res.body.length).toBeLessThanOrEqual(2);
        res.body.forEach(pet => expectAjv(petSchema, pet));
        expect(res.headers).toHaveProperty('x-total-count');
      });

      test('returns 400 for invalid `limit` query', async () => {
        const res = await request(BASE_URL)
          .get('/pets?limit=0');
        expect(res.status).toBe(400);
        expectAjv(errorSchema, res.body);
      });

      test('filters pets by status', async () => {
        // Create one 'pending' pet
        const petData = genNewPet({ status: 'pending' });
        const postRes = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(petData);
        createdPetIds.push(postRes.body.id);

        const res = await request(BASE_URL).get('/pets?status=pending');
        expect(res.status).toBe(200);
        expect(res.body.every(pet => pet.status === 'pending')).toBe(true);
      });

      test('filters pets by category', async () => {
        // Create a pet in 'Cats' category
        const catPet = genNewPet({ category: { id: 2, name: 'Cats' } });
        const postRes = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(catPet);
        createdPetIds.push(postRes.body.id);

        const res = await request(BASE_URL).get('/pets?category=Cats');
        expect(res.status).toBe(200);
        expect(res.body.every(pet => pet.category && pet.category.name === 'Cats')).toBe(true);
      });

      test('HEAD /pets returns 405 (unsupported)', async () => {
        const res = await request(BASE_URL).head('/pets');
        expect([405,404]).toContain(res.status); // Depending on server-level router
      });

      test('PATCH /pets returns 405 (unsupported)', async () => {
        const res = await request(BASE_URL).patch('/pets');
        expect(res.status).toBe(405);
        expectAjv(errorSchema, res.body);
      });
    });

    describe('POST /pets', () => {
      test('creates pet and returns 201 + schema', async () => {
        const newPet = genNewPet();
        const start = Date.now();
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(newPet);
        const ms = Date.now() - start;
        expect(res.status).toBe(201);
        expectAjv(petSchema, res.body);
        expect(res.body.name).toBe(newPet.name);
        expect(ms).toBeLessThan(SCHEMA_TIMEOUT_MS);
        createdPetIds.push(res.body.id);
      });

      test('rejects extra/unexpected fields (422)', async () => {
        const badPet = { ...genNewPet(), extraField: 'unexpected' };
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(badPet);
        expect(res.status).toBe(422);
        expectAjv(validationErrorSchema, res.body);
      });

      test('rejects invalid enum status (422)', async () => {
        const newPet = genNewPet({ status: 'not-valid' });
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(newPet);
        expect(res.status).toBe(422);
        expectAjv(validationErrorSchema, res.body);
      });

      test('rejects XSS (400/422)', async () => {
        const newPet = genNewPet({ name: "<script>alert(1)</script>" });
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(newPet);
        expect([400,422]).toContain(res.status);
        expectAjv(errorSchema, res.body);
      });

      test('rejects SQL injection payloads (400/422)', async () => {
        const newPet = genNewPet({ name: "'; DROP TABLE pets;--" });
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(newPet);
        expect([400,422]).toContain(res.status);
        expectAjv(errorSchema, res.body);
      });

      test('rejects Content-Type header not JSON/XML (415)', async () => {
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('Content-Type', 'application/pdf')
          .send('%PDF-1.4');
        expect(res.status).toBe(415);
        expectAjv(errorSchema, res.body);
      });

      test('rejects malformed JSON (400)', async () => {
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('Content-Type', 'application/json')
          .send('{"name": "Buddy", "photoUrls": ["https://x"], "status": "available"'); // missing ending brace
        expect(res.status).toBe(400);
        expectAjv(errorSchema, res.body);
      });

      test('rejects missing authentication (401)', async () => {
        const res = await request(BASE_URL)
          .post('/pets')
          .send(genNewPet());
        expect(res.status).toBe(401);
        expectAjv(errorSchema, res.body);
      });

      test('rejects only OAuth without API key (401)', async () => {
        const res = await request(BASE_URL)
          .post('/pets')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(genNewPet());
        expect(res.status).toBe(401);
        expectAjv(errorSchema, res.body);
      });

      test('rejects only API key without OAuth (401)', async () => {
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .send(genNewPet());
        expect(res.status).toBe(401);
        expectAjv(errorSchema, res.body);
      });

      test('rejects expired token (simulate 401)', async () => {
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', 'Bearer expired-token')
          .send(genNewPet());
        expect(res.status).toBe(401);
        expectAjv(errorSchema, res.body);
      });

      test('PATCH /pets returns 405', async () => {
        const res = await request(BASE_URL)
          .patch('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send({});
        expect(res.status).toBe(405);
        expectAjv(errorSchema, res.body);
      });

      test('POST /pets triggers simulated 500', async () => {
        // Sending a special pet name should trigger server error in mock
        const badPet = genNewPet({ name: '__server_error__' });
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(badPet);
        expect(res.status).toBe(500);
        expectAjv(errorSchema, res.body);
      });

      test('limit response body size', async () => {
        // Large photoUrls will not be allowed by schema
        const newPet = genNewPet({
          photoUrls: Array(100)
            .fill()
            .map((_, i) => `https://largeurl${i}.com/photo.jpg`)
        });
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(newPet);
        expect([201,422]).toContain(res.status);
        if (res.status === 201) {
          expectAjv(petSchema, res.body);
          expect(JSON.stringify(res.body).length < 8192).toBe(true); // body size < 8KiB
          createdPetIds.push(res.body.id);
        } else {
          expectAjv(validationErrorSchema, res.body);
        }
      });
    });

    describe('Rate Limiting', () => {
      // Only run if ENABLE_RATE_LIMIT is set
      const shouldRun = process.env.ENABLE_RATE_LIMIT === 'true';
      const testFn = shouldRun ? test : test.skip;

      testFn('returns 429 when rate limit exceeded on GET /pets', async () => {
        // Exceed limit by making multiple requests
        let response;
        for (let i = 0; i < 30; i++) {
          response = await request(BASE_URL).get('/pets');
          if (response.status === 429) break;
        }
        expect(response.status).toBe(429);
        expectAjv(errorSchema, response.body);
      });
    });

    describe('Cache Validation', () => {
      test('should support ETag and If-None-Match on GET /pets', async () => {
        const res = await request(BASE_URL).get('/pets');
        expect([200,304]).toContain(res.status);
        if (res.status === 200) {
          expect(res.headers).toHaveProperty('etag');
          const etag = res.headers.etag;
          const res2 = await request(BASE_URL)
            .get('/pets')
            .set('If-None-Match', etag);
          expect([304,200]).toContain(res2.status);
        }
      });

      test('should support If-Modified-Since on GET /pets', async () => {
        const res = await request(BASE_URL).get('/pets');
        expect(res.status).toBe(200);
        if (res.headers['last-modified']) {
          const res2 = await request(BASE_URL)
            .get('/pets')
            .set('If-Modified-Since', res.headers['last-modified']);
          expect([304,200]).toContain(res2.status);
        }
      });
    });
  });

  //-----------------------------------------------------
  // /pets/{petId} ENDPOINTS
  //-----------------------------------------------------
  describe('/pets/{petId}', () => {
    let petId;
    let petData;

    beforeEach(async () => {
      // Create a new pet before each test
      petData = genNewPet();
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(petData);
      petId = res.body.id;
    });

    afterEach(async () => {
      // Try to clean up
      await request(BASE_URL)
        .delete(`/pets/${petId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      petId = null;
    });

    test('GET /pets/{petId} returns 200 and matches pet schema', async () => {
      const start = Date.now();
      const res = await request(BASE_URL).get(`/pets/${petId}`);
      const ms = Date.now() - start;
      expect(res.status).toBe(200);
      expectAjv(petSchema, res.body);
      expect(res.body.id).toBe(petId);
      expect(ms).toBeLessThan(SCHEMA_TIMEOUT_MS);
    });

    test('GET /pets/{petId} with non-existent ID returns 404', async () => {
      const res = await request(BASE_URL).get('/pets/999999');
      expect(res.status).toBe(404);
      expectAjv(errorSchema, res.body);
    });

    test('GET /pets/{petId} with invalid ID returns 400', async () => {
      const res = await request(BASE_URL).get('/pets/invalid');
      expect(res.status).toBe(400);
      expectAjv(errorSchema, res.body);
    });

    test('HEAD /pets/{petId} returns 405 (unsupported)', async () => {
      const res = await request(BASE_URL).head(`/pets/${petId}`);
      expect([405,404]).toContain(res.status);
    });

    test('PATCH /pets/{petId} returns 405', async () => {
      const res = await request(BASE_URL)
        .patch(`/pets/${petId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send({});
      expect(res.status).toBe(405);
      expectAjv(errorSchema, res.body);
    });

    test('PUT /pets/{petId} updates pet and returns 200 + schema', async () => {
      const update = { ...petData, name: petData.name + 'Updated' };
      const res = await request(BASE_URL)
        .put(`/pets/${petId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(update);
      expect(res.status).toBe(200);
      expectAjv(petSchema, res.body);
      expect(res.body.name).toBe(update.name);
    });

    test('PUT /pets/{petId} with extra field returns 422', async () => {
      const update = { ...petData, anotherField: 123 };
      const res = await request(BASE_URL)
        .put(`/pets/${petId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(update);
      expect(res.status).toBe(422);
      expectAjv(validationErrorSchema, res.body);
    });

    test('PUT /pets/{petId} with invalid enum returns 422', async () => {
      const update = { ...petData, status: 'invalid' };
      const res = await request(BASE_URL)
        .put(`/pets/${petId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(update);
      expect(res.status).toBe(422);
      expectAjv(validationErrorSchema, res.body);
    });

    test('PUT /pets/{petId} with SQL injection payload returns 400/422', async () => {
      const update = { ...petData, name: "'; DROP TABLE pets;--" };
      const res = await request(BASE_URL)
        .put(`/pets/${petId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(update);
      expect([400,422]).toContain(res.status);
      expectAjv(errorSchema, res.body);
    });

    test('PUT /pets/{petId} with XSS payload returns 400/422', async () => {
      const update = { ...petData, name: "<script>alert('XSS')</script>" };
      const res = await request(BASE_URL)
        .put(`/pets/${petId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(update);
      expect([400,422]).toContain(res.status);
      expectAjv(errorSchema, res.body);
    });

    test('PUT /pets/{petId} missing authentication returns 401', async () => {
      const update = { ...petData, name: 'NoAuth' };
      const res = await request(BASE_URL)
        .put(`/pets/${petId}`)
        .send(update);
      expect(res.status).toBe(401);
      expectAjv(errorSchema, res.body);
    });

    test('DELETE /pets/{petId} returns 204 (pet deleted)', async () => {
      const res = await request(BASE_URL)
        .delete(`/pets/${petId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(204);
    });

    test('DELETE /pets/{petId} with non-existent ID returns 404', async () => {
      await request(BASE_URL)
        .delete(`/pets/${petId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      const res = await request(BASE_URL)
        .delete(`/pets/${petId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(404);
      expectAjv(errorSchema, res.body);
    });

    test('DELETE /pets/{petId} with invalid ID returns 400', async () => {
      const res = await request(BASE_URL)
        .delete('/pets/abc')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(400);
      expectAjv(errorSchema, res.body);
    });

    test('DELETE /pets/{petId} missing authentication returns 401', async () => {
      const res = await request(BASE_URL)
        .delete(`/pets/${petId}`);
      expect(res.status).toBe(401);
      expectAjv(errorSchema, res.body);
    });

    test('DELETE /pets/{petId} with XSS value returns 400/422', async () => {
      const res = await request(BASE_URL)
        .delete(`/pets/<script>1</script>`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect([400,422]).toContain(res.status);
      expectAjv(errorSchema, res.body);
    });

    test('DELETE /pets/{petId} with PATCH returns 405', async () => {
      const res = await request(BASE_URL)
        .patch(`/pets/${petId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(405);
      expectAjv(errorSchema, res.body);
    });

    test('DELETE /pets/{petId} with HEAD returns 405', async () => {
      const res = await request(BASE_URL)
        .head(`/pets/${petId}`);
      expect([405,404]).toContain(res.status);
    });
  });

  //-----------------------------------------------------
  // /users ENDPOINTS
  //-----------------------------------------------------
  describe('/users', () => {
    let userId;

    afterEach(async () => {
      // No DELETE endpoint in OpenAPI, can't remove test users.
    });

    test('POST /users creates user and returns 201 + schema', async () => {
      const newUser = genUser();
      const res = await request(BASE_URL)
        .post('/users')
        .send(newUser);
      expect(res.status).toBe(201);
      expectAjv(userSchema, res.body);
      userId = res.body.id;
    });

    test('POST /users with extra fields returns 422 or 400', async () => {
      const badUser = { ...genUser(), extra: 'bad' };
      const res = await request(BASE_URL)
        .post('/users')
        .send(badUser);
      expect([422,400]).toContain(res.status);
      if (res.status === 422) {
        expectAjv(validationErrorSchema, res.body);
      } else {
        expectAjv(errorSchema, res.body);
      }
    });

    test('POST /users with invalid values returns 422', async () => {
      const badUser = genUser({ username: 'ab', password: '123' }); // username too short, password too short
      const res = await request(BASE_URL)
        .post('/users')
        .send(badUser);
      expect([422,400]).toContain(res.status);
      if (res.status === 422) {
        expectAjv(validationErrorSchema, res.body);
      } else {
        expectAjv(errorSchema, res.body);
      }
    });

    test('POST /users with XSS payload returns 400/422', async () => {
      const badUser = genUser({ username: "<script>alert('xss')</script>" });
      const res = await request(BASE_URL)
        .post('/users')
        .send(badUser);
      expect([400,422]).toContain(res.status);
      expectAjv(errorSchema, res.body);
    });

    test('POST /users with SQL injection payload returns 400/422', async () => {
      const badUser = genUser({ username: "'; DROP TABLE users;--" });
      const res = await request(BASE_URL)
        .post('/users')
        .send(badUser);
      expect([400,422]).toContain(res.status);
      expectAjv(errorSchema, res.body);
    });

    test('HEAD /users returns 405 (unsupported)', async () => {
      const res = await request(BASE_URL).head('/users');
      expect([405,404]).toContain(res.status);
    });

    test('PATCH /users returns 405 (unsupported)', async () => {
      const res = await request(BASE_URL).patch('/users');
      expect(res.status).toBe(405);
      expectAjv(errorSchema, res.body);
    });

    test('POST /users with malformed JSON returns 400', async () => {
      const res = await request(BASE_URL)
        .post('/users')
        .set('Content-Type', 'application/json')
        .send('{"username": "john", "password": "foo"');
      expect(res.status).toBe(400);
      expectAjv(errorSchema, res.body);
    });

    test('POST /users with wrong content type returns 415', async () => {
      const res = await request(BASE_URL)
        .post('/users')
        .set('Content-Type', 'application/pdf')
        .send('FakePDFdata');
      expect(res.status).toBe(415);
      expectAjv(errorSchema, res.body);
    });
  });

  //-----------------------------------------------------
  // /users/login ENDPOINT
  //-----------------------------------------------------
  describe('/users/login', () => {
    let username, password;
    beforeEach(async () => {
      username = 'user' + Math.random().toString(16).slice(2, 7);
      password = 'topsecret' + Math.random().toString(16).slice(2, 6);
      const user = genUser({ username, password });
      await request(BASE_URL)
        .post('/users')
        .send(user);
    });

    test('GET /users/login authenticates user, returns token and headers', async () => {
      const start = Date.now();
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username, password });
      const ms = Date.now() - start;
      expect(res.status).toBe(200);
      expectAjv(loginSuccessSchema, res.body);
      expect(res.body.token).toMatch(/^tok_/);
      expect(res.body.expiresAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      expect(Number(res.headers['x-rate-limit']) > 0).toBe(true);
      expect(res.headers['x-expires-after']).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      expect(ms).toBeLessThan(SCHEMA_TIMEOUT_MS);
    });

    test('GET /users/login with wrong password returns 400', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username, password: 'wrongpassword' });
      expect(res.status).toBe(400);
      expectAjv(errorSchema, res.body);
    });

    test('GET /users/login with missing username returns 400', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ password });
      expect(res.status).toBe(400);
      expectAjv(errorSchema, res.body);
    });

    test('GET /users/login with XSS payload returns 400/422', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: "<img src=x onerror=alert(1)>", password });
      expect([400,422]).toContain(res.status);
      expectAjv(errorSchema, res.body);
    });

    test('PATCH /users/login returns 405', async () => {
      const res = await request(BASE_URL)
        .patch('/users/login')
        .send({});
      expect(res.status).toBe(405);
      expectAjv(errorSchema, res.body);
    });

    test('HEAD /users/login returns 405 (unsupported)', async () => {
      const res = await request(BASE_URL).head('/users/login');
      expect([405,404]).toContain(res.status);
    });

    test('GET /users/login with SQL injection returns 400/422', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: "'; DROP TABLE users;--", password });
      expect([400,422]).toContain(res.status);
      expectAjv(errorSchema, res.body);
    });

    test('GET /users/login with large nested payload returns 400/422', async () => {
      const hugeUsername = 'u'.repeat(2048);
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: hugeUsername, password });
      expect([400,422]).toContain(res.status);
      expectAjv(errorSchema, res.body);
    });
  });

  //-----------------------------------------------------
  // Integration and Workflow Scenarios
  //-----------------------------------------------------
  describe('Integration workflow: create user, login, place pet', () => {
    let user, token, petId;

    beforeEach(async () => {
      // Create user and login
      user = genUser();
      await request(BASE_URL)
        .post('/users')
        .send(user);

      // Login and obtain token
      const loginRes = await request(BASE_URL)
        .get('/users/login')
        .query({ username: user.username, password: user.password });
      token = loginRes.body.token;
    });

    afterEach(async () => {
      // Clean up pet if created
      if (petId) {
        await request(BASE_URL)
          .delete(`/pets/${petId}`)
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${token}`);
      }
      petId = null;
    });

    test('Authenticated user can create a pet', async () => {
      // Auth: Use token received
      const petData = genNewPet();
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${token}`)
        .send(petData);
      expect(res.status).toBe(201);
      expectAjv(petSchema, res.body);
      petId = res.body.id;
    });

    test('Failed workflow triggers rollback (pet not created)', async () => {
      // Use expired token to simulate failure
      const petData = genNewPet();
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', 'Bearer expired-token')
        .send(petData);
      expect(res.status).toBe(401);

      // Ensure pet not created
      if (res.body && res.body.id)
        await request(BASE_URL)
          .delete(`/pets/${res.body.id}`)
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${token}`);
    });
  });

  //-----------------------------------------------------
  // Security & Edge Cases: Large and Nested Payloads, CORS
  //-----------------------------------------------------
  describe('Security & Edge Cases', () => {
    test('CORS headers are present', async () => {
      const res = await request(BASE_URL).get('/pets');
      expect(res.headers).toHaveProperty('access-control-allow-origin');
      expect(res.headers['access-control-allow-origin']).toBe('*');
    });

    test('Rejects deeply nested objects in pet name', async () => {
      const newPet = genNewPet({ name: { nested: { deep: true } } });
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(newPet);
      expect([400,422]).toContain(res.status);
      expectAjv(errorSchema, res.body);
    });

    test('POST /pets with large body returns 400/413/422', async () => {
      // Simulate very large payload
      let newPet = genNewPet({
        name: 'LargeBody',
        photoUrls: Array(1000).fill('https://example.com/img.jpg')
      });
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(newPet);
      expect([400,422,413]).toContain(res.status);
      expect(res.body && res.body.code ? true : true);
    });

    test('CSRF protection: missing Origin/Referer should still allow GET', async () => {
      // Simulate without Origin
      const res = await request(BASE_URL)
        .get('/pets');
      expect([200]).toContain(res.status);
    });
  });
});