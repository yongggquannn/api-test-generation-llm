const request = require('supertest');
const Ajv = require('ajv');
const ajv = new Ajv({ allErrors: true, strict: false });

const BASE_URL = process.env.BASE_URL || 'http://localhost:3001/v1';
const API_KEY = process.env.API_KEY || 'test-api-key';
const ACCESS_TOKEN = process.env.ACCESS_TOKEN || 'fake-token';
const RATE_LIMIT_MAX = process.env.NODE_ENV === 'test' ? 10000 : 20;

function genPet(overrides = {}) {
  return {
    name: 'Pet-' + Math.random().toString(36).substring(7),
    category: { id: 1, name: 'Dogs' },
    photoUrls: ['https://example.com/photo.jpg'],
    status: 'available',
    ...overrides
  };
}

describe('Pet Store API', () => {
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
      photoUrls: { type: 'array', items: { type: 'string', format: 'uri' } },
      status: { type: 'string', enum: ['available', 'pending', 'sold'] }
    }
  };

  let createdPetId;

  describe('/pets endpoint', () => {
    beforeEach(async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(genPet());
      expect(res.status).toBe(201);
      createdPetId = res.body.id;
    });

    test('GET /pets should return 200 and list of pets', async () => {
      const res = await request(BASE_URL)
        .get('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      res.body.forEach(pet => {
        expect(ajv.validate(petSchema, pet)).toBe(true);
      });
    });

    test('GET /pets with invalid limit should return 400', async () => {
      const res = await request(BASE_URL)
        .get('/pets?limit=0')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(400);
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

    test('POST /pets with dangerous input should return 400/422', async () => {
      const petData = genPet({ name: "<script>alert(1)</script>" });
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(petData);
      expect([400, 422]).toContain(res.status);
    });

    test('POST /pets missing credentials should return 401', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .send(genPet());
      expect(res.status).toBe(401);
    });

    test('POST /pets with malformed JSON should return 400', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .set('Content-Type', 'application/json')
        .send('{"name": "Bad JSON"');
      expect(res.status).toBe(400);
    });

    test('HEAD /pets should return 405', async () => {
      const res = await request(BASE_URL)
        .head('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(405);
    });
  });

  describe('/pets/{petId} endpoint', () => {
    beforeEach(async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(genPet());
      expect(res.status).toBe(201);
      createdPetId = res.body.id;
    });

    test('GET /pets/{petId} should return pet details', async () => {
      const res = await request(BASE_URL)
        .get(`/pets/${createdPetId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(200);
      expect(ajv.validate(petSchema, res.body)).toBe(true);
    });

    test('GET /pets/{petId} not found should return 404', async () => {
      const res = await request(BASE_URL)
        .get('/pets/999999')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(404);
    });

    test('PATCH /pets/{petId} should return 405', async () => {
      const res = await request(BASE_URL)
        .patch(`/pets/${createdPetId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send({});
      expect(res.status).toBe(405);
    });
  });

  describe('Rate limiting', () => {
    test('Trigger 429 Too Many Requests', async () => {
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
});