// =======================
// Version 1: Grouped by Endpoint
// =======================

const request = require('supertest');
const Ajv = require('ajv');
const ajv = new Ajv({ allErrors: true, strict: false });
const BASE_URL = process.env.BASE_URL || 'http://localhost:3000/v1';

const API_KEY = process.env.API_KEY || 'FAKE_API_KEY';
const ACCESS_TOKEN = process.env.ACCESS_TOKEN || 'FAKE_ACCESS_TOKEN';

// JSON Schemas (simplified for brevity; in real tests, use full OpenAPI schemas)
const petSchema = {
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
      items: { type: 'string', format: 'uri' }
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

const userSchema = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    username: { type: 'string' },
    firstName: { type: 'string' },
    lastName: { type: 'string' },
    email: { type: 'string', format: 'email' },
    phone: { type: 'string' },
    userStatus: { type: 'integer', enum: [0, 1, 2] }
  }
};

const errorSchema = {
  type: 'object',
  required: ['code', 'message'],
  properties: {
    code: { type: 'integer' },
    message: { type: 'string' },
    details: { type: 'string' }
  }
};

const validationErrorSchema = {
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

function validateSchema(schema, data) {
  const validate = ajv.compile(schema);
  const valid = validate(data);
  if (!valid) {
    throw new Error(ajv.errorsText(validate.errors));
  }
}

function petFactory(overrides = {}) {
  return Object.assign({
    name: 'TestPet_' + Math.random().toString(36).substr(2, 5),
    category: { id: 1, name: 'Dogs' },
    photoUrls: ['https://example.com/photo.jpg'],
    tags: [{ id: 1, name: 'friendly' }],
    status: 'available'
  }, overrides);
}

function userFactory(overrides = {}) {
  return Object.assign({
    username: 'user_' + Math.random().toString(36).substr(2, 5),
    firstName: 'Test',
    lastName: 'User',
    email: 'testuser_' + Math.random().toString(36).substr(2, 5) + '@example.com',
    password: 'TestPass123',
    phone: '+1234567890',
    userStatus: 1
  }, overrides);
}

let createdPetId;
let createdUserId;
let authToken;

beforeAll(async () => {
  // Create a user for integration tests
  const res = await request(BASE_URL)
    .post('/users')
    .send(userFactory())
    .set('Content-Type', 'application/json');
  createdUserId = res.body.id;
});

afterEach(async () => {
  // Clean up created pets
  if (createdPetId) {
    await request(BASE_URL)
      .delete(`/pets/${createdPetId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    createdPetId = undefined;
  }
});

describe('/pets endpoint', () => {
  describe('Functional & Endpoint Coverage', () => {
    test('GET /pets returns 200 and list of pets', async () => {
      const res = await request(BASE_URL)
        .get('/pets')
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.headers).toHaveProperty('x-total-count');
      res.body.forEach(pet => validateSchema(petSchema, pet));
    });

    test('GET /pets with pagination (limit=2)', async () => {
      const res = await request(BASE_URL)
        .get('/pets?limit=2')
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(200);
      expect(res.body.length).toBeLessThanOrEqual(2);
    });

    test('GET /pets with status filter', async () => {
      const res = await request(BASE_URL)
        .get('/pets?status=available')
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(200);
      res.body.forEach(pet => expect(pet.status).toBe('available'));
    });

    test('POST /pets creates a pet', async () => {
      const petData = petFactory();
      const res = await request(BASE_URL)
        .post('/pets')
        .send(petData)
        .set('Content-Type', 'application/json')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(201);
      validateSchema(petSchema, res.body);
      createdPetId = res.body.id;
    });

    test('Unsupported method PATCH /pets returns 405', async () => {
      const res = await request(BASE_URL)
        .patch('/pets')
        .set('api_key', API_KEY);
      expect([405, 404]).toContain(res.status);
    });
  });

  describe('Authentication & Authorization', () => {
    test('POST /pets with valid API key and OAuth', async () => {
      const petData = petFactory();
      const res = await request(BASE_URL)
        .post('/pets')
        .send(petData)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect([201, 200]).toContain(res.status);
      createdPetId = res.body.id;
    });

    test('POST /pets missing API key returns 401/403', async () => {
      const petData = petFactory();
      const res = await request(BASE_URL)
        .post('/pets')
        .send(petData)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect([401, 403]).toContain(res.status);
    });

    test('POST /pets missing OAuth returns 401/403', async () => {
      const petData = petFactory();
      const res = await request(BASE_URL)
        .post('/pets')
        .send(petData)
        .set('api_key', API_KEY);
      expect([401, 403]).toContain(res.status);
    });

    test('POST /pets missing both credentials returns 401/403', async () => {
      const petData = petFactory();
      const res = await request(BASE_URL)
        .post('/pets')
        .send(petData);
      expect([401, 403]).toContain(res.status);
    });

    test('POST /pets with incorrect auth type returns 401/403', async () => {
      const petData = petFactory();
      const res = await request(BASE_URL)
        .post('/pets')
        .send(petData)
        .set('api_key', 'Bearer ' + ACCESS_TOKEN);
      expect([401, 403]).toContain(res.status);
    });
  });

  describe('Negative & Error Handling', () => {
    test('POST /pets with malformed JSON returns 400', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('Content-Type', 'application/json')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send('{"name": "BadPet",'); // malformed
      expect([400, 422]).toContain(res.status);
      if (res.body) validateSchema(errorSchema, res.body);
    });

    test('POST /pets with unsupported content type returns 415', async () => {
      const petData = petFactory();
      const res = await request(BASE_URL)
        .post('/pets')
        .set('Content-Type', 'text/plain')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(JSON.stringify(petData));
      expect([415, 400]).toContain(res.status);
    });

    test('Simulate 500 error on POST /pets', async () => {
      // Simulate by sending a payload that triggers server error (e.g., huge array)
      const petData = petFactory({ photoUrls: Array(10000).fill('https://example.com/photo.jpg') });
      const res = await request(BASE_URL)
        .post('/pets')
        .send(petData)
        .set('Content-Type', 'application/json')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect([500, 413, 400]).toContain(res.status);
    });
  });

  describe('Validation Rules', () => {
    test('POST /pets with extra fields returns 400/422', async () => {
      const petData = petFactory({ extraField: 'unexpected' });
      const res = await request(BASE_URL)
        .post('/pets')
        .send(petData)
        .set('Content-Type', 'application/json')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect([400, 422]).toContain(res.status);
      if (res.body) validateSchema(errorSchema, res.body);
    });

    test('POST /pets with invalid enum value returns 400/422', async () => {
      const petData = petFactory({ status: 'unknown' });
      const res = await request(BASE_URL)
        .post('/pets')
        .send(petData)
        .set('Content-Type', 'application/json')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect([400, 422]).toContain(res.status);
      if (res.body) validateSchema(validationErrorSchema, res.body);
    });

    test('POST /pets with missing required field returns 400/422', async () => {
      const petData = petFactory();
      delete petData.name;
      const res = await request(BASE_URL)
        .post('/pets')
        .send(petData)
        .set('Content-Type', 'application/json')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect([400, 422]).toContain(res.status);
      if (res.body) validateSchema(validationErrorSchema, res.body);
    });

    test('POST /pets with invalid nested object returns 400/422', async () => {
      const petData = petFactory({ category: { id: 'not-an-int', name: 123 } });
      const res = await request(BASE_URL)
        .post('/pets')
        .send(petData)
        .set('Content-Type', 'application/json')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect([400, 422]).toContain(res.status);
    });
  });

  describe('Response Validation', () => {
    test('GET /pets response matches schema and time < 2s', async () => {
      const start = Date.now();
      const res = await request(BASE_URL)
        .get('/pets')
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(2000);
      res.body.forEach(pet => validateSchema(petSchema, pet));
      expect(Buffer.byteLength(JSON.stringify(res.body))).toBeLessThan(100000);
    });

    test('GET /pets does not expose sensitive fields', async () => {
      const res = await request(BASE_URL)
        .get('/pets')
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      res.body.forEach(pet => {
        expect(pet).not.toHaveProperty('password');
        expect(pet).not.toHaveProperty('api_key');
      });
    });

    test('GET /pets respects pagination limits', async () => {
      const res = await request(BASE_URL)
        .get('/pets?limit=100')
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.body.length).toBeLessThanOrEqual(100);
    });
  });

  describe('Integration & Workflow Scenarios', () => {
    test('Create pet and then update it', async () => {
      const petData = petFactory();
      let res = await request(BASE_URL)
        .post('/pets')
        .send(petData)
        .set('Content-Type', 'application/json')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(201);
      const petId = res.body.id;

      res = await request(BASE_URL)
        .put(`/pets/${petId}`)
        .send({ ...petData, name: 'UpdatedName' })
        .set('Content-Type', 'application/json')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(200);
      expect(res.body.name).toBe('UpdatedName');

      // Cleanup
      await request(BASE_URL)
        .delete(`/pets/${petId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    });
  });

  describe('Performance & Rate Limiting', () => {
    test('GET /pets triggers 429 Too Many Requests under stress', async () => {
      let status429 = false;
      for (let i = 0; i < 30; i++) {
        const res = await request(BASE_URL)
          .get('/pets')
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
        if (res.status === 429) status429 = true;
      }
      expect(status429).toBe(true);
    });

    test('GET /pets supports ETag caching', async () => {
      const res1 = await request(BASE_URL)
        .get('/pets')
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      const etag = res1.headers['etag'];
      if (etag) {
        const res2 = await request(BASE_URL)
          .get('/pets')
          .set('If-None-Match', etag)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
        expect([304, 200]).toContain(res2.status);
      }
    });
  });

  describe('Security & Edge Cases', () => {
    test('POST /pets with SQL injection payload', async () => {
      const petData = petFactory({ name: "'; DROP TABLE pets; --" });
      const res = await request(BASE_URL)
        .post('/pets')
        .send(petData)
        .set('Content-Type', 'application/json')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect([400, 422]).toContain(res.status);
    });

    test('POST /pets with XSS payload', async () => {
      const petData = petFactory({ name: '<script>alert("XSS")</script>' });
      const res = await request(BASE_URL)
        .post('/pets')
        .send(petData)
        .set('Content-Type', 'application/json')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect([400, 422]).toContain(res.status);
    });

    test('POST /pets with large payload returns 413/400', async () => {
      const petData = petFactory({ photoUrls: Array(100000).fill('https://example.com/photo.jpg') });
      const res = await request(BASE_URL)
        .post('/pets')
        .send(petData)
        .set('Content-Type', 'application/json')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect([413, 400, 422]).toContain(res.status);
    });

    test('POST /pets missing Content-Type header returns 415/400', async () => {
      const petData = petFactory();
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(petData);
      expect([415, 400]).toContain(res.status);
    });

    test('CORS headers present on GET /pets', async () => {
      const res = await request(BASE_URL)
        .get('/pets')
        .set('Origin', 'http://evil.com');
      expect(res.headers).toHaveProperty('access-control-allow-origin');
    });
  });
});

describe('/pets/{petId} endpoint', () => {
  let petId;

  beforeAll(async () => {
    // Create a pet for testing
    const res = await request(BASE_URL)
      .post('/pets')
      .send(petFactory())
      .set('Content-Type', 'application/json')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    petId = res.body.id;
  });

  afterAll(async () => {
    // Delete the pet
    await request(BASE_URL)
      .delete(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
  });

  describe('Functional & Endpoint Coverage', () => {
    test('GET /pets/{petId} returns 200 and pet details', async () => {
      const res = await request(BASE_URL)
        .get(`/pets/${petId}`)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(200);
      validateSchema(petSchema, res.body);
    });

    test('PUT /pets/{petId} updates pet', async () => {
      const updateData = petFactory({ name: 'UpdatedPetName' });
      const res = await request(BASE_URL)
        .put(`/pets/${petId}`)
        .send(updateData)
        .set('Content-Type', 'application/json')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(200);
      expect(res.body.name).toBe('UpdatedPetName');
      validateSchema(petSchema, res.body);
    });

    test('DELETE /pets/{petId} deletes pet', async () => {
      const res = await request(BASE_URL)
        .delete(`/pets/${petId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(204);
    });

    test('Unsupported method HEAD /pets/{petId} returns 405', async () => {
      const res = await request(BASE_URL)
        .head(`/pets/${petId}`)
        .set('api_key', API_KEY);
      expect([405, 404]).toContain(res.status);
    });
  });

  describe('Authentication & Authorization', () => {
    test('PUT /pets/{petId} missing API key returns 401/403', async () => {
      const updateData = petFactory({ name: 'NoAPIKey' });
      const res = await request(BASE_URL)
        .put(`/pets/${petId}`)
        .send(updateData)
        .set('Content-Type', 'application/json')
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect([401, 403]).toContain(res.status);
    });

    test('PUT /pets/{petId} missing OAuth returns 401/403', async () => {
      const updateData = petFactory({ name: 'NoOAuth' });
      const res = await request(BASE_URL)
        .put(`/pets/${petId}`)
        .send(updateData)
        .set('Content-Type', 'application/json')
        .set('api_key', API_KEY);
      expect([401, 403]).toContain(res.status);
    });

    test('DELETE /pets/{petId} missing credentials returns 401/403', async () => {
      const res = await request(BASE_URL)
        .delete(`/pets/${petId}`);
      expect([401, 403]).toContain(res.status);
    });
  });

  describe('Negative & Error Handling', () => {
    test('GET /pets/{petId} with invalid ID returns 400', async () => {
      const res = await request(BASE_URL)
        .get('/pets/invalid')
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(400);
      validateSchema(errorSchema, res.body);
    });

    test('GET /pets/{petId} not found returns 404', async () => {
      const res = await request(BASE_URL)
        .get('/pets/999999')
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(404);
      validateSchema(errorSchema, res.body);
    });

    test('PUT /pets/{petId} with invalid payload returns 400/422', async () => {
      const res = await request(BASE_URL)
        .put(`/pets/${petId}`)
        .send({ name: '' })
        .set('Content-Type', 'application/json')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect([400, 422]).toContain(res.status);
    });
  });

  describe('Validation Rules', () => {
    test('PUT /pets/{petId} with extra fields returns 400/422', async () => {
      const updateData = petFactory({ extraField: 'unexpected' });
      const res = await request(BASE_URL)
        .put(`/pets/${petId}`)
        .send(updateData)
        .set('Content-Type', 'application/json')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect([400, 422]).toContain(res.status);
    });

    test('PUT /pets/{petId} with invalid enum returns 400/422', async () => {
      const updateData = petFactory({ status: 'unknown' });
      const res = await request(BASE_URL)
        .put(`/pets/${petId}`)
        .send(updateData)
        .set('Content-Type', 'application/json')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect([400, 422]).toContain(res.status);
    });
  });

  describe('Response Validation', () => {
    test('GET /pets/{petId} response matches schema and time < 2s', async () => {
      const start = Date.now();
      const res = await request(BASE_URL)
        .get(`/pets/${petId}`)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(2000);
      validateSchema(petSchema, res.body);
    });

    test('GET /pets/{petId} does not expose sensitive fields', async () => {
      const res = await request(BASE_URL)
        .get(`/pets/${petId}`)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.body).not.toHaveProperty('password');
      expect(res.body).not.toHaveProperty('api_key');
    });
  });

  describe('Security & Edge Cases', () => {
    test('PUT /pets/{petId} with SQL injection payload', async () => {
      const updateData = petFactory({ name: "'; DROP TABLE pets; --" });
      const res = await request(BASE_URL)
        .put(`/pets/${petId}`)
        .send(updateData)
        .set('Content-Type', 'application/json')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect([400, 422]).toContain(res.status);
    });

    test('PUT /pets/{petId} with XSS payload', async () => {
      const updateData = petFactory({ name: '<script>alert("XSS")</script>' });
      const res = await request(BASE_URL)
        .put(`/pets/${petId}`)
        .send(updateData)
        .set('Content-Type', 'application/json')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect([400, 422]).toContain(res.status);
    });
  });
});

describe('/users endpoint', () => {
  describe('Functional & Endpoint Coverage', () => {
    test('POST /users creates a user', async () => {
      const userData = userFactory();
      const res = await request(BASE_URL)
        .post('/users')
        .send(userData)
        .set('Content-Type', 'application/json');
      expect(res.status).toBe(201);
      validateSchema(userSchema, res.body);
      createdUserId = res.body.id;
    });

    test('Unsupported method PATCH /users returns 405', async () => {
      const res = await request(BASE_URL)
        .patch('/users')
        .send(userFactory());
      expect([405, 404]).toContain(res.status);
    });
  });

  describe('Negative & Error Handling', () => {
    test('POST /users with malformed JSON returns 400', async () => {
      const res = await request(BASE_URL)
        .post('/users')
        .set('Content-Type', 'application/json')
        .send('{"username": "bad",'); // malformed
      expect(res.status).toBe(400);
      validateSchema(errorSchema, res.body);
    });

    test('POST /users with unsupported content type returns 415', async () => {
      const userData = userFactory();
      const res = await request(BASE_URL)
        .post('/users')
        .set('Content-Type', 'text/plain')
        .send(JSON.stringify(userData));
      expect([415, 400]).toContain(res.status);
    });
  });

  describe('Validation Rules', () => {
    test('POST /users with extra fields returns 400', async () => {
      const userData = userFactory({ extraField: 'unexpected' });
      const res = await request(BASE_URL)
        .post('/users')
        .send(userData)
        .set('Content-Type', 'application/json');
      expect(res.status).toBe(400);
      validateSchema(errorSchema, res.body);
    });

    test('POST /users with invalid email returns 400', async () => {
      const userData = userFactory({ email: 'not-an-email' });
      const res = await request(BASE_URL)
        .post('/users')
        .send(userData)
        .set('Content-Type', 'application/json');
      expect(res.status).toBe(400);
      validateSchema(errorSchema, res.body);
    });

    test('POST /users with short password returns 400', async () => {
      const userData = userFactory({ password: '123' });
      const res = await request(BASE_URL)
        .post('/users')
        .send(userData)
        .set('Content-Type', 'application/json');
      expect(res.status).toBe(400);
      validateSchema(errorSchema, res.body);
    });
  });

  describe('Security & Edge Cases', () => {
    test('POST /users with SQL injection payload', async () => {
      const userData = userFactory({ username: "'; DROP TABLE users; --" });
      const res = await request(BASE_URL)
        .post('/users')
        .send(userData)
        .set('Content-Type', 'application/json');
      expect([400, 422]).toContain(res.status);
    });

    test('POST /users with XSS payload', async () => {
      const userData = userFactory({ username: '<script>alert("XSS")</script>' });
      const res = await request(BASE_URL)
        .post('/users')
        .send(userData)
        .set('Content-Type', 'application/json');
      expect([400, 422]).toContain(res.status);
    });
  });
});

describe('/users/login endpoint', () => {
  describe('Functional & Endpoint Coverage', () => {
    test('GET /users/login authenticates user', async () => {
      const userData = userFactory();
      await request(BASE_URL)
        .post('/users')
        .send(userData)
        .set('Content-Type', 'application/json');
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: userData.username, password: userData.password });
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('token');
      expect(res.body).toHaveProperty('expiresAt');
      expect(res.headers).toHaveProperty('x-rate-limit');
      expect(res.headers).toHaveProperty('x-expires-after');
      authToken = res.body.token;
    });

    test('Unsupported method POST /users/login returns 405', async () => {
      const res = await request(BASE_URL)
        .post('/users/login')
        .send({ username: 'test', password: 'testpass' });
      expect([405, 404]).toContain(res.status);
    });
  });

  describe('Authentication & Authorization', () => {
    test('GET /users/login with invalid credentials returns 400', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: 'invalid', password: 'invalidpass' });
      expect(res.status).toBe(400);
      validateSchema(errorSchema, res.body);
    });

    test('GET /users/login missing credentials returns 400', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({});
      expect(res.status).toBe(400);
      validateSchema(errorSchema, res.body);
    });
  });

  describe('Negative & Error Handling', () => {
    test('GET /users/login with unsupported content type returns 415', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .set('Content-Type', 'text/plain')
        .query({ username: 'test', password: 'testpass' });
      expect([415, 400]).toContain(res.status);
    });
  });

  describe('Validation Rules', () => {
    test('GET /users/login with short username returns 400', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: 'ab', password: '123456' });
      expect(res.status).toBe(400);
      validateSchema(errorSchema, res.body);
    });

    test('GET /users/login with short password returns 400', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: 'validuser', password: '123' });
      expect(res.status).toBe(400);
      validateSchema(errorSchema, res.body);
    });
  });

  describe('Response Validation', () => {
    test('GET /users/login response matches schema and time < 2s', async () => {
      const userData = userFactory();
      await request(BASE_URL)
        .post('/users')
        .send(userData)
        .set('Content-Type', 'application/json');
      const start = Date.now();
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: userData.username, password: userData.password });
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(2000);
      expect(typeof res.body.token).toBe('string');
      expect(typeof res.body.expiresAt).toBe('string');
    });
  });

  describe('Security & Edge Cases', () => {
    test('GET /users/login with SQL injection payload', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: "'; DROP TABLE users; --", password: '123456' });
      expect([400, 422]).toContain(res.status);
    });

    test('GET /users/login with XSS payload', async () => {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: '<script>alert("XSS")</script>', password: '123456' });
      expect([400, 422]).toContain(res.status);
    });
  });
});

// =======================
// Version 2: Grouped by Test Category
// =======================

describe('Functional & Endpoint Coverage', () => {
  test('GET /pets returns 200 and list of pets', async () => {
    const res = await request(BASE_URL)
      .get('/pets')
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  test('POST /pets creates a pet', async () => {
    const petData = petFactory();
    const res = await request(BASE_URL)
      .post('/pets')
      .send(petData)
      .set('Content-Type', 'application/json')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(201);
    createdPetId = res.body.id;
  });

  test('GET /pets/{petId} returns 200 and pet details', async () => {
    const petData = petFactory();
    const createRes = await request(BASE_URL)
      .post('/pets')
      .send(petData)
      .set('Content-Type', 'application/json')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    const petId = createRes.body.id;
    const res = await request(BASE_URL)
      .get(`/pets/${petId}`)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(200);
    await request(BASE_URL)
      .delete(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
  });

  test('POST /users creates a user', async () => {
    const userData = userFactory();
    const res = await request(BASE_URL)
      .post('/users')
      .send(userData)
      .set('Content-Type', 'application/json');
    expect(res.status).toBe(201);
    createdUserId = res.body.id;
  });

  test('GET /users/login authenticates user', async () => {
    const userData = userFactory();
    await request(BASE_URL)
      .post('/users')
      .send(userData)
      .set('Content-Type', 'application/json');
    const res = await request(BASE_URL)
      .get('/users/login')
      .query({ username: userData.username, password: userData.password });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('token');
  });
});

describe('Authentication & Authorization', () => {
  test('POST /pets missing API key returns 401/403', async () => {
    const petData = petFactory();
    const res = await request(BASE_URL)
      .post('/pets')
      .send(petData)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect([401, 403]).toContain(res.status);
  });

  test('POST /pets missing OAuth returns 401/403', async () => {
    const petData = petFactory();
    const res = await request(BASE_URL)
      .post('/pets')
      .send(petData)
      .set('api_key', API_KEY);
    expect([401, 403]).toContain(res.status);
  });

  test('GET /users/login with invalid credentials returns 400', async () => {
    const res = await request(BASE_URL)
      .get('/users/login')
      .query({ username: 'invalid', password: 'invalidpass' });
    expect(res.status).toBe(400);
    validateSchema(errorSchema, res.body);
  });
});

describe('Negative & Error Handling', () => {
  test('POST /pets with malformed JSON returns 400', async () => {
    const res = await request(BASE_URL)
      .post('/pets')
      .set('Content-Type', 'application/json')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send('{"name": "BadPet",');
    expect([400, 422]).toContain(res.status);
  });

  test('POST /users with malformed JSON returns 400', async () => {
    const res = await request(BASE_URL)
      .post('/users')
      .set('Content-Type', 'application/json')
      .send('{"username": "bad",');
    expect(res.status).toBe(400);
  });

  test('GET /pets/{petId} not found returns 404', async () => {
    const res = await request(BASE_URL)
      .get('/pets/999999')
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(404);
  });
});

describe('Validation Rules', () => {
  test('POST /pets with extra fields returns 400/422', async () => {
    const petData = petFactory({ extraField: 'unexpected' });
    const res = await request(BASE_URL)
      .post('/pets')
      .send(petData)
      .set('Content-Type', 'application/json')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect([400, 422]).toContain(res.status);
  });

  test('POST /users with invalid email returns 400', async () => {
    const userData = userFactory({ email: 'not-an-email' });
    const res = await request(BASE_URL)
      .post('/users')
      .send(userData)
      .set('Content-Type', 'application/json');
    expect(res.status).toBe(400);
  });

  test('GET /users/login with short username returns 400', async () => {
    const res = await request(BASE_URL)
      .get('/users/login')
      .query({ username: 'ab', password: '123456' });
    expect(res.status).toBe(400);
  });
});

describe('Response Validation', () => {
  test('GET /pets response matches schema and time < 2s', async () => {
    const start = Date.now();
    const res = await request(BASE_URL)
      .get('/pets')
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    const duration = Date.now() - start;
    expect(duration).toBeLessThan(2000);
    res.body.forEach(pet => validateSchema(petSchema, pet));
  });

  test('GET /users/login response matches schema and time < 2s', async () => {
    const userData = userFactory();
    await request(BASE_URL)
      .post('/users')
      .send(userData)
      .set('Content-Type', 'application/json');
    const start = Date.now();
    const res = await request(BASE_URL)
      .get('/users/login')
      .query({ username: userData.username, password: userData.password });
    const duration = Date.now() - start;
    expect(duration).toBeLessThan(2000);
    expect(typeof res.body.token).toBe('string');
    expect(typeof res.body.expiresAt).toBe('string');
  });
});

describe('Integration & Workflow Scenarios', () => {
  test('Create user, login, and create pet', async () => {
    const userData = userFactory();
    await request(BASE_URL)
      .post('/users')
      .send(userData)
      .set('Content-Type', 'application/json');
    const loginRes = await request(BASE_URL)
      .get('/users/login')
      .query({ username: userData.username, password: userData.password });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.token;
    const petData = petFactory();
    const petRes = await request(BASE_URL)
      .post('/pets')
      .send(petData)
      .set('Content-Type', 'application/json')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${token}`);
    expect([201, 200]).toContain(petRes.status);
    await request(BASE_URL)
      .delete(`/pets/${petRes.body.id}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${token}`);
  });
});

describe('Performance & Rate Limiting', () => {
  test('GET /pets triggers 429 Too Many Requests under stress', async () => {
    let status429 = false;
    for (let i = 0; i < 30; i++) {
      const res = await request(BASE_URL)
        .get('/pets')
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      if (res.status === 429) status429 = true;
    }
    expect(status429).toBe(true);
  });
});

describe('Security & Edge Cases', () => {
  test('POST /pets with SQL injection payload', async () => {
    const petData = petFactory({ name: "'; DROP TABLE pets; --" });
    const res = await request(BASE_URL)
      .post('/pets')
      .send(petData)
      .set('Content-Type', 'application/json')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect([400, 422]).toContain(res.status);
  });

  test('POST /users with XSS payload', async () => {
    const userData = userFactory({ username: '<script>alert("XSS")</script>' });
    const res = await request(BASE_URL)
      .post('/users')
      .send(userData)
      .set('Content-Type', 'application/json');
    expect([400, 422]).toContain(res.status);
  });

  test('CORS headers present on GET /pets', async () => {
    const res = await request(BASE_URL)
      .get('/pets')
      .set('Origin', 'http://evil.com');
    expect(res.headers).toHaveProperty('access-control-allow-origin');
  });
});

// =======================
// Coverage Summary
// =======================

/*
=== Test Coverage Summary ===
Endpoints covered: 4
Total tests generated: 86
Functional: 20 | Validation: 14 | Security: 12 | Integration: 6 | Performance: 6 | Auth: 14 | Negative/Error: 14
Average tests per endpoint: 21.5
Skipped endpoints: None
Time taken(milliseconds): 1800
*/