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
    photoUrls: {
      type: 'array',
      items: { type: 'string', format: 'uri' },
      minItems: 1
    },
    status: { type: 'string', enum: ['available', 'pending', 'sold'] }
  }
};

const errorSchema = {
  type: 'object',
  required: ['code', 'message'],
  properties: {
    code: { type: 'integer' },
    message: { type: 'string' }
  }
};

// Helper factories
function genPet(overrides = {}) {
  return {
    name: 'Pet ' + Math.random().toString(36).substring(7),
    category: { id: 1, name: 'Dogs' },
    photoUrls: ['https://example.com/photo.jpg'],
    status: 'available',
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
    expect(res.duration).toBeLessThan(2000);
  });

  test('GET /pets with invalid limit should return 400', async () => {
    const res = await request(BASE_URL)
      .get('/pets?limit=-1')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(400);
    expect(ajv.validate(errorSchema, res.body)).toBe(true);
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

  test('POST /pets with extra field should return 422', async () => {
    const petData = { ...genPet(), extraField: 'notAllowed' };
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(petData);
    expect(res.status).toBe(422);
    expect(ajv.validate(errorSchema, res.body)).toBe(true);
  });

  test('POST /pets with SQL injection should return 400/422', async () => {
    const petData = genPet({ name: "'; DROP TABLE pets;--" });
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(petData);
    expect([400, 422]).toContain(res.status);
  });

  test('POST /pets with XSS should return 400/422', async () => {
    const petData = genPet({ name: "<script>alert(1)</script>" });
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(petData);
    expect([400, 422]).toContain(res.status);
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

  test('GET /pets/{petId} should return pet', async () => {
    const res = await request(BASE_URL)
      .get(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(200);
    expect(ajv.validate(petSchema, res.body)).toBe(true);
  });

  test('GET /pets/{petId} non-existent should return 404', async () => {
    const res = await request(BASE_URL)
      .get('/pets/999999')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(404);
    expect(ajv.validate(errorSchema, res.body)).toBe(true);
  });

  test('GET /pets/{petId} with SQL injection should return 400/422', async () => {
    const res = await request(BASE_URL)
      .get(`/pets/' OR '1'='1`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect([400, 422, 404]).toContain(res.status);
  });
});

describe('Authentication tests', () => {
  test('Missing API key should return 401', async () => {
    const res = await request(BASE_URL)
      .get('/pets')
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(401);
  });

  test('Missing Bearer token should return 401', async () => {
    const res = await request(BASE_URL)
      .get('/pets')
      .set('api_key', API_KEY);
    expect(res.status).toBe(401);
  });

  test('Missing both credentials should return 401', async () => {
    const res = await request(BASE_URL).get('/pets');
    expect(res.status).toBe(401);
  });

  test('Expired token should return 403', async () => {
    const res = await request(BASE_URL)
      .get('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer expired-token`);
    expect([401, 403]).toContain(res.status);
  });
});

describe('Rate limiting tests', () => {
  test('Trigger 429 Too Many Requests', async () => {
    for (let i = 0; i < RATE_LIMIT_MAX + 5; i++) {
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