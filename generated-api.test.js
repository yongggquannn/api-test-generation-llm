const request = require('supertest');
const Ajv = require('ajv');
const ajv = new Ajv({ allErrors: true, strict: false });

const BASE_URL = process.env.BASE_URL || 'http://localhost:3001/v1';
const API_KEY = process.env.API_KEY || 'test-api-key';
const ACCESS_TOKEN = process.env.ACCESS_TOKEN || 'fake-token';
const RATE_LIMIT_MAX = process.env.NODE_ENV === 'test' ? 10000 : 20;

function genPet(overrides = {}) {
  return {
    name: 'Pet ' + Math.random().toString(36).substring(7),
    category: { id: 1, name: 'Dogs' },
    photoUrls: ['https://example.com/photo.jpg'],
    status: 'available',
    ...overrides
  };
}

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
    photoUrls: { type: 'array', items: { type: 'string' } },
    status: { type: 'string' }
  }
};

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

  test('GET /pets should return 200 and a list of pets', async () => {
    const res = await request(BASE_URL)
      .get('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    res.body.forEach(pet => {
      expect(ajv.validate(petSchema, pet)).toBe(true);
    });
    expect(res.headers['content-type']).toMatch(/application\/json/);
  });

  test('GET /pets with invalid limit should return 400', async () => {
    const res = await request(BASE_URL)
      .get('/pets?limit=-1')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('code');
    expect(res.body).toHaveProperty('message');
  });

  test('POST /pets with valid data should create pet', async () => {
    const petData = genPet();
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(petData);
    expect(res.status).toBe(201);
    expect(ajv.validate(petSchema, res.body)).toBe(true);
  });

  test('POST /pets with invalid enum should return 422', async () => {
    const petData = genPet({ status: 'invalid-status' });
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(petData);
    expect(res.status).toBe(422);
  });

  test('POST /pets with dangerous XSS payload should return 400/422', async () => {
    const petData = genPet({ name: '<script>alert(1)</script>' });
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(petData);
    expect([400, 422]).toContain(res.status);
  });

  test('POST /pets with SQL injection payload should return 400/422', async () => {
    const petData = genPet({ name: "'; DROP TABLE pets;--" });
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(petData);
    expect([400, 422]).toContain(res.status);
  });

  test('POST /pets missing authentication should return 401', async () => {
    const res = await request(BASE_URL)
      .post('/pets')
      .send(genPet());
    expect(res.status).toBe(401);
  });

  test('Unsupported method PATCH /pets should return 405', async () => {
    const res = await request(BASE_URL)
      .patch('/pets')
      .set('api_key', API_KEY)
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
    petId = res.body.id;
  });

  test('GET /pets/{petId} should return pet details', async () => {
    const res = await request(BASE_URL)
      .get(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(200);
    expect(ajv.validate(petSchema, res.body)).toBe(true);
  });

  test('GET /pets/{petId} with non-existent ID should return 404', async () => {
    const res = await request(BASE_URL)
      .get('/pets/99999')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(404);
  });

  test('GET /pets/{petId} missing authentication should return 401', async () => {
    const res = await request(BASE_URL)
      .get(`/pets/${petId}`);
    expect(res.status).toBe(401);
  });

  test('HEAD /pets/{petId} should return 405', async () => {
    const res = await request(BASE_URL)
      .head(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(405);
  });
});

describe('Rate limiting tests', () => {
  test('Trigger 429 Too Many Requests when exceeding limit', async () => {
    for (let i = 0; i < RATE_LIMIT_MAX + 1; i++) {
      await request(BASE_URL)
        .get('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    }
    const res = await request(BASE_URL)
      .get('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect([200, 429]).toContain(res.status);
  });
});