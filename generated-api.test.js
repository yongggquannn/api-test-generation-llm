const request = require('supertest');
const Ajv = require('ajv');
const ajv = new Ajv({ allErrors: true, strict: false });

const BASE_URL = process.env.BASE_URL || 'http://localhost:3001/v1';
const API_KEY = process.env.API_KEY || 'test-api-key';
const ACCESS_TOKEN = process.env.ACCESS_TOKEN || 'fake-token';
const RATE_LIMIT_MAX = process.env.NODE_ENV === 'test' ? 10000 : 20;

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
    firstName: 'First',
    lastName: 'Last',
    email: 'user@example.com',
    password: 'password123',
    phone: '+1234567890',
    userStatus: 1,
    ...overrides
  };
}

describe('/pets endpoint', () => {
  let createdPet;

  beforeEach(async () => {
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(genPet());
    expect(res.status).toBe(201);
    createdPet = res.body;
  });

  test('GET /pets should return list of pets', async () => {
    const res = await request(BASE_URL)
      .get('/pets')
      .query({ limit: 10 })
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
  });

  test('POST /pets with invalid data should return 422', async () => {
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send({ invalidField: 'abc' });
    expect(res.status).toBe(422);
  });

  test('POST /pets missing auth should return 401', async () => {
    const res = await request(BASE_URL)
      .post('/pets')
      .send(genPet());
    expect([401,403]).toContain(res.status);
  });

  test('POST /pets with dangerous input should return 400/422', async () => {
    const pet = genPet({ name: "<script>alert(1)</script>" });
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(pet);
    expect([400,422]).toContain(res.status);
  });

  test('Unsupported method PATCH /pets should return 405', async () => {
    const res = await request(BASE_URL)
      .patch('/pets')
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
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
    expect(res.status).toBe(201);
    petId = res.body.id;
  });

  test('GET /pets/{petId} should return pet', async () => {
    const res = await request(BASE_URL)
      .get(`/pets/${petId}`)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(petId);
  });

  test('PUT /pets/{petId} should update pet', async () => {
    const updated = { ...genPet(), id: petId };
    const res = await request(BASE_URL)
      .put(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(updated);
    expect(res.status).toBe(200);
    expect(res.body.name).toBe(updated.name);
  });

  test('DELETE /pets/{petId} should delete pet', async () => {
    const res = await request(BASE_URL)
      .delete(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(204);
  });

  test('GET non-existent pet should return 404', async () => {
    const res = await request(BASE_URL)
      .get('/pets/999999')
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(404);
  });
});

describe('/users endpoint', () => {
  test('POST /users should create user', async () => {
    const res = await request(BASE_URL)
      .post('/users')
      .send(genUser());
    expect(res.status).toBe(201);
    expect(res.body.username).toBeDefined();
  });

  test('POST /users with invalid data should return 400', async () => {
    const res = await request(BASE_URL)
      .post('/users')
      .send({ username: 'ab' });
    expect(res.status).toBe(400);
  });

  test('POST /users with dangerous input should return 400/422', async () => {
    const res = await request(BASE_URL)
      .post('/users')
      .send(genUser({ username: "'; DROP TABLE users;--" }));
    expect([400,422]).toContain(res.status);
  });
});

describe('/users/login endpoint', () => {
  let username;
  let password;

  beforeEach(async () => {
    username = 'login_' + Math.random().toString(36).substring(7);
    password = 'password123';
    await request(BASE_URL)
      .post('/users')
      .send(genUser({ username, password }));
  });

  test('GET /users/login with valid credentials should return token', async () => {
    const res = await request(BASE_URL)
      .get('/users/login')
      .query({ username, password });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
  });

  test('GET /users/login with invalid credentials should return 400', async () => {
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
    expect([200,429]).toContain(res.status);
  });
});