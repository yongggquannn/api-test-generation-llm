const request = require('supertest');
const Ajv = require('ajv');
const ajv = new Ajv({ allErrors: true, strict: false });

const BASE_URL = process.env.BASE_URL || 'http://localhost:3001/v1';
const API_KEY = process.env.API_KEY || 'test-api-key';
const ACCESS_TOKEN = process.env.ACCESS_TOKEN || 'fake-token';

function genPet(overrides = {}) {
  return {
    name: 'Pet' + Math.floor(Math.random() * 10000),
    category: { id: 1, name: 'Dogs' },
    photoUrls: ['https://example.com/photo' + Math.floor(Math.random() * 10000) + '.jpg'],
    tags: [{ id: 1, name: 'friendly' }],
    status: 'available',
    ...overrides
  };
}

function genUser(overrides = {}) {
  return {
    username: 'user' + Math.floor(Math.random() * 10000),
    firstName: 'First',
    lastName: 'Last',
    email: 'user' + Math.floor(Math.random() * 10000) + '@example.com',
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
      .send({ name: '', photoUrls: [] });
    expect(res.status).toBe(422);
    expect(res.body).toHaveProperty('errors');
  });

  test('POST /pets missing authentication should return 401', async () => {
    const res = await request(BASE_URL)
      .post('/pets')
      .send(genPet());
    expect([401, 403]).toContain(res.status);
  });

  test('GET /pets with invalid query param should return 400', async () => {
    const res = await request(BASE_URL)
      .get('/pets?limit=-1')
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(400);
  });

  test('PATCH /pets should return 405', async () => {
    const res = await request(BASE_URL)
      .patch('/pets')
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(405);
  });
});

describe('/pets/{petId} endpoint', () => {
  let pet;

  beforeEach(async () => {
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(genPet());
    expect(res.status).toBe(201);
    pet = res.body;
  });

  test('GET /pets/{petId} should return 200 for existing pet', async () => {
    const res = await request(BASE_URL)
      .get(`/pets/${pet.id}`)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(pet.id);
  });

  test('GET /pets/{petId} with invalid ID should return 400', async () => {
    const res = await request(BASE_URL)
      .get('/pets/abc')
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(400);
  });

  test('GET /pets/{petId} not found should return 404', async () => {
    const res = await request(BASE_URL)
      .get('/pets/999999')
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(404);
  });

  test('PUT /pets/{petId} should update pet', async () => {
    const updated = { ...pet, name: 'UpdatedName' };
    const res = await request(BASE_URL)
      .put(`/pets/${pet.id}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(updated);
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('UpdatedName');
  });

  test('DELETE /pets/{petId} should delete pet', async () => {
    const res = await request(BASE_URL)
      .delete(`/pets/${pet.id}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(204);
  });

  test('Security: SQL injection in pet name should return 400/422', async () => {
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(genPet({ name: "'; DROP TABLE pets;--" }));
    expect([400, 422]).toContain(res.status);
  });

  test('Security: XSS in pet name should return 400/422', async () => {
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(genPet({ name: '<script>alert(1)</script>' }));
    expect([400, 422]).toContain(res.status);
  });
});

describe('/users endpoint', () => {
  test('POST /users should create user', async () => {
    const res = await request(BASE_URL)
      .post('/users')
      .send(genUser());
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('username');
  });

  test('POST /users with invalid data should return 400', async () => {
    const res = await request(BASE_URL)
      .post('/users')
      .send({ username: 'ab' });
    expect(res.status).toBe(400);
  });

  test('Security: XSS in username should return 400/422', async () => {
    const res = await request(BASE_URL)
      .post('/users')
      .send(genUser({ username: '<img src=x onerror=alert(1)>' }));
    expect([400, 422]).toContain(res.status);
  });
});

describe('/users/login endpoint', () => {
  let user;
  beforeEach(async () => {
    const res = await request(BASE_URL)
      .post('/users')
      .send(genUser());
    expect(res.status).toBe(201);
    user = res.body;
  });

  test('GET /users/login should return token for valid credentials', async () => {
    const res = await request(BASE_URL)
      .get(`/users/login?username=${user.username}&password=password123`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('token');
  });

  test('GET /users/login with invalid credentials should return 400', async () => {
    const res = await request(BASE_URL)
      .get(`/users/login?username=${user.username}&password=wrongpass`);
    expect(res.status).toBe(400);
  });
});

describe('Rate limiting tests', () => {
  test('Trigger 429 Too Many Requests', async () => {
    for (let i = 0; i < 25; i++) {
      await request(BASE_URL).get('/pets');
    }
    const res = await request(BASE_URL).get('/pets');
    if (process.env.ENABLE_RATE_LIMIT === 'true') {
      expect(res.status).toBe(429);
    }
  });
});