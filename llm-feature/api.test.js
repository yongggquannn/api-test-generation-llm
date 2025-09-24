// api.test.js

const request = require('supertest')

const BASE_URL = process.env.BASE_URL || 'https://api.example.com/v1'
const API_KEY = process.env.API_KEY || 'YOUR_API_KEY'

/**
 * Helper to build auth headers
 */
function authHeaders(valid = true) {
  return valid
    ? { Authorization: `Bearer ${API_KEY}` }
    : { Authorization: 'Bearer INVALID_API_KEY' }
}

describe('Customers API', () => {
  let createdCustomerId

  // --- /customers GET ---
  describe('GET /customers', () => {
    test('should list customers (happy path)', async () => {
      const res = await request(BASE_URL)
        .get('/customers')
        .set(authHeaders())
      expect(res.status).toBe(200)
      expect(Array.isArray(res.body)).toBe(true)
      if (res.body.length > 0) {
        expect(res.body[0]).toHaveProperty('id')
        expect(res.body[0]).toHaveProperty('name')
        expect(res.body[0]).toHaveProperty('email')
        expect(res.body[0]).toHaveProperty('createdAt')
      }
    })

    test('should fail with missing authentication', async () => {
      const res = await request(BASE_URL)
        .get('/customers')
      expect([401, 403]).toContain(res.status)
    })

    test('should fail with invalid authentication', async () => {
      const res = await request(BASE_URL)
        .get('/customers')
        .set(authHeaders(false))
      expect([401, 403]).toContain(res.status)
    })
  })

  // --- /customers POST ---
  describe('POST /customers', () => {
    const validCustomer = {
      name: 'Test User',
      email: 'testuser@example.com'
    }

    test('should create a new customer (happy path)', async () => {
      const res = await request(BASE_URL)
        .post('/customers')
        .set(authHeaders())
        .send(validCustomer)
      expect(res.status).toBe(201)
      expect(res.body).toHaveProperty('id')
      expect(res.body.name).toBe(validCustomer.name)
      expect(res.body.email).toBe(validCustomer.email)
      expect(res.body).toHaveProperty('createdAt')
      createdCustomerId = res.body.id
    })

    test('should fail with missing authentication', async () => {
      const res = await request(BASE_URL)
        .post('/customers')
        .send(validCustomer)
      expect([401, 403]).toContain(res.status)
    })

    test('should fail with invalid authentication', async () => {
      const res = await request(BASE_URL)
        .post('/customers')
        .set(authHeaders(false))
        .send(validCustomer)
      expect([401, 403]).toContain(res.status)
    })

    test('should fail with missing required fields', async () => {
      const res = await request(BASE_URL)
        .post('/customers')
        .set(authHeaders())
        .send({ name: 'No Email' })
      expect(res.status).toBeGreaterThanOrEqual(400)
    })

    test('should fail with invalid email format', async () => {
      const res = await request(BASE_URL)
        .post('/customers')
        .set(authHeaders())
        .send({ name: 'Bad Email', email: 'not-an-email' })
      expect(res.status).toBeGreaterThanOrEqual(400)
    })

    test('should handle boundary: very long name', async () => {
      const res = await request(BASE_URL)
        .post('/customers')
        .set(authHeaders())
        .send({ name: 'a'.repeat(256), email: 'longname@example.com' })
      expect([201, 400, 413]).toContain(res.status)
    })
  })

  // --- /customers/{id} GET ---
  describe('GET /customers/{id}', () => {
    test('should retrieve a specific customer (happy path)', async () => {
      if (!createdCustomerId) return
      const res = await request(BASE_URL)
        .get(`/customers/${createdCustomerId}`)
        .set(authHeaders())
      expect(res.status).toBe(200)
      expect(res.body.id).toBe(createdCustomerId)
      expect(res.body).toHaveProperty('name')
      expect(res.body).toHaveProperty('email')
      expect(res.body).toHaveProperty('createdAt')
    })

    test('should fail with missing authentication', async () => {
      if (!createdCustomerId) return
      const res = await request(BASE_URL)
        .get(`/customers/${createdCustomerId}`)
      expect([401, 403]).toContain(res.status)
    })

    test('should fail with invalid authentication', async () => {
      if (!createdCustomerId) return
      const res = await request(BASE_URL)
        .get(`/customers/${createdCustomerId}`)
        .set(authHeaders(false))
      expect([401, 403]).toContain(res.status)
    })

    test('should return 404 for non-existent customer', async () => {
      const res = await request(BASE_URL)
        .get('/customers/does-not-exist-123')
        .set(authHeaders())
      expect(res.status).toBe(404)
    })

    test('should handle boundary: very long id', async () => {
      const res = await request(BASE_URL)
        .get(`/customers/${'x'.repeat(128)}`)
        .set(authHeaders())
      expect([404, 400]).toContain(res.status)
    })
  })

  // --- /customers/{id} PUT ---
  describe('PUT /customers/{id}', () => {
    const updateData = {
      name: 'Updated Name',
      email: 'updated@example.com'
    }

    test('should update a customer (happy path)', async () => {
      if (!createdCustomerId) return
      const res = await request(BASE_URL)
        .put(`/customers/${createdCustomerId}`)
        .set(authHeaders())
        .send(updateData)
      expect(res.status).toBe(200)
      expect(res.body.id).toBe(createdCustomerId)
      expect(res.body.name).toBe(updateData.name)
      expect(res.body.email).toBe(updateData.email)
    })

    test('should fail with missing authentication', async () => {
      if (!createdCustomerId) return
      const res = await request(BASE_URL)
        .put(`/customers/${createdCustomerId}`)
        .send(updateData)
      expect([401, 403]).toContain(res.status)
    })

    test('should fail with invalid authentication', async () => {
      if (!createdCustomerId) return
      const res = await request(BASE_URL)
        .put(`/customers/${createdCustomerId}`)
        .set(authHeaders(false))
        .send(updateData)
      expect([401, 403]).toContain(res.status)
    })

    test('should fail with missing required fields', async () => {
      if (!createdCustomerId) return
      const res = await request(BASE_URL)
        .put(`/customers/${createdCustomerId}`)
        .set(authHeaders())
        .send({ name: 'No Email' })
      expect(res.status).toBeGreaterThanOrEqual(400)
    })

    test('should fail with invalid email format', async () => {
      if (!createdCustomerId) return
      const res = await request(BASE_URL)
        .put(`/customers/${createdCustomerId}`)
        .set(authHeaders())
        .send({ name: 'Bad Email', email: 'not-an-email' })
      expect(res.status).toBeGreaterThanOrEqual(400)
    })

    test('should return 404 for non-existent customer', async () => {
      const res = await request(BASE_URL)
        .put('/customers/does-not-exist-123')
        .set(authHeaders())
        .send(updateData)
      expect(res.status).toBe(404)
    })

    test('should handle boundary: very long id', async () => {
      const res = await request(BASE_URL)
        .put(`/customers/${'x'.repeat(128)}`)
        .set(authHeaders())
        .send(updateData)
      expect([404, 400]).toContain(res.status)
    })
  })

  // --- /customers/{id} DELETE ---
  describe('DELETE /customers/{id}', () => {
    test('should delete a customer (happy path)', async () => {
      if (!createdCustomerId) return
      const res = await request(BASE_URL)
        .delete(`/customers/${createdCustomerId}`)
        .set(authHeaders())
      expect(res.status).toBe(204)
    })

    test('should fail with missing authentication', async () => {
      if (!createdCustomerId) return
      const res = await request(BASE_URL)
        .delete(`/customers/${createdCustomerId}`)
      expect([401, 403]).toContain(res.status)
    })

    test('should fail with invalid authentication', async () => {
      if (!createdCustomerId) return
      const res = await request(BASE_URL)
        .delete(`/customers/${createdCustomerId}`)
        .set(authHeaders(false))
      expect([401, 403]).toContain(res.status)
    })

    test('should return 404 for non-existent customer', async () => {
      const res = await request(BASE_URL)
        .delete('/customers/does-not-exist-123')
        .set(authHeaders())
      expect(res.status).toBe(404)
    })

    test('should handle boundary: very long id', async () => {
      const res = await request(BASE_URL)
        .delete(`/customers/${'x'.repeat(128)}`)
        .set(authHeaders())
      expect([404, 400]).toContain(res.status)
    })
  })

  // --- Integration/Workflow ---
  describe('Workflow: create, update, get, delete customer', () => {
    let workflowCustomerId

    test('should create, update, get, and delete a customer', async () => {
      // Create
      const createRes = await request(BASE_URL)
        .post('/customers')
        .set(authHeaders())
        .send({ name: 'Workflow User', email: 'workflow@example.com' })
      expect(createRes.status).toBe(201)
      workflowCustomerId = createRes.body.id

      // Update
      const updateRes = await request(BASE_URL)
        .put(`/customers/${workflowCustomerId}`)
        .set(authHeaders())
        .send({ name: 'Workflow Updated', email: 'workflowupdated@example.com' })
      expect(updateRes.status).toBe(200)
      expect(updateRes.body.name).toBe('Workflow Updated')

      // Get
      const getRes = await request(BASE_URL)
        .get(`/customers/${workflowCustomerId}`)
        .set(authHeaders())
      expect(getRes.status).toBe(200)
      expect(getRes.body.email).toBe('workflowupdated@example.com')

      // Delete
      const deleteRes = await request(BASE_URL)
        .delete(`/customers/${workflowCustomerId}`)
        .set(authHeaders())
      expect(deleteRes.status).toBe(204)

      // Confirm deletion
      const getAfterDeleteRes = await request(BASE_URL)
        .get(`/customers/${workflowCustomerId}`)
        .set(authHeaders())
      expect(getAfterDeleteRes.status).toBe(404)
    })
  })
})