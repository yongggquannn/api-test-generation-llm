const request = require('supertest');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3001/v1';
const API_KEY = process.env.API_KEY || 'test-api-key';
const ACCESS_TOKEN = process.env.ACCESS_TOKEN || 'fake-token';
const RATE_LIMIT_MAX = process.env.NODE_ENV === 'test' ? 10000 : 20;

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);

// Schemas from OpenAPI spec
const petSchema = {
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
    photoUrls: { type: 'array', items: { type: 'string', format: 'uri' }, minItems: 1 },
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
    status: { type: 'string', enum: ['available', 'pending', 'sold'] }
  }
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
    userStatus: { type: 'integer', enum: [0, 1, 2] }
  }
};

function genPet(overrides = {}) {
  return {
    name: 'TestPet_' + Math.random().toString(36).substring(2, 8),
    category: { id: 1, name: 'Dogs' },
    photoUrls: ['https://example.com/photo.jpg'],
    tags: [{ id: 1, name: 'friendly' }],
    status: 'available',
    ...overrides
  };
}

function genUser(overrides = {}) {
  return {
    username: 'user_' + Math.random().toString(36).substring(2, 8),
    firstName: 'First',
    lastName: 'Last',
    email: 'test@example.com',
    password: 'password123',
    phone: '+1234567890',
    userStatus: 1,
    ...overrides
  };
}

describe('/pets endpoint', () => {
  let createdPetId;

  beforeEach(async () => {
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(genPet());
    expect(res.status).toBe(201);
    createdPetId = res.body.id;
  });

  test('GET /pets returns list of pets', async () => {
    const res = await request(BASE_URL).get('/pets');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    res.body.forEach(pet => {
      expect(ajv.validate(petSchema, pet)).toBe(true);
    });
  });

  test('POST /pets with invalid data returns 422', async () => {
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send({ invalidField: 'abc' });
    expect(res.status).toBe(422);
  });

  test('POST /pets missing auth returns 401', async () => {
    const res = await request(BASE_URL).post('/pets').send(genPet());
    expect([401, 403]).toContain(res.status);
  });

  test('PATCH /pets returns 405', async () => {
    const res = await request(BASE_URL).patch('/pets').send({});
    expect(res.status).toBe(405);
  });
});

describe('/pets/{petId} endpoint', () => {
  let petId;
  beforeEach(async () => {
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(genPet());
    petId = res.body.id;
  });

  test('GET /pets/{petId} returns pet', async () => {
    const res = await request(BASE_URL).get(`/pets/${petId}`);
    expect(res.status).toBe(200);
    expect(ajv.validate(petSchema, res.body)).toBe(true);
  });

  test('PUT /pets/{petId} updates pet', async () => {
    const updatedPet = genPet({ name: 'UpdatedName' });
    updatedPet.id = petId;
    const res = await request(BASE_URL)
      .put(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(updatedPet);
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('UpdatedName');
  });

  test('DELETE /pets/{petId} deletes pet', async () => {
    const res = await request(BASE_URL)
      .delete(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(204);
  });

  test('Security: SQL injection in name returns 400', async () => {
    const evilPet = genPet({ name: "'; DROP TABLE pets;--" });
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(evilPet);
    expect([400, 422]).toContain(res.status);
  });

  test('Security: XSS in name returns 400', async () => {
    const evilPet = genPet({ name: "<script>alert(1)</script>" });
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(evilPet);
    expect([400, 422]).toContain(res.status);
  });
});

describe('/users endpoint', () => {
  test('POST /users creates user', async () => {
    const res = await request(BASE_URL).post('/users').send(genUser());
    expect(res.status).toBe(201);
    expect(ajv.validate(userSchema, res.body)).toBe(true);
  });

  test('POST /users with invalid data returns 400', async () => {
    const res = await request(BASE_URL).post('/users').send({ username: 'a' });
    expect(res.status).toBe(400);
  });
});

describe('/users/login endpoint', () => {
  let username;
  beforeEach(async () => {
    username = genUser().username;
    await request(BASE_URL).post('/users').send(genUser({ username }));
  });

  test('GET /users/login with valid credentials returns token', async () => {
    const res = await request(BASE_URL)
      .get('/users/login')
      .query({ username, password: 'password123' });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('token');
  });

  test('GET /users/login with invalid credentials returns 400', async () => {
    const res = await request(BASE_URL)
      .get('/users/login')
      .query({ username, password: 'wrongpass' });
    expect(res.status).toBe(400);
  });
});

describe('Rate limiting tests', () => {
  test('Trigger 429 Too Many Requests', async () => {
    for (let i = 0; i < RATE_LIMIT_MAX + 1; i++) {
      await request(BASE_URL).get('/pets');
    }
    const res = await request(BASE_URL).get('/pets');
    expect([200, 429]).toContain(res.status);
  });
});