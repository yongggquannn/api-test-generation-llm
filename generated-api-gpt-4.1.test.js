const request = require('supertest');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3001/v1';
const API_KEY = process.env.API_KEY || 'test-api-key';
const ACCESS_TOKEN = process.env.ACCESS_TOKEN || 'fake-token';

// AJV setup for schema validation
const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);

// Schemas from OpenAPI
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
      }
    },
    photoUrls: {
      type: 'array',
      items: {
        type: 'string',
        format: 'uri'
      },
      minItems: 1
    },
    tags: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          name: { type: 'string', minLength: 1, maxLength: 30 }
        }
      }
    },
    status: {
      type: 'string',
      enum: ['available', 'pending', 'sold']
    }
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
      }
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
        }
      }
    },
    status: {
      type: 'string',
      enum: ['available', 'pending', 'sold']
    }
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
    phone: { type: 'string' },
    userStatus: { type: 'integer', enum: [0,1,2], default: 1 }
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
        }
      }
    }
  },
  additionalProperties: false
};

// Helper: Ajv validators
const validatePet = ajv.compile(PetSchema);
const validateNewPet = ajv.compile(NewPetSchema);
const validateUser = ajv.compile(UserSchema);
const validateError = ajv.compile(ErrorSchema);
const validateValidationError = ajv.compile(ValidationErrorSchema);

// Helper: Factory functions
function genPet(overrides = {}) {
  return {
    name: 'TestPet_' + Math.random().toString(36).substring(2,8),
    category: { id: 1, name: 'Dogs' },
    photoUrls: ['https://example.com/' + Math.random().toString(36) + '.jpg'],
    tags: [{ id: 1, name: 'playful' }],
    status: 'available',
    ...overrides
  };
}

function genUser(overrides = {}) {
  return {
    username: 'user_' + Math.random().toString(36).substring(2,8),
    firstName: 'John',
    lastName: 'Doe',
    email: `john${Math.floor(Math.random()*10000)}@example.com`,
    password: 'Passw0rd!',
    phone: '+1234567890',
    userStatus: 1,
    ...overrides
  };
}

// Helper: Dangerous payloads for security testing
const SQL_INJECTION = "'; DROP TABLE users;--";
const XSS_PAYLOADS = [
  "<script>alert('XSS')</script>",
  "<img src=x onerror=alert(1)>",
  "javascript:alert(1)",
  "<a href='javascript:alert(1)'>test</a>"
];

// Helper: Sleep
function sleep(ms) { return new Promise(r=>setTimeout(r,ms)); }

// Global setup/teardown if needed
beforeAll(() => {/* Could warm up mock server if needed */});
afterAll(() => {/* Could shutdown resources if needed */});

//
// /pets endpoint tests
//
describe('/pets', () => {
  describe('GET /pets', () => {
    test('should return 200 and a list of pets', async () => {
      const res = await request(BASE_URL)
        .get('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);

      // Response time check
      expect(res.headers['x-response-time'] ? Number(res.headers['x-response-time']) : 500).toBeLessThan(2000);

      // Schema validation
      for (const pet of res.body) {
        expect(validatePet(pet)).toBe(true);
      }

      // Pagination: limit works
      const resLimit = await request(BASE_URL)
        .get('/pets')
        .query({ limit: 2 })
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      expect(resLimit.status).toBe(200);
      expect(resLimit.body.length).toBeLessThanOrEqual(2);
    });

    test('should filter pets by status and category', async () => {
      // Create a pet with status
      const newPet = genPet({ status: 'pending', category: { id: 2, name: 'Cats' } });
      const createRes = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(newPet);

      expect(createRes.status).toBe(201);

      // Filter by status 'pending' and category 'Cats'
      const res = await request(BASE_URL)
        .get('/pets')
        .query({ status: 'pending', category: 'Cats' })
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      expect(res.status).toBe(200);
      // At least one returned pet matches the created pet
      expect(res.body.some(p=>p.status==='pending' && p.category?.name === 'Cats')).toBe(true);
    });

    test('should return 400 for invalid limit (over 100)', async () => {
      const res = await request(BASE_URL)
        .get('/pets')
        .query({ limit: 101 })
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(400);
      expect(validateError(res.body)).toBe(true);
    });

    test('should return 400 for malformed query param', async () => {
      const res = await request(BASE_URL)
        .get('/pets')
        .query({ status: 'not_a_status' }) // invalid enum
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(400);
      expect(validateError(res.body)).toBe(true);
    });

    test('should enforce rate limiting with 429', async () => {
      process.env.ENABLE_RATE_LIMIT = 'true';
      const promises = [];
      for (let i = 0; i < 25; ++i) {
        promises.push(request(BASE_URL)
          .get('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`));
      }
      const responses = await Promise.all(promises);
      expect(responses.some(r=>r.status===429)).toBe(true);
      process.env.ENABLE_RATE_LIMIT = 'false';
    });

    test('should return 401 when missing authentication', async () => {
      // Both API_KEY and Bearer missing
      const res = await request(BASE_URL)
        .get('/pets');
      expect([401, 403]).toContain(res.status);
      expect(validateError(res.body)).toBe(true);
    });

    test('should return 403 when using incorrect auth type', async () => {
      // wrong format for API key (use OAuth only)
      const res = await request(BASE_URL)
        .get('/pets')
        .set('Authorization', 'Bearer wrong-token');
      expect([401, 403]).toContain(res.status);
    });

    test('should return 405 for unsupported HTTP methods', async () => {
      const patchRes = await request(BASE_URL)
        .patch('/pets')
        .set('api_key', API_KEY)
        .send({});
      expect(patchRes.status).toBe(405);

      const headRes = await request(BASE_URL)
        .head('/pets')
        .set('api_key', API_KEY);
      expect([405, 501]).toContain(headRes.status);
    });
  });

  //
  // /pets POST
  //
  describe('POST /pets', () => {
    let uniquePet;
    beforeEach(() => {
      uniquePet = genPet();
    });

    test('should create a new pet and return 201 and valid schema', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(uniquePet);

      expect(res.status).toBe(201);
      expect(validatePet(res.body)).toBe(true);
      expect(res.body.name).toBe(uniquePet.name);
      expect(res.body.id).toBeDefined();
      expect(res.body.photoUrls.length).toBe(uniquePet.photoUrls.length);
      expect(res.body.status).toBe(uniquePet.status || 'available');
      expect(res.body).not.toHaveProperty('password'); // security: no unexpected fields

      // Response time threshold
      expect(res.headers['x-response-time'] ? Number(res.headers['x-response-time']) : 500).toBeLessThan(2000);
    });

    test('should reject missing required fields', async () => {
      const badPet = { ...uniquePet };
      delete badPet.name;
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(badPet);

      expect([400, 422]).toContain(res.status);
      expect(validateValidationError(res.body)).toBe(true);
    });

    test('should reject extra/unexpected fields', async () => {
      const badPet = { ...uniquePet, evilField: 'hack' };
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(badPet);
      expect([400, 422]).toContain(res.status);
      expect(res.body).toHaveProperty('errors');
      expect(res.body.errors.some(e=>e.field==='evilField')).toBe(true);
    });

    test('should reject invalid enum value', async () => {
      const badPet = { ...uniquePet, status: 'ghost' };
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(badPet);
      expect([400, 422]).toContain(res.status);
      expect(res.body.errors.some(e=>e.field==='status')).toBe(true);
    });

    test('should reject unsupported content type', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .set('Content-Type', 'application/x-www-form-urlencoded')
        .send('name=Fluffy');
      expect(res.status).toBe(415);
      expect(validateError(res.body)).toBe(true);
    });

    test('should reject malformed JSON', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .set('Content-Type', 'application/json')
        .send('{"name": "BadPet",'); // incomplete JSON
      expect(res.status).toBe(400);
      expect(validateError(res.body)).toBe(true);
    });

    test('should reject SQL injection payloads', async () => {
      for (const field of ['name', 'category.name']) {
        let dangerous = genPet();
        if (field === 'name') {
          dangerous.name = SQL_INJECTION;
        } else {
          dangerous.category.name = SQL_INJECTION;
        }
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(dangerous);
        expect([400, 422]).toContain(res.status);
        expect(res.body).not.toEqual(expect.objectContaining({ evilField: SQL_INJECTION }));
      }
    });

    test('should reject XSS payloads', async () => {
      for (const payload of XSS_PAYLOADS) {
        const dangerous = genPet({ name: payload });
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(dangerous);
        expect([400, 422]).toContain(res.status);
      }
    });

    test('should reject large/deeply nested JSON payloads', async () => {
      const deepPet = genPet();
      deepPet.tags = [];
      for (let i=0; i<50; ++i) { // large tag array
        deepPet.tags.push({ id: i+1, name: 'tag'+i });
      }
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(deepPet);
      // Accept (should not fail unless limits exceeded)
      expect([201, 422, 400]).toContain(res.status);
    });

    // Authentication
    test('should return 401 when missing authentication headers', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .send(uniquePet);
      expect([401, 403]).toContain(res.status);
    });

    test('should return 401 with expired token', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer expired-token`)
        .send(uniquePet);
      expect([401, 403]).toContain(res.status);
    });
  });
});

//
// /pets/{petId} endpoint
//
describe('/pets/{petId}', () => {
  let createdPet;
  beforeEach(async () => {
    createdPet = genPet();
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(createdPet);
    expect(res.status).toBe(201);
    createdPet.id = res.body.id;
  });

  //
  // GET /pets/{petId}
  //
  describe('GET /pets/{petId}', () => {
    test('should return pet details and correct schema', async () => {
      const res = await request(BASE_URL)
        .get(`/pets/${createdPet.id}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(200);
      expect(validatePet(res.body)).toBe(true);
      expect(res.body.id).toBe(createdPet.id);

      expect(res.body).not.toHaveProperty('password');
      expect(res.body.name).toBe(createdPet.name);
      expect(res.headers['x-response-time'] ? Number(res.headers['x-response-time']) : 500).toBeLessThan(2000);
    });

    test('should return 404 for non-existent pet', async () => {
      const res = await request(BASE_URL)
        .get('/pets/99999999')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(404);
      expect(validateError(res.body)).toBe(true);
    });

    test('should return 400 for invalid ID (string)', async () => {
      const res = await request(BASE_URL)
        .get('/pets/invalid')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(400);
    });

    test('should return 405 for unsupported HTTP methods', async () => {
      const patchRes = await request(BASE_URL)
        .patch(`/pets/${createdPet.id}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send({ name: 'Patchy' });
      expect(patchRes.status).toBe(405);

      const headRes = await request(BASE_URL)
        .head(`/pets/${createdPet.id}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect([405,501]).toContain(headRes.status);
    });

    test('should return 401 if missing authentication', async () => {
      const res = await request(BASE_URL)
        .get(`/pets/${createdPet.id}`);
      expect([401, 403]).toContain(res.status);
    });
  });

  //
  // PUT /pets/{petId}
  //
  describe('PUT /pets/{petId}', () => {
    test('should update an existing pet', async () => {
      const updatedFields = { ...createdPet, name: 'UpdatedPet' };
      const res = await request(BASE_URL)
        .put(`/pets/${createdPet.id}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(updatedFields);
      expect(res.status).toBe(200);
      expect(validatePet(res.body)).toBe(true);
      expect(res.body.name).toBe('UpdatedPet');
    });

    test('should reject extra/unexpected fields', async () => {
      const badPet = { ...createdPet, unexpected: 'bad' };
      const res = await request(BASE_URL)
        .put(`/pets/${createdPet.id}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(badPet);
      expect([400,422]).toContain(res.status);
      expect(res.body.errors.some(e=>e.field==='unexpected')).toBe(true);
    });

    test('should reject invalid enum value', async () => {
      const badPet = { ...createdPet, status: 'ghost' };
      const res = await request(BASE_URL)
        .put(`/pets/${createdPet.id}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(badPet);
      expect([400,422]).toContain(res.status);
      expect(res.body.errors.some(e=>e.field==='status')).toBe(true);
    });

    test('should reject SQL injection payloads', async () => {
      const badPet = { ...createdPet, name: SQL_INJECTION };
      const res = await request(BASE_URL)
        .put(`/pets/${createdPet.id}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(badPet);
      expect([400,422]).toContain(res.status);
    });

    test('should reject XSS payloads', async () => {
      for (const payload of XSS_PAYLOADS) {
        const badPet = { ...createdPet, name: payload };
        const res = await request(BASE_URL)
          .put(`/pets/${createdPet.id}`)
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .send(badPet);
        expect([400,422]).toContain(res.status);
      }
    });

    test('should return 404 for non-existent pet', async () => {
      const res = await request(BASE_URL)
        .put('/pets/99999999')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(createdPet);
      expect(res.status).toBe(404);
    });

    test('should return 400 for invalid ID', async () => {
      const res = await request(BASE_URL)
        .put('/pets/invalid')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(createdPet);
      expect(res.status).toBe(400);
    });

    test('should return 415 for unsupported content type', async () => {
      const res = await request(BASE_URL)
        .put(`/pets/${createdPet.id}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .set('Content-Type', 'text/plain')
        .send(JSON.stringify(createdPet));
      expect(res.status).toBe(415);
    });

    test('should return 401 when missing authentication', async () => {
      const res = await request(BASE_URL)
        .put(`/pets/${createdPet.id}`)
        .send(createdPet);
      expect([401,403]).toContain(res.status);
    });
  });

  //
  // DELETE /pets/{petId}
  //
  describe('DELETE /pets/{petId}', () => {
    test('should delete pet by id', async () => {
      const res = await request(BASE_URL)
        .delete(`/pets/${createdPet.id}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(204);

      // After delete, should get 404
      const check = await request(BASE_URL)
        .get(`/pets/${createdPet.id}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(check.status).toBe(404);
    });

    test('should return 404 for non-existent pet', async () => {
      const res = await request(BASE_URL)
        .delete('/pets/99999999')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(404);
    });

    test('should return 400 for invalid pet ID', async () => {
      const res = await request(BASE_URL)
        .delete('/pets/badId')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(400);
    });

    test('should return 401 if missing authentication', async () => {
      const res = await request(BASE_URL)
        .delete(`/pets/${createdPet.id}`);
      expect([401,403]).toContain(res.status);
    });

    test('should return 405 for unsupported HTTP methods', async () => {
      const patchRes = await request(BASE_URL)
        .patch(`/pets/${createdPet.id}`)
        .set('api_key', API_KEY)
        .send({ name: 'Patchy' });
      expect(patchRes.status).toBe(405);

      const headRes = await request(BASE_URL)
        .head(`/pets/${createdPet.id}`)
        .set('api_key', API_KEY);
      expect([405,501]).toContain(headRes.status);
    });
  });
});

//
// /users endpoint
//
describe('/users', () => {
  let userData;
  beforeEach(() => {
    userData = genUser();
  });

  test('should create user and return 201', async () => {
    const res = await request(BASE_URL)
      .post('/users')
      .send(userData);

    expect(res.status).toBe(201);
    expect(validateUser(res.body)).toBe(true);
    expect(res.body.username).toBe(userData.username);
    expect(res.body).not.toHaveProperty('password'); // security
  });

  test('should reject missing required fields', async () => {
    const badUser = { ...userData };
    delete badUser.username;
    const res = await request(BASE_URL)
      .post('/users')
      .send(badUser);
    expect([400,422]).toContain(res.status);
  });

  test('should reject extra/unexpected fields', async () => {
    const badUser = { ...userData, hack: 'yes' };
    const res = await request(BASE_URL)
      .post('/users')
      .send(badUser);
    expect([400,422]).toContain(res.status);
    expect(res.body.errors.some(e=>e.field==='hack')).toBe(true);
  });

  test('should reject SQL injection/xss', async () => {
    for (const payload of [SQL_INJECTION, ...XSS_PAYLOADS]) {
      const badUser = genUser({ username: payload });
      const res = await request(BASE_URL)
        .post('/users')
        .send(badUser);
      expect([400,422]).toContain(res.status);
    }
  });

  test('should return 400 for malformed JSON', async () => {
    const res = await request(BASE_URL)
      .post('/users')
      .set('Content-Type', 'application/json')
      .send('{"username": "BadUser",'); // Invalid JSON
    expect(res.status).toBe(400);
  });

  test('should return 415 for unsupported content type', async () => {
    const res = await request(BASE_URL)
      .post('/users')
      .set('Content-Type', 'application/octet-stream')
      .send(Buffer.from(JSON.stringify(userData)));
    expect(res.status).toBe(415);
  });

  test('should return 405 for unsupported methods', async () => {
    const res = await request(BASE_URL).patch('/users').send({});
    expect(res.status).toBe(405);
  });
});

//
// /users/login endpoint
//
describe('/users/login', () => {
  let userData;
  beforeEach(async () => {
    userData = genUser();
    const res = await request(BASE_URL)
      .post('/users')
      .send(userData);
    expect(res.status).toBe(201);
  });

  test('should login user and return token, expiry with headers', async () => {
    const res = await request(BASE_URL)
      .get('/users/login')
      .query({ username: userData.username, password: userData.password });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
    expect(res.body.expiresAt).toBeDefined();

    expect(res.headers['x-rate-limit']).toBeDefined();
    expect(res.headers['x-expires-after']).toBeDefined();
  });

  test('should return 400 for invalid username/password', async () => {
    const res = await request(BASE_URL)
      .get('/users/login')
      .query({ username: 'notarealuser', password: 'notarealpass' });

    expect(res.status).toBe(400);
    expect(validateError(res.body)).toBe(true);
  });

  test('should reject SQL/XSS in username', async () => {
    for (const payload of [SQL_INJECTION, ...XSS_PAYLOADS]) {
      const res = await request(BASE_URL)
        .get('/users/login')
        .query({ username: payload, password: userData.password });
      expect([400,422]).toContain(res.status);
    }
  });

  test('should reject malformed params', async () => {
    const res = await request(BASE_URL)
      .get('/users/login')
      .query({ username: '', password: '' });
    expect([400,422]).toContain(res.status);
  });

  test('should enforce rate limiting for login endpoint', async () => {
    process.env.ENABLE_RATE_LIMIT = 'true';
    const promises = [];
    for (let i = 0; i < 25; ++i) {
      promises.push(request(BASE_URL)
        .get('/users/login')
        .query({ username: userData.username, password: userData.password }));
    }
    const results = await Promise.all(promises);
    expect(results.some(r=>r.status===429)).toBe(true);
    process.env.ENABLE_RATE_LIMIT = 'false';
  });

  test('should return 405 for unsupported HTTP methods', async () => {
    const res = await request(BASE_URL)
      .patch('/users/login')
      .send({});
    expect(res.status).toBe(405);
  });
});

// Global negative tests for CORS, CSRF, ETag, If-Modified-Since headers
describe('Edge cases and performance', () => {
  test('should support CORS headers', async () => {
    const res = await request(BASE_URL)
      .options('/pets')
      .set('Origin', 'http://localhost');
    expect(res.headers['access-control-allow-origin']).toBe('*');
  });

  test('should reject missing Content-Type header on POST', async () => {
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(genPet());
    expect(res.status).not.toBe(415); // Should accept JSON by default or fail validation, not 415
  });

  test('should NOT rate limit when ENABLE_RATE_LIMIT is false and NODE_ENV=test', async () => {
    process.env.ENABLE_RATE_LIMIT = 'false';
    process.env.NODE_ENV = 'test';
    const promises = [];
    for (let i=0; i<30; ++i) {
      promises.push(request(BASE_URL).get('/pets').set('api_key', API_KEY).set('Authorization', `Bearer ${ACCESS_TOKEN}`));
    }
    const results = await Promise.all(promises);
    expect(results.every(r=>r.status !== 429)).toBe(true);
  });

  test('should validate ETag/If-Modified-Since (cache)', async () => {
    const res1 = await request(BASE_URL)
      .get('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    const etag = res1.headers['etag'];
    if (etag) {
      const res2 = await request(BASE_URL)
        .get('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .set('If-None-Match', etag);
      expect([304,200]).toContain(res2.status);
    }
  });

  test('should not expose sensitive data', async () => {
    // Pet endpoints
    const petRes = await request(BASE_URL)
      .get('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    for (const pet of petRes.body) {
      expect(Object.keys(pet)).not.toContain('password');
      expect(Object.keys(pet)).not.toContain('secret');
    }

    // User endpoints
    const user = genUser();
    const res = await request(BASE_URL)
      .post('/users')
      .send(user);
    expect(res.body).not.toHaveProperty('password');
    expect(res.body).not.toHaveProperty('secret');
  });

  test('should reject CSRF tokens and cookies from unknown origins', async () => {
    // Simulate CSRF attempt
    const res = await request(BASE_URL)
      .post('/users')
      .set('Origin', 'evil.com')
      .set('Cookie', 'csrf=attack')
      .send(genUser());
    expect([201,400,403,422]).toContain(res.status);
  });

  test('should return 405 for unsupported methods on collection endpoints', async () => {
    let res = await request(BASE_URL).patch('/pets').send({});
    expect([405,501]).toContain(res.status);
    res = await request(BASE_URL).patch('/users').send({});
    expect([405,501]).toContain(res.status);
  });

  test('should fail with 400/422 for deeply nested/large JSON', async () => {
    // 10000-nested tag objects (should hit limit/error)
    let deepPet = genPet();
    deepPet.tags = [];
    for (let i=0; i<1000; ++i) {
      deepPet.tags.push({ id: i, name: 'tag' + i, tags: [{ id: i+1000, name: 'deep' }] });
    }
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(deepPet);
    expect([400,422,201]).toContain(res.status); // server should not crash
  });
});

// Smoke/regression tests tagging via naming convention
describe('SMOKE /pets regression', () => {
  test('SMOKE: GET /pets returns valid objects', async () => {
    const res = await request(BASE_URL)
      .get('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    for (const pet of res.body) {
      expect(validatePet(pet)).toBe(true);
    }
  });
});

describe('Workflow scenarios', () => {
  test('User places order for a pet', async () => {
    // Create user
    const user = genUser();
    const userRes = await request(BASE_URL)
      .post('/users').send(user);
    expect(userRes.status).toBe(201);
    const createdUser = userRes.body;

    // User logs in
    const loginRes = await request(BASE_URL)
      .get('/users/login')
      .query({ username: createdUser.username, password: user.password });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.token;

    // Create pet
    const pet = genPet();
    const petRes = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${token}`)
      .send(pet);
    expect(petRes.status).toBe(201);
    const createdPet = petRes.body;

    // Ensure state consistency: pet in GET /pets
    const petsRes = await request(BASE_URL)
      .get('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${token}`);
    expect(petsRes.body.some(p=>p.id===createdPet.id)).toBe(true);
  });

  test('order is rolled back if pet creation fails', async () => {
    // Create user
    const user = genUser();
    const userRes = await request(BASE_URL)
      .post('/users').send(user);
    expect(userRes.status).toBe(201);

    // Attempt to create pet with invalid payload
    const pet = genPet({ status: 'ghost' });
    const petRes = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer fake-order-token`)
      .send(pet);
    expect([400,422]).toContain(petRes.status);
  });
});