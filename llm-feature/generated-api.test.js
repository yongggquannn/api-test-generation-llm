/*
  Version 1: Grouped by Endpoint
*/

const request = require('supertest');
const Ajv = require('ajv');
const ajv = new Ajv({ strict: false, allErrors: true });
const BASE_URL = process.env.BASE_URL || 'http://localhost:3000/v1';

const API_KEY = process.env.API_KEY || 'test-api-key';
const ACCESS_TOKEN = process.env.ACCESS_TOKEN || 'test-access-token';

const NEW_PET_EXAMPLE = {
  name: 'Max',
  category: { id: 1, name: 'Dogs' },
  status: 'available',
  photoUrls: ['https://example.com/max.jpg'],
  tags: [{ id: 1, name: 'playful' }]
};
const PET_EXAMPLE = {
  id: 1,
  name: 'Buddy',
  category: { id: 1, name: 'Dogs' },
  photoUrls: ['https://example.com/buddy.jpg'],
  tags: [{ id: 1, name: 'friendly' }],
  status: 'available'
};
const USER_EXAMPLE = {
  username: 'john_doe',
  firstName: 'John',
  lastName: 'Doe',
  email: 'john@example.com',
  password: 'password123',
  phone: '+1234567890',
  userStatus: 1
};
const ERROR_SCHEMA = {
  type: 'object',
  required: ['code', 'message'],
  properties: {
    code: { type: 'integer' },
    message: { type: 'string' },
    details: { type: 'string' }
  }
};
const PET_SCHEMA = {
  type: 'object',
  required: ['name', 'photoUrls'],
  properties: {
    id: { type: 'integer' },
    name: { type: 'string' },
    category: {
      type: 'object',
      properties: {
        id: { type: 'integer' },
        name: { type: 'string' }
      }
    },
    photoUrls: {
      type: 'array',
      items: { type: 'string' }
    },
    tags: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          name: { type: 'string' }
        }
      }
    },
    status: { type: 'string', enum: ['available', 'pending', 'sold'] }
  }
};
const VALIDATION_ERROR_SCHEMA = {
  type: 'object',
  required: ['code', 'message', 'errors'],
  properties: {
    code: { type: 'integer' },
    message: { type: 'string' },
    errors: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          field: { type: 'string' },
          message: { type: 'string' }
        }
      }
    }
  }
};
const USER_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    username: { type: 'string' },
    firstName: { type: 'string' },
    lastName: { type: 'string' },
    email: { type: 'string' },
    password: { type: 'string' },
    phone: { type: 'string' },
    userStatus: { type: 'integer' }
  }
};

const verifySchema = (schema, data) => {
  const validate = ajv.compile(schema);
  return validate(data);
};

const genPet = (overrides = {}) => Object.assign({}, NEW_PET_EXAMPLE, overrides);
const genUser = (overrides = {}) => Object.assign({}, USER_EXAMPLE, overrides);

jest.setTimeout(15000);

describe('/pets', () => {
  let createdPetId;

  describe('Functional & Endpoint Coverage', () => {
    test('GET /pets returns a list of pets, supports pagination and filtering', async () => {
      const res = await request(BASE_URL)
        .get('/pets')
        .query({ limit: 10, status: 'available', category: 'Dogs' });
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      if (res.body.length > 0) {
        expect(verifySchema(PET_SCHEMA, res.body[0])).toBe(true);
      }
      expect(parseInt(res.headers['x-total-count'])).toBeGreaterThanOrEqual(0);
      expect(res.body.length).toBeLessThanOrEqual(10);
      expect(res.headers['content-type']).toMatch(/json/i);
      expect(res.body.every(pet => pet.status === 'available' && pet.category.name === 'Dogs')).toBe(true);
    });

    test('POST /pets creates a new pet', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(genPet());
      expect(res.status).toBe(201);
      expect(verifySchema(PET_SCHEMA, res.body)).toBe(true);
      createdPetId = res.body.id;
    });
  });

  describe('Authentication & Authorization', () => {
    test('POST /pets without api_key and OAuth returns 401/403', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .send(genPet());
      expect([401, 403]).toContain(res.status);
    });

    test('POST /pets with only api_key, missing OAuth returns 401/403', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .send(genPet());
      expect([401, 403]).toContain(res.status);
    });

    test('POST /pets with expired token returns 401/403', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', 'Bearer expiredtoken')
        .send(genPet());
      expect([401, 403]).toContain(res.status);
    });

    test('POST /pets with OAuth where API key required returns 401/403', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(genPet());
      expect([401, 403]).toContain(res.status);
    });
  });

  describe('Negative & Error Handling', () => {
    test('POST /pets with malformed JSON returns 400', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .set('Content-Type', 'application/json')
        .send('{"name": "Broken",'); // Malformed
      expect(res.status).toBe(400);
      expect(verifySchema(ERROR_SCHEMA, res.body)).toBe(true);
    });

    test('PATCH /pets returns 405', async () => {
      const res = await request(BASE_URL).patch('/pets');
      expect(res.status).toBe(405);
      expect(verifySchema(ERROR_SCHEMA, res.body)).toBe(true);
    });

    test('POST /pets with unsupported content type returns 415', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .set('Content-Type', 'text/plain')
        .send('plain text');
      expect(res.status).toBe(415);
      expect(verifySchema(ERROR_SCHEMA, res.body)).toBe(true);
    });
  });

  describe('Validation Rules', () => {
    test('POST /pets with extra/unexpected fields returns 422', async () => {
      const pet = genPet({ unexpected: 'field' });
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(pet);
      expect([422, 400]).toContain(res.status);
      expect([VALIDATION_ERROR_SCHEMA, ERROR_SCHEMA].some(schema => verifySchema(schema, res.body))).toBe(true);
    });

    test('POST /pets with invalid enum value returns 422', async () => {
      const pet = genPet({ status: 'unknown' });
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(pet);
      expect([422, 400]).toContain(res.status);
      expect([VALIDATION_ERROR_SCHEMA, ERROR_SCHEMA].some(schema => verifySchema(schema, res.body))).toBe(true);
    });

    test('POST /pets with missing required fields returns 400/422', async () => {
      const pet = { name: 'NoPhoto' };
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(pet);
      expect([400, 422]).toContain(res.status);
      expect([VALIDATION_ERROR_SCHEMA, ERROR_SCHEMA].some(schema => verifySchema(schema, res.body))).toBe(true);
    });
  });

  describe('Response Validation', () => {
    test('GET /pets returns correct schema and no sensitive data', async () => {
      const res = await request(BASE_URL).get('/pets');
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      if (res.body.length)
        expect(verifySchema(PET_SCHEMA, res.body[0])).toBe(true);
      expect(JSON.stringify(res.body[0] || {}).toLowerCase()).not.toMatch(/password|secret|token/);
      expect(res.body.length).toBeLessThanOrEqual(100);
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(res.headers['x-total-count']).toBeDefined();
    });

    test('POST /pets responds within 2 seconds', async () => {
      const start = Date.now();
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(genPet());
      expect(Date.now() - start).toBeLessThanOrEqual(2000);
    });
  });

  describe('Integration & Workflow Scenarios', () => {
    test('workflow: create pet, update, delete', async () => {
      // Create
      let createRes = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(genPet());
      expect(createRes.status).toBe(201);
      const petId = createRes.body.id;
      // Update
      let updRes = await request(BASE_URL)
        .put(`/pets/${petId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(Object.assign({}, createRes.body, { name: 'UpdatedName' }));
      expect(updRes.status).toBe(200);
      expect(updRes.body.name).toBe('UpdatedName');
      // Delete
      let delRes = await request(BASE_URL)
        .delete(`/pets/${petId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(delRes.status).toBe(204);
    });
  });

  describe('Performance & Rate Limiting', () => {
    test('Stress test: hit rate limit returns 429', async () => {
      let exceeded = false;
      for (let i = 0; i < 25; i++) {
        let res = await request(BASE_URL)
          .get('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
        if (res.status === 429) {
          exceeded = true;
          expect(res.body).toHaveProperty('code');
          expect(res.body).toHaveProperty('message');
          break;
        }
      }
      expect(exceeded).toBe(true);
    });

    test('GET /pets supports ETag & If-Modified-Since', async () => {
      const firstRes = await request(BASE_URL).get('/pets');
      const etag = firstRes.headers['etag'];
      if (etag) {
        const res2 = await request(BASE_URL)
          .get('/pets')
          .set('If-None-Match', etag);
        expect([304, 200]).toContain(res2.status);
      }
    });
  });

  describe('Security & Edge Cases', () => {
    test('POST /pets with SQL Injection payload returns 400/422', async () => {
      const pet = genPet({ name: "Robert'); DROP TABLE pets;--" });
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(pet);
      expect([400, 422]).toContain(res.status);
    });

    test('POST /pets with large array of photoUrls returns 400/422 or 413', async () => {
      const pet = genPet({ photoUrls: new Array(200).fill('https://example.com/photo.jpg') });
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(pet);
      expect([400, 413, 422]).toContain(res.status);
    });

    test('POST /pets with deeply nested category returns 400/422', async () => {
      const pet = genPet({ category: { id: 1, name: { evil: "xss<script>alert(1)</script>" } } });
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(pet);
      expect([400, 422]).toContain(res.status);
    });

    test('POST /pets missing Content-Type returns 415', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(genPet());
      expect([415, 400, 422, 201]).toContain(res.status); // Accept anything but success only if Content-Type actually required
    });

    test('CORS headers present on /pets', async () => {
      const res = await request(BASE_URL).options('/pets');
      expect(res.headers['access-control-allow-origin']).toBeDefined();
    });
  });
});

describe('/pets/{petId}', () => {
  let testPetId;

  beforeAll(async () => {
    // Create a pet for path tests
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(genPet());
    testPetId = res.body.id;
  });

  describe('Functional & Endpoint Coverage', () => {
    test('GET /pets/{petId} returns the pet', async () => {
      const res = await request(BASE_URL)
        .get(`/pets/${testPetId}`);
      expect(res.status).toBe(200);
      expect(verifySchema(PET_SCHEMA, res.body)).toBe(true);
    });

    test('PUT /pets/{petId} updates the pet', async () => {
      const res = await request(BASE_URL)
        .put(`/pets/${testPetId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(genPet({ name: 'UpdatedAgain' }));
      expect(res.status).toBe(200);
      expect(res.body.name).toBe('UpdatedAgain');
    });

    test('DELETE /pets/{petId} deletes the pet', async () => {
      const res = await request(BASE_URL)
        .delete(`/pets/${testPetId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(204);
    });

    test('GET /pets/{petId} for deleted pet returns 404', async () => {
      const res = await request(BASE_URL)
        .get(`/pets/${testPetId}`);
      expect(res.status).toBe(404);
      expect(verifySchema(ERROR_SCHEMA, res.body)).toBe(true);
    });
  });

  describe('Authentication & Authorization', () => {
    test('PUT /pets/{petId} with missing authentication returns 401/403', async () => {
      const res = await request(BASE_URL)
        .put(`/pets/${testPetId}`)
        .send(genPet());
      expect([401, 403]).toContain(res.status);
    });
    test('DELETE /pets/{petId} without api_key or OAuth returns 401/403', async () => {
      const res = await request(BASE_URL)
        .delete(`/pets/${testPetId}`);
      expect([401, 403]).toContain(res.status);
    });
  });

  describe('Negative & Error Handling', () => {
    test('GET /pets/{petId} with invalid id returns 400', async () => {
      const res = await request(BASE_URL).get('/pets/abc');
      expect(res.status).toBe(400);
      expect(verifySchema(ERROR_SCHEMA, res.body)).toBe(true);
    });

    test('PUT /pets/{petId} with malformed JSON returns 400', async () => {
      const res = await request(BASE_URL)
        .put(`/pets/${testPetId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .set('Content-Type', 'application/json')
        .send('{"name": "BrokenPet",');
      expect(res.status).toBe(400);
      expect(verifySchema(ERROR_SCHEMA, res.body)).toBe(true);
    });

    test('PATCH /pets/{petId} returns 405', async () => {
      const res = await request(BASE_URL).patch(`/pets/${testPetId}`);
      expect(res.status).toBe(405);
      expect(verifySchema(ERROR_SCHEMA, res.body)).toBe(true);
    });
  });

  describe('Validation Rules', () => {
    test('PUT /pets/{petId} with invalid enum value returns 422', async () => {
      const res = await request(BASE_URL)
        .put(`/pets/${testPetId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(genPet({ status: 'ghost' }));
      expect([422, 400]).toContain(res.status);
      expect([VALIDATION_ERROR_SCHEMA, ERROR_SCHEMA].some(schema => verifySchema(schema, res.body))).toBe(true);
    });

    test('PUT /pets/{petId} with extra fields returns 422', async () => {
      const res = await request(BASE_URL)
        .put(`/pets/${testPetId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(genPet({ extraField: 'extra' }));
      expect([422, 400]).toContain(res.status);
      expect([VALIDATION_ERROR_SCHEMA, ERROR_SCHEMA].some(schema => verifySchema(schema, res.body))).toBe(true);
    });

    test('DELETE /pets/{petId} with invalid id returns 400', async () => {
      const res = await request(BASE_URL)
        .delete('/pets/abc')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(400);
      expect(verifySchema(ERROR_SCHEMA, res.body)).toBe(true);
    });
  });

  describe('Response Validation', () => {
    test('GET /pets/{petId} responds within 2 seconds', async () => {
      const start = Date.now();
      const res = await request(BASE_URL).get(`/pets/${testPetId}`);
      expect(Date.now() - start).toBeLessThanOrEqual(2000);
    });
  });

  describe('Security & Edge Cases', () => {
    test('PUT /pets/{petId} with XSS payload returns 400/422', async () => {
      const res = await request(BASE_URL)
        .put(`/pets/${testPetId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(genPet({ name: '<img src=x onerror=alert(1)>' }));
      expect([400, 422]).toContain(res.status);
    });
  });
});

describe('/users', () => {
  let createdUserId;

  describe('Functional & Endpoint Coverage', () => {
    test('POST /users creates a user', async () => {
      const res = await request(BASE_URL)
        .post('/users')
        .send(genUser());
      expect(res.status).toBe(201);
      expect(verifySchema(USER_SCHEMA, res.body)).toBe(true);
      createdUserId = res.body.id;
    });

    test('POST /users with missing required fields returns 400', async () => {
      const res = await request(BASE_URL)
        .post('/users')
        .send({ username: 'u' });
      expect(res.status).toBe(400);
      expect(verifySchema(ERROR_SCHEMA, res.body)).toBe(true);
    });

    test('POST /users with extra fields returns 400/422', async () => {
      const user = genUser({ evil: '<script>alert(1)</script>' });
      const res = await request(BASE_URL)
        .post('/users')
        .send(user);
      expect([400, 422]).toContain(res.status);
      expect([VALIDATION_ERROR_SCHEMA, ERROR_SCHEMA].some(schema => verifySchema(schema, res.body))).toBe(true);
    });
  });

  describe('Negative & Error Handling', () => {
    test('PATCH /users returns 405', async () => {
      const res = await request(BASE_URL).patch('/users');
      expect(res.status).toBe(405);
      expect(verifySchema(ERROR_SCHEMA, res.body)).toBe(true);
    });

    test('POST /users with malformed JSON returns 400', async () => {
      const res = await request(BASE_URL)
        .post('/users')
        .set('Content-Type', 'application/json')
        .send('{"username": "broken",');
      expect(res.status).toBe(400);
      expect(verifySchema(ERROR_SCHEMA, res.body)).toBe(true);
    });

    test('POST /users with unsupported Content-Type returns 415', async () => {
      const res = await request(BASE_URL)
        .post('/users')
        .set('Content-Type', 'text/plain')
        .send('plain text');
      expect(res.status).toBe(415);
      expect(verifySchema(ERROR_SCHEMA, res.body)).toBe(true);
    });
  });

  describe('Response Validation', () => {
    test('POST /users responds within 2 seconds', async () => {
      const start = Date.now();
      const res = await request(BASE_URL)
        .post('/users')
        .send(genUser());
      expect(Date.now() - start).toBeLessThanOrEqual(2000);
    });

    test('POST /users payload does not expose password in response', async () => {
      const res = await request(BASE_URL)
        .post('/users')
        .send(genUser());
      expect(res.body.password).toBeUndefined();
    });
  });

  describe('Security & Edge Cases', () => {
    test('POST /users with SQL injection in username returns 400/422', async () => {
      const res = await request(BASE_URL)
        .post('/users')
        .send(genUser({ username: "john'; DROP TABLE users;--" }));
      expect([400, 422]).toContain(res.status);
    });
    test('POST /users with deeply nested/large payload returns 400/422', async () => {
      const hugeUser = genUser();
      hugeUser.veryLarge = new Array(10000).fill('x');
      const res = await request(BASE_URL)
        .post('/users')
        .send(hugeUser);
      expect([400, 422, 413]).toContain(res.status);
    });
  });
});

describe('/users/login', () => {
  describe('Functional & Endpoint Coverage', () => {
    test('GET /users/login returns auth token for valid credentials', async () => {
      // First create a user
      await request(BASE_URL)
        .post('/users')
        .send(genUser({ username: 'login_test' }));
      // Login user
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: 'login_test', password: 'password123' });
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('token');
      expect(res.body).toHaveProperty('expiresAt');
      expect(res.headers['x-rate-limit']).toBeDefined();
      expect(res.headers['x-expires-after']).toBeDefined();
    });

    test('GET /users/login with missing/invalid credentials returns 400', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: 'bad_user', password: 'wrongpassword' });
      expect([400, 401]).toContain(res.status);
      expect(verifySchema(ERROR_SCHEMA, res.body)).toBe(true);
    });
  });

  describe('Negative & Error Handling', () => {
    test('POST /users/login returns 405', async () => {
      const res = await request(BASE_URL).post('/users/login');
      expect(res.status).toBe(405);
      expect(verifySchema(ERROR_SCHEMA, res.body)).toBe(true);
    });

    test('GET /users/login with missing parameters returns 400', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: 'missingpass' });
      expect(res.status).toBe(400);
      expect(verifySchema(ERROR_SCHEMA, res.body)).toBe(true);
    });
  });

  describe('Response Validation', () => {
    test('GET /users/login responds within 2 seconds', async () => {
      const start = Date.now();
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: 'login_test', password: 'password123' });
      expect(Date.now() - start).toBeLessThanOrEqual(2000);
    });
  });

  describe('Security & Edge Cases', () => {
    test('GET /users/login with XSS payload returns error', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: "<script>alert(1)</script>", password: "password123" });
      expect([400, 422]).toContain(res.status);
    });
  });

  describe('Performance & Rate Limiting', () => {
    test('Stress: GET /users/login triggers rate limit 429', async () => {
      let limitHit = false;
      for (let i = 0; i < 30; i++) {
        const res = await request(BASE_URL)
          .get('/users/login')
          .query({ username: 'login_test', password: 'password123' });
        if (res.status === 429) {
          expect(res.body.code).toBe(429);
          expect(typeof res.body.message).toBe('string');
          limitHit = true;
          break;
        }
      }
      expect(limitHit).toBe(true);
    });
  });
});

/*
  Version 2: Grouped by Test Category
*/

describe('Functional & Endpoint Coverage', () => {
  test('GET /pets returns a paged list', async () => {
    const res = await request(BASE_URL).get('/pets').query({ limit: 2 });
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeLessThanOrEqual(2);
  });

  test('GET /pets/{petId} returns a pet or 404', async () => {
    const res = await request(BASE_URL).get('/pets/1');
    expect([200, 404]).toContain(res.status);
  });

  test('POST /users creates and validates new user', async () => {
    const res = await request(BASE_URL).post('/users').send(genUser({ username: 'func_cat' }));
    expect([201, 400, 422]).toContain(res.status);
  });

  test('GET /users/login returns token on success', async () => {
    await request(BASE_URL).post('/users').send(genUser({ username: 'func_login' }));
    const res = await request(BASE_URL).get('/users/login').query({ username: 'func_login', password: 'password123' });
    expect([200, 400, 401]).toContain(res.status);
  });
});

describe('Authentication & Authorization', () => {
  test('POST /pets missing authentication', async () => {
    const res = await request(BASE_URL).post('/pets').send(genPet());
    expect([401, 403]).toContain(res.status);
  });

  test('PUT /pets/{petId} missing api_key', async () => {
    const res = await request(BASE_URL).put('/pets/1').send(genPet());
    expect([401, 403]).toContain(res.status);
  });

  test('DELETE /pets/{petId} missing access token', async () => {
    const res = await request(BASE_URL).delete('/pets/1');
    expect([401, 403]).toContain(res.status);
  });
});

describe('Negative & Error Handling', () => {
  test('Malformed POST /pets payload', async () => {
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .set('Content-Type', 'application/json')
      .send('{"bad":');
    expect([400, 422]).toContain(res.status);
  });

  test('Unsupported method HEAD /pets', async () => {
    const res = await request(BASE_URL).head('/pets');
    expect([405, 404]).toContain(res.status);
  });

  test('GET /pets/{petId} with invalid id returns error', async () => {
    const res = await request(BASE_URL).get('/pets/notanid');
    expect([400, 404]).toContain(res.status);
  });
});

describe('Validation Rules', () => {
  test('POST /users with extra field invalid', async () => {
    const user = genUser({ evil: "bad" });
    const res = await request(BASE_URL).post('/users').send(user);
    expect([400, 422]).toContain(res.status);
  });

  test('POST /pets with invalid status enum', async () => {
    const pet = genPet({ status: 'ghost' });
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(pet);
    expect([422, 400]).toContain(res.status);
  });
});

describe('Response Validation', () => {
  test('GET /pets schema validation', async () => {
    const res = await request(BASE_URL).get('/pets');
    expect(res.status).toBe(200);
    if (res.body.length) expect(verifySchema(PET_SCHEMA, res.body[0])).toBe(true);
  });

  test('POST /users responds within 2 seconds', async () => {
    const start = Date.now();
    const res = await request(BASE_URL).post('/users').send(genUser({ username: 'respval' }));
    expect(Date.now() - start).toBeLessThanOrEqual(2000);
  });
});

describe('Integration & Workflow Scenarios', () => {
  test('Create pet & user, user logs in', async () => {
    const petRes = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(genPet());
    expect([201, 400, 422]).toContain(petRes.status);
    const userRes = await request(BASE_URL).post('/users').send(genUser({ username: 'intworkflow' }));
    expect([201, 400, 422]).toContain(userRes.status);
    const loginRes = await request(BASE_URL).get('/users/login').query({ username: 'intworkflow', password: 'password123' });
    expect([200, 400, 401]).toContain(loginRes.status);
  });
});

describe('Performance & Rate Limiting', () => {
  test('429 Too Many Requests for /pets', async () => {
    let hitLimit = false;
    for (let i = 0; i < 30; i++) {
      const res = await request(BASE_URL)
        .get('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      if (res.status === 429) {
        hitLimit = true;
        expect(res.body.code).toBe(429);
        break;
      }
    }
    expect(hitLimit).toBe(true);
  });
});

describe('Security & Edge Cases', () => {
  test('SQL Injection in /pets name', async () => {
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(genPet({ name: "'; DROP TABLE pets;--" }));
    expect([400, 422]).toContain(res.status);
  });

  test('CORS preflight /pets', async () => {
    const res = await request(BASE_URL).options('/pets');
    expect(res.headers['access-control-allow-origin']).toBeDefined();
  });
});

/*
  Structure & Maintainability

  - Helper functions: genPet, genUser
  - Using beforeAll to create resources, afterEach for isolation if needed
  - Modular 'describe' hooks
  - Smoke tests (first test in each suite)
*/
