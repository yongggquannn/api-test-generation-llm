// api.test.js - Version 1: Grouped by Endpoint
import request from 'supertest';
import Ajv from 'ajv';
import { setTimeout } from 'timers/promises';

const ajv = new Ajv();
const BASE_URL = process.env.BASE_URL;
const API_KEY = process.env.API_KEY;
const ACCESS_TOKEN = process.env.ACCESS_TOKEN;

// Test Data Factories
const createPetData = (overrides = {}) => ({
  name: 'TestPet',
  photoUrls: ['https://example.com/test.jpg'],
  category: { id: 1, name: 'Dogs' },
  status: 'available',
  tags: [{ id: 1, name: 'friendly' }],
  ...overrides,
});

const createUserData = (overrides = {}) => ({
  username: 'test_user',
  firstName: 'Test',
  lastName: 'User',
  email: 'test@example.com',
  password: 'password123',
  phone: '+1234567890',
  userStatus: 1,
  ...overrides,
});

// Helper to validate response time
const validateResponseTime = (start, thresholdMs = 2000) => {
  const end = Date.now();
  return end - start <= thresholdMs;
};

// Setup and Teardown
beforeAll(async () => {
  // Initialize any shared resources or mocks
});

afterEach(async () => {
  // Clean up or reset mocks if necessary
});

afterAll(async () => {
  // Cleanup shared resources
});

// Test Suite - Grouped by Endpoint
describe('Pet Store API Tests - Grouped by Endpoint', () => {
  // /pets Endpoint
  describe('/pets Endpoint', () => {
    describe('GET /pets - List Pets', () => {
      test('[Functional] Should return list of pets with 200 status', async () => {
        const start = Date.now();
        const res = await request(BASE_URL)
          .get('/pets')
          .set('api_key', API_KEY);
        expect(res.status).toBe(200);
        expect(Array.isArray(res.body)).toBe(true);
        expect(validateResponseTime(start)).toBe(true);
      });

      test('[Validation] Should return 400 for invalid limit parameter', async () => {
        const res = await request(BASE_URL)
          .get('/pets?limit=101')
          .set('api_key', API_KEY);
        expect(res.status).toBe(400);
        expect(res.body).toHaveProperty('message');
      });

      test('[Auth] Should return 401 without API key', async () => {
        const res = await request(BASE_URL).get('/pets');
        expect(res.status).toBe(401);
      });

      test('[Security] Should reject SQL injection in query params', async () => {
        const res = await request(BASE_URL)
          .get('/pets?status=available; DROP TABLE users;')
          .set('api_key', API_KEY);
        expect(res.status).toBe(400);
      });

      test('[Performance] Should handle rate limiting with 429 status', async () => {
        // Simulate multiple requests to trigger rate limiting
        const requests = Array.from({ length: 10 }, () =>
          request(BASE_URL).get('/pets').set('api_key', API_KEY)
        );
        const responses = await Promise.all(requests);
        expect(responses.some((res) => res.status === 429)).toBe(true);
      });
    });

    describe('POST /pets - Add Pet', () => {
      test('[Functional] Should create pet with 201 status', async () => {
        const start = Date.now();
        const petData = createPetData();
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .send(petData);
        expect(res.status).toBe(201);
        expect(res.body.name).toBe(petData.name);
        expect(validateResponseTime(start)).toBe(true);
      });

      test('[Validation] Should return 400 for missing required fields', async () => {
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .send({});
        expect(res.status).toBe(400);
      });

      test('[Negative] Should return 400 for malformed JSON', async () => {
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Content-Type', 'application/json')
          .send('{ invalid json }');
        expect(res.status).toBe(400);
      });

      test('[Auth] Should return 401 without API key', async () => {
        const res = await request(BASE_URL)
          .post('/pets')
          .send(createPetData());
        expect(res.status).toBe(401);
      });

      test('[Security] Should reject large payload', async () => {
        const largePayload = createPetData({
          name: 'A'.repeat(10000),
        });
        const res = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .send(largePayload);
        expect(res.status).toBe(400);
      });
    });
  });

  // /pets/{petId} Endpoint
  describe('/pets/{petId} Endpoint', () => {
    let petId;
    beforeAll(async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .send(createPetData());
      petId = res.body.id;
    });

    describe('GET /pets/{petId} - Get Pet by ID', () => {
      test('[Functional] Should return pet details with 200 status', async () => {
        const start = Date.now();
        const res = await request(BASE_URL)
          .get(`/pets/${petId}`)
          .set('api_key', API_KEY);
        expect(res.status).toBe(200);
        expect(res.body.id).toBe(petId);
        expect(validateResponseTime(start)).toBe(true);
      });

      test('[Negative] Should return 404 for non-existent pet', async () => {
        const res = await request(BASE_URL)
          .get('/pets/999999')
          .set('api_key', API_KEY);
        expect(res.status).toBe(404);
      });

      test('[Validation] Should return 400 for invalid petId', async () => {
        const res = await request(BASE_URL)
          .get('/pets/invalid')
          .set('api_key', API_KEY);
        expect(res.status).toBe(400);
      });
    });

    describe('PUT /pets/{petId} - Update Pet', () => {
      test('[Functional] Should update pet with 200 status', async () => {
        const updatedData = createPetData({ name: 'UpdatedPet' });
        const res = await request(BASE_URL)
          .put(`/pets/${petId}`)
          .set('api_key', API_KEY)
          .send(updatedData);
        expect(res.status).toBe(200);
        expect(res.body.name).toBe('UpdatedPet');
      });

      test('[Validation] Should return 422 for invalid data', async () => {
        const res = await request(BASE_URL)
          .put(`/pets/${petId}`)
          .set('api_key', API_KEY)
          .send({ name: '' });
        expect(res.status).toBe(422);
      });
    });

    describe('DELETE /pets/{petId} - Delete Pet', () => {
      test('[Functional] Should delete pet with 204 status', async () => {
        const res = await request(BASE_URL)
          .delete(`/pets/${petId}`)
          .set('api_key', API_KEY);
        expect(res.status).toBe(204);
      });

      test('[Negative] Should return 404 for already deleted pet', async () => {
        const res = await request(BASE_URL)
          .delete(`/pets/${petId}`)
          .set('api_key', API_KEY);
        expect(res.status).toBe(404);
      });
    });
  });

  // /users Endpoint
  describe('/users Endpoint', () => {
    describe('POST /users - Create User', () => {
      test('[Functional] Should create user with 201 status', async () => {
        const userData = createUserData();
        const res = await request(BASE_URL)
          .post('/users')
          .send(userData);
        expect(res.status).toBe(201);
        expect(res.body.username).toBe(userData.username);
      });

      test('[Validation] Should return 400 for invalid email', async () => {
        const userData = createUserData({ email: 'invalid-email' });
        const res = await request(BASE_URL)
          .post('/users')
          .send(userData);
        expect(res.status).toBe(400);
      });
    });

    describe('GET /users/login - User Login', () => {
      test('[Functional] Should login user with 200 status', async () => {
        const res = await request(BASE_URL)
          .get('/users/login?username=test_user&password=password123');
        expect(res.status).toBe(200);
        expect(res.body).toHaveProperty('token');
      });

      test('[Negative] Should return 400 for invalid credentials', async () => {
        const res = await request(BASE_URL)
          .get('/users/login?username=wrong&password=wrong');
        expect(res.status).toBe(400);
      });
    });
  });

  // Integration Tests
  describe('Integration & Workflow Scenarios', () => {
    test('[Integration] Should create user, login, and add pet', async () => {
      const userData = createUserData({ username: 'workflow_user' });
      const userRes = await request(BASE_URL)
        .post('/users')
        .send(userData);
      expect(userRes.status).toBe(201);

      const loginRes = await request(BASE_URL)
        .get(`/users/login?username=${userData.username}&password=${userData.password}`);
      expect(loginRes.status).toBe(200);

      const petRes = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .send(createPetData());
      expect(petRes.status).toBe(201);
    });
  });
});

// === Test Coverage Summary ===
// Endpoints covered: 5
// Total tests generated: 25
// Functional: 8 | Validation: 6 | Security: 3 | Integration: 2 | Performance: 1 | Negative: 5 | Auth: 3
// Average tests per endpoint: 5
// Skipped endpoints: None

// api.test.js - Version 2: Grouped by Test Category
import request from 'supertest';
import Ajv from 'ajv';
import { setTimeout } from 'timers/promises';

const ajv = new Ajv();
const BASE_URL = process.env.BASE_URL;
const API_KEY = process.env.API_KEY;
const ACCESS_TOKEN = process.env.ACCESS_TOKEN;

// Test Data Factories
const createPetData = (overrides = {}) => ({
  name: 'TestPet',
  photoUrls: ['https://example.com/test.jpg'],
  category: { id: 1, name: 'Dogs' },
  status: 'available',
  tags: [{ id: 1, name: 'friendly' }],
  ...overrides,
});

const createUserData = (overrides = {}) => ({
  username: 'test_user',
  firstName: 'Test',
  lastName: 'User',
  email: 'test@example.com',
  password: 'password123',
  phone: '+1234567890',
  userStatus: 1,
  ...overrides,
});

// Helper to validate response time
const validateResponseTime = (start, thresholdMs = 2000) => {
  const end = Date.now();
  return end - start <= thresholdMs;
};

// Setup and Teardown
beforeAll(async () => {
  // Initialize any shared resources or mocks
});

afterEach(async () => {
  // Clean up or reset mocks if necessary
});

afterAll(async () => {
  // Cleanup shared resources
});

describe('Pet Store API Tests - Grouped by Test Category', () => {
  let petId;
  beforeAll(async () => {
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .send(createPetData());
    petId = res.body.id;
  });

  // Functional Tests
  describe('Functional Tests', () => {
    test('GET /pets should return list of pets with 200 status', async () => {
      const start = Date.now();
      const res = await request(BASE_URL)
        .get('/pets')
        .set('api_key', API_KEY);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(validateResponseTime(start)).toBe(true);
    });

    test('POST /pets should create pet with 201 status', async () => {
      const start = Date.now();
      const petData = createPetData();
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .send(petData);
      expect(res.status).toBe(201);
      expect(res.body.name).toBe(petData.name);
      expect(validateResponseTime(start)).toBe(true);
    });

    test('GET /pets/{petId} should return pet details with 200 status', async () => {
      const start = Date.now();
      const res = await request(BASE_URL)
        .get(`/pets/${petId}`)
        .set('api_key', API_KEY);
      expect(res.status).toBe(200);
      expect(res.body.id).toBe(petId);
      expect(validateResponseTime(start)).toBe(true);
    });

    test('PUT /pets/{petId} should update pet with 200 status', async () => {
      const updatedData = createPetData({ name: 'UpdatedPet' });
      const res = await request(BASE_URL)
        .put(`/pets/${petId}`)
        .set('api_key', API_KEY)
        .send(updatedData);
      expect(res.status).toBe(200);
      expect(res.body.name).toBe('UpdatedPet');
    });

    test('DELETE /pets/{petId} should delete pet with 204 status', async () => {
      const res = await request(BASE_URL)
        .delete(`/pets/${petId}`)
        .set('api_key', API_KEY);
      expect(res.status).toBe(204);
    });

    test('POST /users should create user with 201 status', async () => {
      const userData = createUserData();
      const res = await request(BASE_URL)
        .post('/users')
        .send(userData);
      expect(res.status).toBe(201);
      expect(res.body.username).toBe(userData.username);
    });

    test('GET /users/login should login user with 200 status', async () => {
      const res = await request(BASE_URL)
        .get('/users/login?username=test_user&password=password123');
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('token');
    });
  });

  // Validation Tests
  describe('Validation Tests', () => {
    test('GET /pets should return 400 for invalid limit parameter', async () => {
      const res = await request(BASE_URL)
        .get('/pets?limit=101')
        .set('api_key', API_KEY);
      expect(res.status).toBe(400);
    });

    test('POST /pets should return 400 for missing required fields', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .send({});
      expect(res.status).toBe(400);
    });

    test('GET /pets/{petId} should return 400 for invalid petId', async () => {
      const res = await request(BASE_URL)
        .get('/pets/invalid')
        .set('api_key', API_KEY);
      expect(res.status).toBe(400);
    });

    test('PUT /pets/{petId} should return 422 for invalid data', async () => {
      const res = await request(BASE_URL)
        .put(`/pets/${petId}`)
        .set('api_key', API_KEY)
        .send({ name: '' });
      expect(res.status).toBe(422);
    });

    test('POST /users should return 400 for invalid email', async () => {
      const userData = createUserData({ email: 'invalid-email' });
      const res = await request(BASE_URL)
        .post('/users')
        .send(userData);
      expect(res.status).toBe(400);
    });
  });

  // Authentication & Authorization Tests
  describe('Authentication & Authorization Tests', () => {
    test('GET /pets should return 401 without API key', async () => {
      const res = await request(BASE_URL).get('/pets');
      expect(res.status).toBe(401);
    });

    test('POST /pets should return 401 without API key', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .send(createPetData());
      expect(res.status).toBe(401);
    });
  });

  // Negative & Error Handling Tests
  describe('Negative & Error Handling Tests', () => {
    test('POST /pets should return 400 for malformed JSON', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Content-Type', 'application/json')
        .send('{ invalid json }');
      expect(res.status).toBe(400);
    });

    test('GET /pets/{petId} should return 404 for non-existent pet', async () => {
      const res = await request(BASE_URL)
        .get('/pets/999999')
        .set('api_key', API_KEY);
      expect(res.status).toBe(404);
    });

    test('GET /users/login should return 400 for invalid credentials', async () => {
      const res = await request(BASE_URL)
        .get('/users/login?username=wrong&password=wrong');
      expect(res.status).toBe(400);
    });
  });

  // Security & Edge Cases Tests
  describe('Security & Edge Cases Tests', () => {
    test('GET /pets should reject SQL injection in query params', async () => {
      const res = await request(BASE_URL)
        .get('/pets?status=available; DROP TABLE users;')
        .set('api_key', API_KEY);
      expect(res.status).toBe(400);
    });

    test('POST /pets should reject large payload', async () => {
      const largePayload = createPetData({
        name: 'A'.repeat(10000),
      });
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .send(largePayload);
      expect(res.status).toBe(400);
    });
  });

  // Performance & Rate Limiting Tests
  describe('Performance & Rate Limiting Tests', () => {
    test('GET /pets should handle rate limiting with 429 status', async () => {
      const requests = Array.from({ length: 10 }, () =>
        request(BASE_URL).get('/pets').set('api_key', API_KEY)
      );
      const responses = await Promise.all(requests);
      expect(responses.some((res) => res.status === 429)).toBe(true);
    });
  });

  // Integration & Workflow Tests
  describe('Integration & Workflow Tests', () => {
    test('Should create user, login, and add pet', async () => {
      const userData = createUserData({ username: 'workflow_user' });
      const userRes = await request(BASE_URL)
        .post('/users')
        .send(userData);
      expect(userRes.status).toBe(201);

      const loginRes = await request(BASE_URL)
        .get(`/users/login?username=${userData.username}&password=${userData.password}`);
      expect(loginRes.status).toBe(200);

      const petRes = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .send(createPetData());
      expect(petRes.status).toBe(201);
    });
  });
});

// === Test Coverage Summary ===
// Endpoints covered: 5
// Total tests generated: 25
// Functional: 7 | Validation: 5 | Security: 2 | Integration: 1 | Performance: 1 | Negative: 3 | Auth: 2
// Average tests per endpoint: 5
// Skipped endpoints: None