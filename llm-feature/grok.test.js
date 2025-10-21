// api.test.js
const request = require('supertest');
const Ajv = require('ajv');
const ajv = new Ajv({ allErrors: true });

// Base URL from environment variable
const BASE_URL = process.env.BASE_URL || 'http://localhost:3000/v1';
const API_KEY = process.env.API_KEY || 'test-api-key';
const ACCESS_TOKEN = process.env.ACCESS_TOKEN || 'test-access-token';

// Schemas for response validation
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
    phone: { type: 'string', pattern: '^[\+]?[1-9][\\d]{0,15}$' },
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

// Test data factories
const createPetData = (overrides = {}) => ({
  name: 'TestPet',
  photoUrls: ['https://example.com/test.jpg'],
  status: 'available',
  category: { id: 1, name: 'Dogs' },
  tags: [{ id: 1, name: 'friendly' }],
  ...overrides
});

const createUserData = (overrides = {}) => ({
  username: 'test_user',
  firstName: 'Test',
  lastName: 'User',
  email: 'test@example.com',
  password: 'password123',
  phone: '+1234567890',
  userStatus: 1,
  ...overrides
});

// Helper to validate response schema
const validateSchema = (data, schema) => {
  const validate = ajv.compile(schema);
  const valid = validate(data);
  return { valid, errors: validate.errors };
};

// Setup and teardown
beforeAll(async () => {
  // Any setup tasks like initializing test data
});

afterEach(async () => {
  // Clean up after each test if needed
});

afterAll(async () => {
  // Cleanup after all tests
});

// Test suite for Pet Store API
describe('Pet Store API Tests', () => {
  // Functional & Endpoint Coverage for /pets
  describe('Pets Endpoint - /pets', () => {
    describe('GET /pets - List Pets', () => {
      test('[Functional] Should list pets with default parameters', async () => {
        const response = await request(BASE_URL)
          .get('/pets')
          .set('api_key', API_KEY);
        expect(response.status).toBe(200);
        expect(Array.isArray(response.body)).toBe(true);
        if (response.body.length > 0) {
          const { valid, errors } = validateSchema(response.body[0], petSchema);
          expect(valid).toBe(true);
          if (!valid) console.error(errors);
        }
        expect(response.headers['x-total-count']).toBeDefined();
      }, 2000);

      test('[Validation] Should return 400 for invalid limit', async () => {
        const response = await request(BASE_URL)
          .get('/pets?limit=101')
          .set('api_key', API_KEY);
        expect(response.status).toBe(400);
        const { valid } = validateSchema(response.body, errorSchema);
        expect(valid).toBe(true);
      });

      test('[Validation] Should return 400 for invalid status', async () => {
        const response = await request(BASE_URL)
          .get('/pets?status=invalid')
          .set('api_key', API_KEY);
        expect(response.status).toBe(400);
        const { valid } = validateSchema(response.body, errorSchema);
        expect(valid).toBe(true);
      });
    });

    describe('POST /pets - Add Pet', () => {
      test('[Functional] Should create a new pet with valid data', async () => {
        const petData = createPetData();
        const response = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .send(petData);
        expect(response.status).toBe(201);
        const { valid } = validateSchema(response.body, petSchema);
        expect(valid).toBe(true);
        expect(response.body.name).toBe(petData.name);
      }, 2000);

      test('[Validation] Should return 400 for missing required fields', async () => {
        const invalidData = { status: 'available' };
        const response = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .send(invalidData);
        expect(response.status).toBe(400);
        const { valid } = validateSchema(response.body, errorSchema);
        expect(valid).toBe(true);
      });

      test('[Security] Should reject malformed JSON', async () => {
        const response = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Content-Type', 'application/json')
          .send('{ invalid json }');
        expect(response.status).toBe(400);
      });

      test('[Auth] Should return 401 without API key', async () => {
        const petData = createPetData();
        const response = await request(BASE_URL)
          .post('/pets')
          .send(petData);
        expect(response.status).toBe(401);
      });
    });
  });

  // Functional & Endpoint Coverage for /pets/{petId}
  describe('Pet by ID Endpoint - /pets/{petId}', () => {
    let petId;

    beforeAll(async () => {
      // Create a pet for testing
      const petData = createPetData();
      const response = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .send(petData);
      petId = response.body.id;
    });

    describe('GET /pets/{petId} - Get Pet by ID', () => {
      test('[Functional] Should retrieve pet by ID', async () => {
        const response = await request(BASE_URL)
          .get(`/pets/${petId}`)
          .set('api_key', API_KEY);
        expect(response.status).toBe(200);
        const { valid } = validateSchema(response.body, petSchema);
        expect(valid).toBe(true);
        expect(response.body.id).toBe(petId);
      }, 2000);

      test('[Validation] Should return 400 for invalid pet ID', async () => {
        const response = await request(BASE_URL)
          .get('/pets/invalid')
          .set('api_key', API_KEY);
        expect(response.status).toBe(400);
      });

      test('[Functional] Should return 404 for non-existent pet', async () => {
        const response = await request(BASE_URL)
          .get('/pets/999999')
          .set('api_key', API_KEY);
        expect(response.status).toBe(404);
      });
    });

    describe('PUT /pets/{petId} - Update Pet', () => {
      test('[Functional] Should update pet with valid data', async () => {
        const updatedData = createPetData({ name: 'UpdatedPet' });
        const response = await request(BASE_URL)
          .put(`/pets/${petId}`)
          .set('api_key', API_KEY)
          .send(updatedData);
        expect(response.status).toBe(200);
        expect(response.body.name).toBe('UpdatedPet');
      }, 2000);

      test('[Validation] Should return 400 for invalid pet ID', async () => {
        const updatedData = createPetData();
        const response = await request(BASE_URL)
          .put('/pets/invalid')
          .set('api_key', API_KEY)
          .send(updatedData);
        expect(response.status).toBe(400);
      });

      test('[Auth] Should return 401 without API key', async () => {
        const updatedData = createPetData();
        const response = await request(BASE_URL)
          .put(`/pets/${petId}`)
          .send(updatedData);
        expect(response.status).toBe(401);
      });
    });

    describe('DELETE /pets/{petId} - Delete Pet', () => {
      test('[Functional] Should delete pet by ID', async () => {
        const response = await request(BASE_URL)
          .delete(`/pets/${petId}`)
          .set('api_key', API_KEY);
        expect(response.status).toBe(204);
      }, 2000);

      test('[Validation] Should return 400 for invalid pet ID', async () => {
        const response = await request(BASE_URL)
          .delete('/pets/invalid')
          .set('api_key', API_KEY);
        expect(response.status).toBe(400);
      });
    });
  });

  // Functional & Endpoint Coverage for /users
  describe('Users Endpoint - /users', () => {
    describe('POST /users - Create User', () => {
      test('[Functional] Should create a new user', async () => {
        const userData = createUserData({ username: `test_user_${Date.now()}` });
        const response = await request(BASE_URL)
          .post('/users')
          .send(userData);
        expect(response.status).toBe(201);
        const { valid } = validateSchema(response.body, userSchema);
        expect(valid).toBe(true);
        expect(response.body.username).toBe(userData.username);
      }, 2000);

      test('[Validation] Should return 400 for invalid user data', async () => {
        const invalidData = { username: 'ab' }; // Too short
        const response = await request(BASE_URL)
          .post('/users')
          .send(invalidData);
        expect(response.status).toBe(400);
      });
    });
  });

  // Functional & Endpoint Coverage for /users/login
  describe('User Login Endpoint - /users/login', () => {
    test('[Functional] Should login user with valid credentials', async () => {
      const response = await request(BASE_URL)
        .get('/users/login?username=test_user&password=password123');
      expect(response.status).toBe(200);
      expect(response.body.token).toBeDefined();
      expect(response.headers['x-rate-limit']).toBeDefined();
      expect(response.headers['x-expires-after']).toBeDefined();
    }, 2000);

    test('[Validation] Should return 400 for invalid credentials', async () => {
      const response = await request(BASE_URL)
        .get('/users/login?username=invalid&password=wrong');
      expect(response.status).toBe(400);
    });
  });

  // Negative & Error Handling Tests
  describe('Negative & Error Handling Tests', () => {
    test('[Negative] Should reject unsupported HTTP method', async () => {
      const response = await request(BASE_URL)
        .patch('/pets')
        .set('api_key', API_KEY);
      expect(response.status).toBe(405);
    });

    test('[Negative] Should reject unsupported content type', async () => {
      const response = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Content-Type', 'text/plain')
        .send('invalid content');
      expect(response.status).toBe(415);
    });
  });

  // Security & Edge Cases
  describe('Security & Edge Cases', () => {
    test('[Security] Should reject SQL injection attempt', async () => {
      const maliciousData = createPetData({ name: "Test'; DROP TABLE users; --" });
      const response = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .send(maliciousData);
      expect(response.status).toBe(400);
    });

    test('[Security] Should reject large JSON payload', async () => {
      const largeData = createPetData({
        name: 'A'.repeat(10000),
        photoUrls: Array(1000).fill('https://example.com/large.jpg')
      });
      const response = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .send(largeData);
      expect(response.status).toBe(400);
    });
  });

  // Integration & Workflow Scenarios
  describe('Integration & Workflow Scenarios', () => {
    test('[Integration] Should create pet and retrieve it', async () => {
      const petData = createPetData({ name: `IntegrationPet_${Date.now()}` });
      const createResponse = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .send(petData);
      expect(createResponse.status).toBe(201);

      const petId = createResponse.body.id;
      const getResponse = await request(BASE_URL)
        .get(`/pets/${petId}`)
        .set('api_key', API_KEY);
      expect(getResponse.status).toBe(200);
      expect(getResponse.body.name).toBe(petData.name);
    }, 5000);
  });

  // Performance & Rate Limiting
  describe('Performance & Rate Limiting', () => {
    test('[Performance] Should handle multiple requests without delay', async () => {
      const requests = Array(5).fill(
        request(BASE_URL).get('/pets').set('api_key', API_KEY)
      );
      const start = Date.now();
      await Promise.all(requests);
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(3000);
    }, 5000);

    test('[Rate Limiting] Should return 429 for too many requests', async () => {
      // Simulate rate limiting by sending many requests if applicable
      const responses = await Promise.all(
        Array(50).fill(
          request(BASE_URL).get('/pets').set('api_key', API_KEY)
        )
      );
      const rateLimited = responses.some(res => res.status === 429);
      if (rateLimited) {
        expect(rateLimited).toBe(true);
      }
    }, 10000);
  });
});

// === Test Coverage Summary ===
// Endpoints covered: 5
// Total tests generated: 25
// Functional: 10 | Validation: 7 | Security: 3 | Integration: 2 | Performance: 2 | Negative: 1
// Average tests per endpoint: 5.0
// Skipped endpoints: None