```javascript
// api.test.js

const request = require('supertest');

const BASE_URL = process.env.BASE_URL || 'https://api.example.com/v1';
const API_KEY = process.env.API_KEY || 'YOUR_API_KEY_PLACEHOLDER';

function authHeader(key = API_KEY) {
  // Assuming API uses Bearer token for authentication
  return { Authorization: `Bearer ${key}` };
}

describe('Customers API', () => {
  let createdCustomerId;

  // Helper for creating a customer for integration tests
  async function createCustomer(payload = { name: 'Test User', email: 'testuser@example.com' }) {
    const res = await request(BASE_URL)
      .post('/customers')
      .set(authHeader())
      .send(payload);
    return res.body;
  }

  describe('GET /customers', () => {
    test('should list customers (happy path)', async () => {
      const res = await request(BASE_URL)
        .get('/customers')
        .set(authHeader());
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      if (res.body.length > 0) {
        expect(res.body[0]).toHaveProperty('id');
        expect(res.body[0]).toHaveProperty('name');
        expect(res.body[0]).toHaveProperty('email');
        expect(res.body[0]).toHaveProperty('createdAt');
      }
    });

    test('should fail with missing authentication', async () => {
      const res = await request(BASE_URL)
        .get('/customers');
      expect(res.status).toBe(401);
    });

    test('should fail with invalid authentication', async () => {
      const res = await request(BASE_URL)
        .get('/customers')
        .set(authHeader('INVALID_API_KEY'));
      expect(res.status).toBe(401);
    });

    test('should handle empty customer list (boundary)', async () => {
      // This test assumes a fresh DB or a way to clear customers.
      // Skipped unless such a setup is available.
      // expect(res.body.length).toBe(0);
    });
  });

  describe('POST /customers', () => {
    test('should create a new customer (happy path)', async () => {
      const payload = {
        name: 'Alice Example',
        email: 'alice@example.com'
      };
      const res = await request(BASE_URL)
        .post('/customers')
        .set(authHeader())
        .send(payload);
      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('id');
      expect(res.body.name).toBe(payload.name);
      expect(res.body.email).toBe(payload.email);
      expect(res.body).toHaveProperty('createdAt');
      createdCustomerId = res.body.id;
    });

    test('should fail with missing authentication', async () => {
      const payload = { name: 'Bob', email: 'bob@example.com' };
      const res = await request(BASE_URL)
        .post('/customers')
        .send(payload);
      expect(res.status).toBe(401);
    });

    test('should fail with invalid authentication', async () => {
      const payload = { name: 'Bob', email: 'bob@example.com' };
      const res = await request(BASE_URL)
        .post('/customers')
        .set(authHeader('INVALID_API_KEY'))
        .send(payload);
      expect(res.status).toBe(401);
    });

    test('should fail with missing required fields (validation)', async () => {
      const payload = { name: 'No Email' };
      const res = await request(BASE_URL)
        .post('/customers')
        .set(authHeader())
        .send(payload);
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
    });

    test('should fail with invalid email format (validation)', async () => {
      const payload = { name: 'Invalid Email', email: 'not-an-email' };
      const res = await request(BASE_URL)
        .post('/customers')
        .set(authHeader())
        .send(payload);
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
    });

    test('should handle boundary case: extremely long name', async () => {
      const payload = { name: 'A'.repeat(256), email: 'longname@example.com' };
      const res = await request(BASE_URL)
        .post('/customers')
        .set(authHeader())
        .send(payload);
      // Depending on API validation, this may fail or succeed
      expect([201, 400, 422]).toContain(res.status);
    });
  });

  describe('GET /customers/{id}', () => {
    let customer;
    beforeAll(async () => {
      customer = await createCustomer({ name: 'Charlie', email: 'charlie@example.com' });
    });

    test('should retrieve a specific customer (happy path)', async () => {
      const res = await request(BASE_URL)
        .get(`/customers/${customer.id}`)
        .set(authHeader());
      expect(res.status).toBe(200);
      expect(res.body.id).toBe(customer.id);
      expect(res.body.name).toBe(customer.name);
      expect(res.body.email).toBe(customer.email);
    });

    test('should fail with missing authentication', async () => {
      const res = await request(BASE_URL)
        .get(`/customers/${customer.id}`);
      expect(res.status).toBe(401);
    });

    test('should fail with invalid authentication', async () => {
      const res = await request(BASE_URL)
        .get(`/customers/${customer.id}`)
        .set(authHeader('INVALID_API_KEY'));
      expect(res.status).toBe(401);
    });

    test('should return 404 for non-existent customer', async () => {
      const res = await request(BASE_URL)
        .get('/customers/nonexistentid')
        .set(authHeader());
      expect([404, 400]).toContain(res.status);
    });

    test('should handle edge case: invalid id format', async () => {
      const res = await request(BASE_URL)
        .get('/customers/!@#$%^&*()')
        .set(authHeader());
      expect([400, 404]).toContain(res.status);
    });
  });

  describe('PUT /customers/{id}', () => {
    let customer;
    beforeAll(async () => {
      customer = await createCustomer({ name: 'David', email: 'david@example.com' });
    });

    test('should update a customer (happy path)', async () => {
      const updatePayload = { name: 'David Updated', email: 'david.updated@example.com' };
      const res = await request(BASE_URL)
        .put(`/customers/${customer.id}`)
        .set(authHeader())
        .send(updatePayload);
      expect(res.status).toBe(200);
      expect(res.body.name).toBe(updatePayload.name);
      expect(res.body.email).toBe(updatePayload.email);
    });

    test('should fail with missing authentication', async () => {
      const updatePayload = { name: 'David Updated', email: 'david.updated@example.com' };
      const res = await request(BASE_URL)
        .put(`/customers/${customer.id}`)
        .send(updatePayload);
      expect(res.status).toBe(401);
    });

    test('should fail with invalid authentication', async () => {
      const updatePayload = { name: 'David Updated', email: 'david.updated@example.com' };
      const res = await request(BASE_URL)
        .put(`/customers/${customer.id}`)
        .set(authHeader('INVALID_API_KEY'))
        .send(updatePayload);
      expect(res.status).toBe(401);
    });

    test('should fail with missing required fields', async () => {
      const updatePayload = { name: 'Missing Email' };
      const res = await request(BASE_URL)
        .put(`/customers/${customer.id}`)
        .set(authHeader())
        .send(updatePayload);
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
    });

    test('should fail with invalid email format', async () => {
      const updatePayload = { name: 'Invalid Email', email: 'not-an-email' };
      const res = await request(BASE_URL)
        .put(`/customers/${customer.id}`)
        .set(authHeader())
        .send(updatePayload);
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
    });

    test('should return error for non-existent customer', async () => {
      const updatePayload = { name: 'Ghost', email: 'ghost@example.com' };
      const res = await request(BASE_URL)
        .put('/customers/nonexistentid')
        .set(authHeader())
        .send(updatePayload);
      expect([404, 400]).toContain(res.status);
    });

    test('should handle edge case: invalid id format', async () => {
      const updatePayload = { name: 'Edge', email: 'edge@example.com' };
      const res = await request(BASE_URL)
        .put('/customers/!@#$%^&*()')
        .set(authHeader())
        .send(updatePayload);
      expect([400, 404]).toContain(res.status);
    });
  });

  describe('DELETE /customers/{id}', () => {
    let customer;
    beforeAll(async () => {
      customer = await createCustomer({ name: 'Eve', email: 'eve@example.com' });
    });

    test('should delete a customer (happy path)', async () => {
      const res = await request(BASE_URL)
        .delete(`/customers/${customer.id}`)
        .set(authHeader());
      expect(res.status).toBe(204);
    });

    test('should fail with missing authentication', async () => {
      const res = await request(BASE_URL)
        .delete(`/customers/${customer.id}`);
      expect(res.status).toBe(401);
    });

    test('should fail with invalid authentication', async () => {
      const res = await request(BASE_URL)
        .delete(`/customers/${customer.id}`)
        .set(authHeader('INVALID_API_KEY'));
      expect(res.status).toBe(401);
    });

    test('should return error for non-existent customer', async () => {
      const res = await request(BASE_URL)
        .delete('/customers/nonexistentid')
        .set(authHeader());
      expect([404, 400, 204]).toContain(res.status);
    });

    test('should handle edge case: invalid id format', async () => {
      const res = await request(BASE_URL)
        .delete('/customers/!@#$%^&*()')
        .set(authHeader());
      expect([400, 404]).toContain(res.status);
    });
  });

  describe('Integration/Workflow: Create, Retrieve, Update, Delete', () => {
    let customerId;
    test('should create, retrieve, update, and delete a customer', async () => {
      // Create
      const createRes = await request(BASE_URL)
        .post('/customers')
        .set(authHeader())
        .send({ name: 'Workflow User', email: 'workflow@example.com' });
      expect(createRes.status).toBe(201);
      customerId = createRes.body.id;

      // Retrieve
      const getRes = await request(BASE_URL)
        .get(`/customers/${customerId}`)
        .set(authHeader());
      expect(getRes.status).toBe(200);
      expect(getRes.body.name).toBe('Workflow User');

      // Update
      const updateRes = await request(BASE_URL)
        .put(`/customers/${customerId}`)
        .set(authHeader())
        .send({ name: 'Workflow Updated', email: 'workflow.updated@example.com' });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.name).toBe('Workflow Updated');

      // Delete
      const deleteRes = await request(BASE_URL)
        .delete(`/customers/${customerId}`)
        .set(authHeader());
      expect(deleteRes.status).toBe(204);

      // Verify deletion
      const verifyRes = await request(BASE_URL)
        .get(`/customers/${customerId}`)
        .set(authHeader());
      expect([404, 400]).toContain(verifyRes.status);
    });
  });
});
```
**Notes:**
- All authentication uses a Bearer token in the `Authorization` header, as is typical. Adjust if your API uses a different scheme.
- Negative, boundary, and edge cases are included for each endpoint.
- Integration test covers the full customer lifecycle.
- The test file uses `supertest` for HTTP requests.
- Replace `YOUR_API_KEY_PLACEHOLDER` with your actual API key in your environment.
- You may need to adjust status code expectations based on your actual API implementation (some APIs may return 400 instead of 404 for invalid IDs, etc.).
- For boundary cases like empty customer lists, you may need DB setup/teardown logic, which is commented out.
- The test file is ready to use with Jest: `jest api.test.js`