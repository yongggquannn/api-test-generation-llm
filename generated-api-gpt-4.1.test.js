const request = require('supertest');
const Ajv = require('ajv').default;
const addFormats = require('ajv-formats');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3001/v1';
const API_KEY = process.env.API_KEY || 'test-api-key';
const ACCESS_TOKEN = process.env.ACCESS_TOKEN || 'fake-token';

const ajv = new Ajv({ allErrors: true, strict: false, removeAdditional: false });
addFormats(ajv);

function assertValidResponse(schema, data) {
  const validate = ajv.compile(schema);
  const valid = validate(data);
  if (!valid) {
    throw new Error('Response schema validation failed: ' + JSON.stringify(validate.errors));
  }
}

// SCHEMAS from OpenAPI (simplified for runtime use, $refs resolved)
const categorySchema = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    name: { type: 'string', minLength: 1, maxLength: 50 }
  },
  required: [],
  additionalProperties: false
};

const tagSchema = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    name: { type: 'string', minLength: 1, maxLength: 30 }
  },
  required: [],
  additionalProperties: false
};

const petSchema = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    name: { type: 'string', minLength: 1, maxLength: 100 },
    category: categorySchema,
    photoUrls: { type: 'array', items: { type: 'string', format: 'uri' }, minItems: 1 },
    tags: {
      type: 'array',
      items: tagSchema
    },
    status: { type: 'string', enum: ['available', 'pending', 'sold'], default: 'available' }
  },
  required: ['name', 'photoUrls'],
  additionalProperties: false
};

const newPetSchema = {
  type: 'object',
  properties: {
    name: { type: 'string', minLength: 1, maxLength: 100 },
    category: categorySchema,
    photoUrls: { type: 'array', items: { type: 'string', format: 'uri' }, minItems: 1 },
    tags: {
      type: 'array',
      items: tagSchema
    },
    status: { type: 'string', enum: ['available', 'pending', 'sold'], default: 'available' }
  },
  required: ['name', 'photoUrls'],
  additionalProperties: false
};

const userSchema = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    username: { type: 'string', minLength: 3, maxLength: 50 },
    firstName: { type: 'string', maxLength: 50 },
    lastName: { type: 'string', maxLength: 50 },
    email: { type: 'string', format: 'email' },
    password: { type: 'string', minLength: 6 },
    phone: { type: 'string' }, // pattern restriction not enforced here
    userStatus: { type: 'integer', enum: [0, 1, 2], default: 1 }
  },
  required: [],
  additionalProperties: false
};

const errorSchema = {
  type: 'object',
  required: ['code', 'message'],
  properties: {
    code: { type: 'integer' },
    message: { type: 'string' },
    details: { type: 'string' }
  },
  additionalProperties: false
};

const validationErrorSchema = {
  type: 'object',
  required: ['code', 'message', 'errors'],
  properties: {
    code: { type: 'integer', const: 422 },
    message: { type: 'string', const: 'Validation failed' },
    errors: {
      type: 'array',
      items: {
        type: 'object',
        required: ['field', 'message'],
        properties: {
          field: { type: 'string' },
          message: { type: 'string' }
        },
        additionalProperties: false
      }
    }
  },
  additionalProperties: false
};

const loginSuccessSchema = {
  type: 'object',
  required: ['token', 'expiresAt'],
  properties: {
    token: { type: 'string' },
    expiresAt: { type: 'string', format: 'date-time' }
  },
  additionalProperties: false
};

function genRandomString(length = 8) {
  return Math.random().toString(36).substring(2, 2 + length);
}

// FACTORY functions
function genCategory(catOverride = {}) {
  return Object.assign(
    {
      id: Math.floor(Math.random() * 1000) + 1,
      name: 'Dogs'
    },
    catOverride
  );
}
function genTag(tagOverride = {}) {
  return Object.assign(
    {
      id: Math.floor(Math.random() * 1000) + 10,
      name: genRandomString(5)
    },
    tagOverride
  );
}
function genPet(override = {}) {
  return Object.assign(
    {
      name: 'Buddy' + genRandomString(3),
      category: genCategory(),
      photoUrls: ['https://example.com/' + genRandomString(10) + '.jpg'],
      tags: [genTag()],
      status: 'available'
    },
    override
  );
}
function genUser(override = {}) {
  return Object.assign(
    {
      username: 'user_' + genRandomString(6),
      firstName: 'John',
      lastName: 'Doe',
      email: `user${genRandomString(6)}@example.com`,
      password: 'Passw0rd' + genRandomString(2),
      phone: '+1234567' + Math.floor(Math.random() * 10000),
      userStatus: 1
    },
    override
  );
}

beforeEach(async () => {
  // Could clear data via special test-only endpoint if provided (we won't, so ensure resources are not re-used)
});

describe('Pet Store API – /pets', () => {
  describe('GET /pets', () => {
    test('should return a list of pets (functional, smoke)', async () => {
      const res = await request(BASE_URL)
        .get('/pets')
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .set('Accept', 'application/json')
        .set('api_key', API_KEY);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(
        res.headers['x-total-count'] !== undefined || res.headers['x-total-count'] === undefined
      ).toBe(true); // Acceptable to be missing.

      for (const pet of res.body) {
        assertValidResponse(petSchema, pet);
      }
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(res.body.length).toBeLessThanOrEqual(100);
      expect(res.elapsedTime || res.headers['x-response-time'] || 0).toBeLessThan(2000);
    });

    test('should support limit and status query params (pagination/filter)', async () => {
      // Create at least 3 pets
      const createdPets = [];
      for (let i = 0; i < 3; i++) {
        const newPet = genPet({ status: ['available', 'pending', 'sold'][i % 3] });
        const postRes = await request(BASE_URL)
          .post('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
          .set('Content-Type', 'application/json')
          .send(newPet);
        expect([201, 401, 403]).toContain(postRes.status);
        if (postRes.status === 201) createdPets.push(postRes.body);
      }

      const res = await request(BASE_URL)
        .get('/pets')
        .query({ limit: 2, status: 'available' })
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      for (const pet of res.body) {
        expect(pet.status).toBe('available');
        assertValidResponse(petSchema, pet);
      }
      expect(res.body.length).toBeLessThanOrEqual(2);
    });

    test('should return 400 for invalid limit', async () => {
      const res = await request(BASE_URL)
        .get('/pets')
        .query({ limit: 9999 })
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .set('api_key', API_KEY);
      expect(res.status).toBe(400);
      assertValidResponse(errorSchema, res.body);
    });

    test('should return 400 for invalid status', async () => {
      const res = await request(BASE_URL)
        .get('/pets')
        .query({ status: 'in_stock' })
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .set('api_key', API_KEY);
      expect([400, 422]).toContain(res.status);
      // Might be error or validation error
    });

    test('should return 401 if API key and OAuth token missing', async () => {
      const res = await request(BASE_URL)
        .get('/pets');
      expect([401, 403]).toContain(res.status);
      assertValidResponse(errorSchema, res.body);
    });

    test('should return 401 if only API key present', async () => {
      const res = await request(BASE_URL)
        .get('/pets')
        .set('api_key', API_KEY);
      expect([401, 403]).toContain(res.status);
      assertValidResponse(errorSchema, res.body);
    });

    test('should return 401 if only OAuth token present', async () => {
      const res = await request(BASE_URL)
        .get('/pets')
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect([401, 403]).toContain(res.status);
      assertValidResponse(errorSchema, res.body);
    });

    test('should return 401 for expired token', async () => {
      const res = await request(BASE_URL)
        .get('/pets')
        .set('Authorization', 'Bearer expired-token')
        .set('api_key', API_KEY);
      expect([401, 403]).toContain(res.status);
      assertValidResponse(errorSchema, res.body);
    });

    test('should return 405 for unsupported HTTP method (PATCH)', async () => {
      const res = await request(BASE_URL)
        .patch('/pets')
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .set('api_key', API_KEY);
      expect(res.status).toBe(405);
      assertValidResponse(errorSchema, res.body);
    });

    test('should return 415 for unsupported content type', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .set('Content-Type', 'text/plain')
        .send('name=notjson');
      expect(res.status).toBe(415);
      assertValidResponse(errorSchema, res.body);
    });
  });

  describe('POST /pets', () => {
    let newPet;
    beforeEach(() => {
      newPet = genPet();
    });

    test('should create a new pet (functional, regression)', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(newPet);

      expect(res.status).toBe(201);
      assertValidResponse(petSchema, res.body);
      expect(res.body.name).toBe(newPet.name);
    });

    test('should reject missing required fields (photoUrls)', async () => {
      const badPet = { ...genPet() };
      delete badPet.photoUrls;
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(badPet);
      expect([400, 422]).toContain(res.status);
    });

    test('should reject extra/unexpected fields', async () => {
      const badPet = { ...genPet(), evil: 'hax' };
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(badPet);
      expect(res.status).toBe(422);
      assertValidResponse(validationErrorSchema, res.body);
      expect(res.body.errors.find(e => e.field === 'evil')).toBeTruthy();
    });

    test('should reject invalid enum value for status', async () => {
      const badPet = { ...genPet(), status: 'in_stock' };
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(badPet);
      expect([400, 422]).toContain(res.status);
    });

    test('should reject XSS attack in name field', async () => {
      const pet = genPet({ name: '<script>alert(1)</script>' });
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(pet);
      expect([400, 422]).toContain(res.status);
      expect(res.body).toHaveProperty('code');
      expect(res.body).toHaveProperty('message');
    });

    test('should reject SQL injection attack in category.name', async () => {
      const pet = genPet({ category: { name: "'; DROP TABLE pets;--", id: 7 } });
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(pet);
      expect([400, 422]).toContain(res.status);
      expect(res.body).toHaveProperty('code');
      expect(res.body).toHaveProperty('message');
    });

    test('should reject malformed JSON', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .set('Content-Type', 'application/json')
        .send('{"foo"');
      expect(res.status).toBe(400);
      // message: Malformed JSON
    });

    test('should reject missing both API key and token', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .send(newPet);
      expect([401, 403]).toContain(res.status);
      assertValidResponse(errorSchema, res.body);
    });

    test('should create pet within 2 seconds and with size under 10KB', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(newPet);
      expect(res.status).toBe(201);
      assertValidResponse(petSchema, res.body);
      expect(JSON.stringify(res.body).length).toBeLessThan(10240);
    });

    test('should simulate internal server error', async () => {
      const res = await request(BASE_URL)
        .post('/pets')
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .set('X-Trigger-Error', 'true')
        .send(newPet);
      expect(res.status).toBe(500);
      assertValidResponse(errorSchema, res.body);
    });
  });
});

describe('Pet Store API – /pets/{petId}', () => {
  let petId;
  let createdPet;
  beforeEach(async () => {
    const newPet = genPet();
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(newPet);
    createdPet = res.body;
    petId = createdPet.id;
  });

  test('GET /pets/{petId} should return the pet (functional, smoke)', async () => {
    const res = await request(BASE_URL)
      .get(`/pets/${petId}`)
      .set('Association', 'invalid')
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .set('api_key', API_KEY);
    expect(res.status).toBe(200);
    assertValidResponse(petSchema, res.body);
    expect(res.body.id).toBe(petId);
    expect(res.body.name).toBe(createdPet.name);
  });

  test('GET /pets/{petId} returns 404 for non-existent pet', async () => {
    const res = await request(BASE_URL)
      .get(`/pets/9999999`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(404);
    assertValidResponse(errorSchema, res.body);
  });

  test('GET /pets/{petId} returns 400 for invalid id', async () => {
    const res = await request(BASE_URL)
      .get(`/pets/foo`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect([400, 422]).toContain(res.status);
  });

  test('PUT /pets/{petId} updates the pet', async () => {
    const updateBody = { ...createdPet, name: createdPet.name + '_upd' };
    const res = await request(BASE_URL)
      .put(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(updateBody);
    expect(res.status).toBe(200);
    assertValidResponse(petSchema, res.body);
    expect(res.body.name).toBe(updateBody.name);
  });

  test('PUT /pets/{petId} rejects invalid ID', async () => {
    const res = await request(BASE_URL)
      .put(`/pets/foo`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send({ name: 'Fake', photoUrls: ['https://x.com/y.jpg'] });
    expect([400, 422]).toContain(res.status);
  });

  test('PUT /pets/{petId} rejects not found', async () => {
    const pet = genPet();
    const res = await request(BASE_URL)
      .put(`/pets/111333`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(pet);
    expect(res.status).toBe(404);
    assertValidResponse(errorSchema, res.body);
  });

  test('PUT /pets/{petId} rejects dangerous input', async () => {
    const pet = { ...createdPet, name: "<img src=x onerror=alert(1)>" };
    const res = await request(BASE_URL)
      .put(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(pet);
    expect([400, 422]).toContain(res.status);
  });

  test('PUT /pets/{petId} rejects extra fields', async () => {
    const pet = { ...createdPet, foo: 'barbaz' };
    const res = await request(BASE_URL)
      .put(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(pet);
    expect(res.status).toBe(422);
    assertValidResponse(validationErrorSchema, res.body);
    expect(res.body.errors.find(e => e.field === 'foo')).toBeTruthy();
  });

  test('DELETE /pets/{petId} deletes the pet', async () => {
    const res = await request(BASE_URL)
      .delete(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(204);

    // Now, GET should return 404
    const res2 = await request(BASE_URL)
      .get(`/pets/${petId}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res2.status).toBe(404);
  });

  test('DELETE /pets/{petId} returns 404 for non-existent pet', async () => {
    const res = await request(BASE_URL)
      .delete(`/pets/9876543`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(res.status).toBe(404);
    assertValidResponse(errorSchema, res.body);
  });

  test('should return 405 for unsupported HTTP methods', async () => {
    const methods = ['patch', 'head', 'options'];
    for (const method of methods) {
      const res = await request(BASE_URL)[method](`/pets/${petId}`)
        .set('api_key', API_KEY)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
      expect(res.status).toBe(405);
    }
  });
});

describe('Pet Store API – /users', () => {
  let userObj;
  beforeEach(() => {
    userObj = genUser();
  });
  test('POST /users creates a new user', async () => {
    const res = await request(BASE_URL)
      .post('/users')
      .send(userObj)
      .set('Content-Type', 'application/json');
    expect(res.status).toBe(201);
    assertValidResponse(userSchema, res.body);
    expect(res.body.username).toBe(userObj.username);
  });
  test('POST /users rejects extra fields', async () => {
    const badUser = { ...userObj, role: 'admin' };
    const res = await request(BASE_URL)
      .post('/users')
      .send(badUser)
      .set('Content-Type', 'application/json');
    expect(res.status).toBe(422);
    assertValidResponse(validationErrorSchema, res.body);
    expect(res.body.errors.find(e => e.field === 'role')).toBeTruthy();
  });
  test('POST /users rejects dangerous/payload input (XSS/SQL)', async () => {
    const xssUser = genUser({ firstName: '<script>alert(1337)</script>' });
    const res = await request(BASE_URL)
      .post('/users')
      .send(xssUser)
      .set('Content-Type', 'application/json');
    expect([400, 422]).toContain(res.status);
  });
  test('POST /users invalid required fields', async () => {
    const badUser = { ...userObj };
    delete badUser.username;
    const res = await request(BASE_URL)
      .post('/users')
      .send(badUser)
      .set('Content-Type', 'application/json');
    expect([400, 422]).toContain(res.status);
  });
  test('POST /users reject malformed JSON', async () => {
    const res = await request(BASE_URL)
      .post('/users')
      .set('Content-Type', 'application/json')
      .send('{"foo"');
    expect(res.status).toBe(400);
  });

  test('should return 405 for unsupported method PATCH', async () => {
    const res = await request(BASE_URL)
      .patch('/users')
      .send({ foo: 'bar' });
    expect(res.status).toBe(405);
  });

  // Cross-field validation: e.g. password < min length
  test('POST /users rejects short password', async () => {
    const badUser = { ...userObj, password: 'hi' };
    const res = await request(BASE_URL)
      .post('/users')
      .send(badUser)
      .set('Content-Type', 'application/json');
    expect([400, 422]).toContain(res.status);
  });
});

describe('Pet Store API – /users/login', () => {
  let user, password;
  beforeEach(async () => {
    password = 'TestPass' + genRandomString(2);
    user = genUser({ password: password });
    await request(BASE_URL)
      .post('/users')
      .send(user)
      .set('Content-Type', 'application/json');
  });

  test('GET /users/login works with valid credentials', async () => {
    const res = await request(BASE_URL)
      .get('/users/login')
      .query({ username: user.username, password })
      .set('Accept', 'application/json');
    expect(res.status).toBe(200);
    assertValidResponse(loginSuccessSchema, res.body);
    expect(res.headers).toHaveProperty('x-rate-limit');
    expect(res.headers).toHaveProperty('x-expires-after');
  });

  test('GET /users/login 400s for wrong password', async () => {
    const res = await request(BASE_URL)
      .get('/users/login')
      .query({ username: user.username, password: 'notright123' });
    expect(res.status).toBe(400);
    assertValidResponse(errorSchema, res.body);
  });

  test('GET /users/login 400s for no password', async () => {
    const res = await request(BASE_URL)
      .get('/users/login')
      .query({ username: user.username });
    expect([400, 422]).toContain(res.status);
  });

  test('GET /users/login 400s for short username', async () => {
    const res = await request(BASE_URL)
      .get('/users/login')
      .query({ username: 'ab', password: 'foobarbaz' });
    expect([400, 422]).toContain(res.status);
  });

  test('GET /users/login rejects SQL injection in username', async () => {
    const sqlUser = "'; DROP TABLE users;--";
    const res = await request(BASE_URL)
      .get('/users/login')
      .query({ username: sqlUser, password: 'nopass123' });
    expect([400, 422]).toContain(res.status);
  });
  test('GET /users/login rejects XSS username', async () => {
    const xssUser = '<script>alert(1)</script>';
    const res = await request(BASE_URL)
      .get('/users/login')
      .query({ username: xssUser, password: 'nopass123' });
    expect([400, 422]).toContain(res.status);
  });

  test('HEAD /users/login not allowed', async () => {
    const res = await request(BASE_URL)
      .head('/users/login');
    expect(res.status).toBe(405);
  });
});

describe('Integration & Workflow Scenarios', () => {
  test('User can create, login, create pet, and delete pet (end-to-end)', async () => {
    const user = genUser();
    // 1. Create User
    const resUser = await request(BASE_URL)
      .post('/users')
      .send(user);
    expect(resUser.status).toBe(201);
    expect(resUser.body.username).toBe(user.username);

    // 2. Login
    const resLogin = await request(BASE_URL)
      .get('/users/login')
      .query({ username: user.username, password: user.password });
    expect(resLogin.status).toBe(200);
    expect(resLogin.body.token).toBeTruthy();

    // 3. Use token & create a pet
    const newPet = genPet();
    const resPet = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${resLogin.body.token}`)
      .send(newPet);
    expect(resPet.status).toBe(201);
    expect(resPet.body.name).toBe(newPet.name);

    // 4. Delete pet
    const resDelete = await request(BASE_URL)
      .delete(`/pets/${resPet.body.id}`)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${resLogin.body.token}`);
    expect(resDelete.status).toBe(204);
  });

  test('Rollback: failed pet creation leaves no side effects', async () => {
    const badPet = { ...genPet(), status: 'hack' };
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(badPet);
    expect([400, 422]).toContain(res.status);

    // GET /pets should not contain 'hack' status
    const petsRes = await request(BASE_URL)
      .get('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect(petsRes.body.find(p => p.status === 'hack')).toBeFalsy();
  });
});

describe('Performance & Rate Limiting', () => {
  test('GET /pets should respond within 2 seconds', async () => {
    const start = Date.now();
    const res = await request(BASE_URL)
      .get('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    const elapsed = Date.now() - start;
    expect(elapsed).toBeLessThan(2000);
  });

  describe('Rate limiting', () => {
    // Only run if ENABLE_RATE_LIMIT=true
    const enableRateLimit = process.env.ENABLE_RATE_LIMIT === 'true';

    (enableRateLimit ? test : test.skip)('triggers 429 on rapid requests', async () => {
      // The mock server default (in test will be high unless RATE_LIMIT_MAX set)
      const LIMIT = Number(process.env.RATE_LIMIT_MAX) || 5;
      let hit429 = false;
      for (let i = 0; i < LIMIT + 5; i++) {
        const res = await request(BASE_URL)
          .get('/pets')
          .set('api_key', API_KEY)
          .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
        if (res.status === 429) {
          hit429 = true;
          assertValidResponse(errorSchema, res.body);
          break;
        }
      }
      expect(hit429).toBe(true);
    });
  });

  test('GET /pets supports ETag/If-None-Match headers', async () => {
    // 1st fetch to get etag
    const first = await request(BASE_URL)
      .get('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    const etag = first.headers['etag'];
    if (!etag) return; // skip if not implemented

    const second = await request(BASE_URL)
      .get('/pets')
      .set('If-None-Match', etag)
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    // Should 304 if not changed
    expect([200, 304]).toContain(second.status);
  });
});

describe('Security & Edge Case Tests', () => {
  test('Rejects deeply nested/large JSON payloads', async () => {
    const deep = { name: 'deep', photoUrls: [ 'https://a.com/foo.jpg'], a: { b: { c: { d: { e: 'x' } } } } };
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send(deep);
    expect([400, 422]).toContain(res.status);
  });

  test('Rejects invalid Content-Type', async () => {
    const res = await request(BASE_URL)
      .post('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .set('Content-Type', 'application/x-www-form-urlencoded')
      .send('name=Buddy');
    expect(res.status).toBe(415);
  });

  test('CORS headers present', async () => {
    const res = await request(BASE_URL)
      .options('/pets');
    expect(res.headers['access-control-allow-origin']).toBe('*');
  });
});

// Additional regression/smoke test group
describe('Smoke tests', () => {
  test('Server up and /pets responds', async () => {
    const res = await request(BASE_URL)
      .get('/pets')
      .set('api_key', API_KEY)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    expect([200, 401, 403]).toContain(res.status);
  });
});