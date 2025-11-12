const request = require('supertest');
const Ajv = require('ajv');
const ajv = new Ajv({ allErrors: true, strict: false });

const BASE_URL = process.env.BASE_URL || 'http://localhost:3001/v1';
const API_KEY = process.env.API_KEY || 'test-api-key';
const ACCESS_TOKEN = process.env.ACCESS_TOKEN || 'fake-token';

function genPet(overrides = {}) {
  return {
    name: 'TestPet_' + Math.random().toString(36).substring(7),
    category: { id: 1, name: 'Dogs' },
    photoUrls: ['https://example.com/photo.jpg'],
    tags: [{ id: 1, name: 'friendly' }],
    status: 'available',
    ...overrides
  };
}

function genUser(overrides = {}) {
  return {
    username: 'user_' + Math.random().toString(36).substring(7),
    firstName: 'Test',
    lastName: 'User',
    email: 'test@example.com',
    password: 'password123',
    phone: '+1234567890',
    userStatus: 1,
    ...overrides
  };
}

describe('/pets endpoint', () => {
  let petId;

  beforeEach(async () => {
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(genPet());
    petId = res.body.id;
  });

  test('GET /pets should return 200 and array of pets', async () => {
    const res = await request(BASE_URL)
      .get('/pets')
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.headers).toHaveProperty('x-total-count');
  });

  test('POST /pets with invalid data should return 422', async () => {
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send({ invalidField: 'abc' });
    expect(res.status).toBe(422);
    expect(res.body).toHaveProperty('errors');
  });

  test('GET /pets/{petId} should return pet', async () => {
    const res = await request(BASE_URL)
      .get(`/pets/${petId}`)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('id', petId);
  });

  test('PUT /pets/{petId} should update pet', async () => {
    const updated = genPet({ name: 'UpdatedName' });
    const res = await request(BASE_URL)
      .put(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(updated);
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('UpdatedName');
  });

  test('DELETE /pets/{petId} should delete pet', async () => {
    const res = await request(BASE_URL)
      .delete(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(204);
  });

  test('Security: SQL injection in name should return 400', async () => {
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(genPet({ name: "'; DROP TABLE users;--" }));
    expect([400, 422]).toContain(res.status);
  });

  test('Security: XSS in name should return 400', async () => {
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(genPet({ name: "<script>alert(1)</script>" }));
    expect([400, 422]).toContain(res.status);
  });
});

describe('/users endpoint', () => {
  let username;

  beforeEach(async () => {
    const res = await request(BASE_URL)
      .post('/users')
      .send(genUser());
    username = res.body.username;
  });

  test('POST /users with valid data should create user', async () => {
    const res = await request(BASE_URL)
      .post('/users')
      .send(genUser());
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('username');
  });

  test('GET /users/login with valid credentials should return token', async () => {
    const res = await request(BASE_URL)
      .get('/users/login')
      .query({ username, password: 'password123' });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('token');
  });

  test('GET /users/login with invalid credentials should return 400', async () => {
    const res = await request(BASE_URL)
      .get('/users/login')
      .query({ username: 'invalid', password: 'wrong' });
    expect(res.status).toBe(400);
  });
});

describe('Authentication tests', () => {
  test('POST /pets without credentials should return 401', async () => {
    const res = await request(BASE_URL)
      .post('/pets')
      .send(genPet());
    expect(res.status).toBe(401);
  });

  test('POST /pets with only API key should return 401 if OAuth required', async () => {
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .send(genPet());
    expect([401, 403]).toContain(res.status);
  });
});

describe('Rate limiting tests', () => {
  test('GET /pets should return 429 when rate limit exceeded', async () => {
    for (let i = 0; i < 25; i++) {
      await request(BASE_URL).get('/pets');
    }
    const res = await request(BASE_URL).get('/pets');
    if (process.env.ENABLE_RATE_LIMIT === 'true') {
      expect(res.status).toBe(429);
    }
  });
});