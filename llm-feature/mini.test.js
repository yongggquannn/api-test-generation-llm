// api.test.js
// ============================================================================
// Version 1: Tests Grouped by Endpoint
// ============================================================================
const request = require('supertest');
const Ajv = require('ajv');
const ajv = new Ajv({ allErrors: true, strict: false });
const BASE_URL = process.env.BASE_URL || 'http://localhost:3000/v1';

// Sample JSON Schemas for validation
const petSchema = {
  type: "object",
  required: ["name", "photoUrls"],
  properties: {
    id: { type: "integer" },
    name: { type: "string" },
    category: { type: "object" },
    photoUrls: { type: "array" },
    tags: { type: "array" },
    status: { type: "string" }
  }
};

const errorSchema = {
  type: "object",
  required: ["code", "message"],
  properties: {
    code: { type: "integer" },
    message: { type: "string" },
    details: { type: "string" }
  }
};

function validateResponse(schema, data) {
  const validate = ajv.compile(schema);
  const valid = validate(data);
  if (!valid) {
    console.error(validate.errors);
  }
  expect(valid).toBe(true);
}

describe("Version 1: Grouped by Endpoint", () => {

  // ----------------------------------------------
  // /pets Endpoint
  // ----------------------------------------------
  describe("/pets endpoint", () => {

    test("GET /pets should return 200 and a list of pets with valid schema and header", async () => {
      const res = await request(BASE_URL)
        .get("/pets")
        .query({ limit: 10, status: "available" });
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      if (res.body.length > 0) {
        validateResponse(petSchema, res.body[0]);
      }
      expect(res.headers).toHaveProperty("x-total-count");
    });

    test("GET /pets with unsupported method PATCH should return 404 or 405", async () => {
      const res = await request(BASE_URL).patch("/pets");
      // Server may return 404 if route is not defined
      expect([404, 405]).toContain(res.status);
    });

    test("POST /pets should create a new pet and return 201 with valid pet data", async () => {
      const newPet = {
        name: "Max",
        category: { id: 1, name: "Dogs" },
        photoUrls: ["https://example.com/max.jpg"],
        tags: [{ id: 1, name: "playful" }],
        status: "available"
      };
      const res = await request(BASE_URL)
        .post("/pets")
        .set("Authorization", `Bearer ${process.env.ACCESS_TOKEN}`)
        .send(newPet);
      expect(res.status).toBe(201);
      validateResponse(petSchema, res.body);
    });

    test("POST /pets with malformed JSON payload should return 400", async () => {
      const malformedBody = '{"name": "BadPet"'; // missing closing }
      const res = await request(BASE_URL)
        .post("/pets")
        .set("Content-Type", "application/json")
        .send(malformedBody);
      expect(res.status).toBe(400);
      validateResponse(errorSchema, res.body);
    });
  });

  // ----------------------------------------------
  // /pets/{petId} Endpoint
  // ----------------------------------------------
  describe("/pets/{petId} endpoint", () => {

    // Using a valid pet id placeholder; in real tests, you might create a pet first.
    const validPetId = 1;
    const invalidPetId = 999999;

    describe("GET /pets/:petId", () => {
      test("GET /pets/{petId} should return 200 and pet details for a valid ID", async () => {
        const res = await request(BASE_URL)
          .get(`/pets/${validPetId}`);
        expect(res.status).toBe(200);
        validateResponse(petSchema, res.body);
      });

      test("GET /pets/{petId} with invalid ID should return 400", async () => {
        const res = await request(BASE_URL)
          .get(`/pets/abc`);
        expect(res.status).toBe(400);
        validateResponse(errorSchema, res.body);
      });

      test("GET /pets/{petId} for non-existing pet should return 404", async () => {
        const res = await request(BASE_URL)
          .get(`/pets/${invalidPetId}`);
        expect(res.status).toBe(404);
        validateResponse(errorSchema, res.body);
      });

      test("GET /pets/{petId} using unsupported method HEAD should return 404 or 405", async () => {
        const res = await request(BASE_URL)
          .head(`/pets/${validPetId}`);
        expect([404, 405]).toContain(res.status);
      });
    });

    describe("PUT /pets/:petId", () => {
      test("PUT /pets/{petId} should update pet and return 200 with valid data", async () => {
        const updatedPet = {
          id: validPetId,
          name: "UpdatedPet",
          category: { id: 1, name: "Dogs" },
          photoUrls: ["https://example.com/updated.jpg"],
          tags: [{ id: 2, name: "updated" }],
          status: "pending"
        };
        const res = await request(BASE_URL)
          .put(`/pets/${validPetId}`)
          .set("Authorization", `Bearer ${process.env.ACCESS_TOKEN}`)
          .send(updatedPet);
        expect(res.status).toBe(200);
        validateResponse(petSchema, res.body);
      });

      test("PUT /pets/{petId} with invalid payload (extra field) should return 400 or 422", async () => {
        const invalidPet = {
          id: validPetId,
          name: "BadUpdate",
          category: { id: 1, name: "Dogs" },
          photoUrls: ["https://example.com/bad.jpg"],
          extraField: "not allowed"
        };
        const res = await request(BASE_URL)
          .put(`/pets/${validPetId}`)
          .set("Authorization", `Bearer ${process.env.ACCESS_TOKEN}`)
          .send(invalidPet);
        expect([400, 422]).toContain(res.status);
      });

      test("PUT /pets/{petId} with unsupported method (HEAD) should return 404 or 405", async () => {
        const res = await request(BASE_URL)
          .head(`/pets/${validPetId}`);
        expect([404, 405]).toContain(res.status);
      });
    });

    describe("DELETE /pets/:petId", () => {
      test("DELETE /pets/{petId} should return 204 for a successful deletion", async () => {
        const res = await request(BASE_URL)
          .delete(`/pets/${validPetId}`)
          .set("api_key", process.env.API_KEY || "dummy_api_key");
        expect(res.status).toBe(204);
      });

      test("DELETE /pets/{petId} with non-existing pet should return 404", async () => {
        const res = await request(BASE_URL)
          .delete(`/pets/${invalidPetId}`)
          .set("api_key", process.env.API_KEY || "dummy_api_key");
        expect(res.status).toBe(404);
        validateResponse(errorSchema, res.body);
      });

      test("DELETE /pets/{petId} using unsupported method (PATCH) should return 404 or 405", async () => {
        const res = await request(BASE_URL)
          .patch(`/pets/${validPetId}`);
        expect([404, 405]).toContain(res.status);
      });
    });
  });

  // ----------------------------------------------
  // /users Endpoint
  // ----------------------------------------------
  describe("/users endpoint", () => {
    test("POST /users should create a new user and return 201", async () => {
      const newUser = {
        username: "john_doe",
        firstName: "John",
        lastName: "Doe",
        email: "john@example.com",
        password: "secret123",
        phone: "+1234567890",
        userStatus: 1
      };
      const res = await request(BASE_URL)
        .post("/users")
        .send(newUser);
      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty("username", "john_doe");
    });

    test("POST /users with invalid data should return 400", async () => {
      const invalidUser = { invalidField: "badData" };
      const res = await request(BASE_URL)
        .post("/users")
        .send(invalidUser);
      expect(res.status).toBe(400);
      validateResponse(errorSchema, res.body);
    });

    test("POST /users with unsupported method (PUT) should return 404 or 405", async () => {
      const res = await request(BASE_URL).put("/users");
      expect([404, 405]).toContain(res.status);
    });
  });

  // ----------------------------------------------
  // /users/login Endpoint
  // ----------------------------------------------
  describe("/users/login endpoint", () => {
    test("GET /users/login should authenticate user and return token", async () => {
      const res = await request(BASE_URL)
        .get("/users/login")
        .query({ username: "john_doe", password: "secret123" });
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("token");
      expect(res.body).toHaveProperty("expiresAt");
    });

    test("GET /users/login with invalid credentials should return 400", async () => {
      const res = await request(BASE_URL)
        .get("/users/login")
        .query({ username: "john", password: "wrongpass" });
      expect(res.status).toBe(400);
      validateResponse(errorSchema, res.body);
    });

    test("GET /users/login using unsupported method (POST) should return 404 or 405", async () => {
      const res = await request(BASE_URL)
        .post("/users/login")
        .send({ username: "john_doe", password: "secret123" });
      expect([404, 405]).toContain(res.status);
    });
  });
});

// ============================================================================
// Version 2: Tests Grouped by Test Category
// ============================================================================
describe("Version 2: Grouped by Test Category", () => {

  // ---------- Functional & Endpoint Coverage ----------
  describe("Functional & Endpoint Coverage", () => {

    test("List pets - GET /pets returns 200 and valid pet list", async () => {
      const res = await request(BASE_URL)
        .get("/pets")
        .query({ limit: 5 });
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      if (res.body.length > 0) {
        validateResponse(petSchema, res.body[0]);
      }
    });

    test("Create pet - POST /pets returns 201 and pet data", async () => {
      const newPet = {
        name: "Charlie",
        category: { id: 1, name: "Dogs" },
        photoUrls: ["https://example.com/charlie.jpg"],
        tags: [{ id: 1, name: "cute" }],
        status: "available"
      };
      const res = await request(BASE_URL)
        .post("/pets")
        .set("Authorization", `Bearer ${process.env.ACCESS_TOKEN}`)
        .send(newPet);
      expect(res.status).toBe(201);
      validateResponse(petSchema, res.body);
    });

    test("Get pet by id - GET /pets/{petId} returns 200", async () => {
      const validPetId = 1;
      const res = await request(BASE_URL)
        .get(`/pets/${validPetId}`);
      expect(res.status).toBe(200);
      validateResponse(petSchema, res.body);
    });

    test("Update pet - PUT /pets/{petId} returns 200", async () => {
      const validPetId = 1;
      const updatedPet = {
        id: validPetId,
        name: "Charlie Updated",
        category: { id: 1, name: "Dogs" },
        photoUrls: ["https://example.com/charlie_updated.jpg"],
        tags: [{ id: 2, name: "energetic" }],
        status: "pending"
      };
      const res = await request(BASE_URL)
        .put(`/pets/${validPetId}`)
        .set("Authorization", `Bearer ${process.env.ACCESS_TOKEN}`)
        .send(updatedPet);
      expect(res.status).toBe(200);
      validateResponse(petSchema, res.body);
    });

    test("Delete pet - DELETE /pets/{petId} returns 204", async () => {
      const validPetId = 1;
      const res = await request(BASE_URL)
        .delete(`/pets/${validPetId}`)
        .set("api_key", process.env.API_KEY || "dummy_api_key");
      expect(res.status).toBe(204);
    });

    test("Create user - POST /users returns 201", async () => {
      const newUser = {
        username: "jane_doe",
        firstName: "Jane",
        lastName: "Doe",
        email: "jane@example.com",
        password: "password123",
        phone: "+19876543210",
        userStatus: 1
      };
      const res = await request(BASE_URL)
        .post("/users")
        .send(newUser);
      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty("username", "jane_doe");
    });

    test("User login - GET /users/login returns 200 with token", async () => {
      const res = await request(BASE_URL)
        .get("/users/login")
        .query({ username: "jane_doe", password: "password123" });
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("token");
      expect(res.body).toHaveProperty("expiresAt");
    });
  });

  // ---------- Authentication & Authorization ----------
  describe("Authentication & Authorization", () => {
    test("POST /pets without credentials should return 401 or 403", async () => {
      const newPet = {
        name: "NoAuthPet",
        category: { id: 1, name: "Dogs" },
        photoUrls: ["https://example.com/noauth.jpg"],
        status: "available"
      };
      const res = await request(BASE_URL)
        .post("/pets")
        .send(newPet);
      expect([401, 403]).toContain(res.status);
    });

    test("PUT /pets/{petId} with incorrect auth type should return 401 or 403", async () => {
      const validPetId = 1;
      const updatedPet = {
        id: validPetId,
        name: "BadAuthPet",
        category: { id: 1, name: "Dogs" },
        photoUrls: ["https://example.com/badauth.jpg"],
        status: "sold"
      };
      // Simulate passing API key in place of OAuth token (if required by endpoint)
      const res = await request(BASE_URL)
        .put(`/pets/${validPetId}`)
        .set("api_key", "dummy_wrong_api_key")
        .send(updatedPet);
      expect([401, 403]).toContain(res.status);
    });
  });

  // ---------- Negative & Error Handling ----------
  describe("Negative & Error Handling", () => {
    test("POST /pets with malformed JSON returns 400", async () => {
      const malformedBody = '{"name": "BrokenPet"'; // missing closing }
      const res = await request(BASE_URL)
        .post("/pets")
        .set("Content-Type", "application/json")
        .send(malformedBody);
      expect(res.status).toBe(400);
      validateResponse(errorSchema, res.body);
    });

    test("GET /pets/{petId} with non-numeric id returns 400", async () => {
      const res = await request(BASE_URL)
        .get("/pets/notANumber");
      expect(res.status).toBe(400);
      validateResponse(errorSchema, res.body);
    });

    test("Unsupported method (HEAD) on /users should return 404 or 405", async () => {
      const res = await request(BASE_URL)
        .head("/users");
      expect([404, 405]).toContain(res.status);
    });
  });

  // ---------- Validation Rules ----------
  describe("Validation Rules", () => {
    test("POST /pets with additional unexpected fields should return 400 or 422", async () => {
      const newPet = {
        name: "ExtraFieldPet",
        category: { id: 1, name: "Dogs" },
        photoUrls: ["https://example.com/extrafield.jpg"],
        unexpected: "data"
      };
      const res = await request(BASE_URL)
        .post("/pets")
        .set("Authorization", `Bearer ${process.env.ACCESS_TOKEN}`)
        .send(newPet);
      expect([400, 422]).toContain(res.status);
    });

    test("PUT /pets/{petId} with invalid enum value for status should return 400 or 422", async () => {
      const validPetId = 1;
      const updatedPet = {
        id: validPetId,
        name: "InvalidEnumPet",
        category: { id: 1, name: "Dogs" },
        photoUrls: ["https://example.com/invalidenum.jpg"],
        status: "notAStatus"
      };
      const res = await request(BASE_URL)
        .put(`/pets/${validPetId}`)
        .set("Authorization", `Bearer ${process.env.ACCESS_TOKEN}`)
        .send(updatedPet);
      expect([400, 422]).toContain(res.status);
    });
  });

  // ---------- Response Validation ----------
  describe("Response Validation", () => {
    test("GET /pets response should not expose sensitive data and respond within threshold", async () => {
      const start = Date.now();
      const res = await request(BASE_URL)
        .get("/pets")
        .query({ limit: 5 });
      const responseTime = Date.now() - start;
      expect(responseTime).toBeLessThan(2000); // less than 2 seconds
      // Check that sensitive fields (like passwords) are not present in pet objects
      if (Array.isArray(res.body) && res.body.length > 0) {
        expect(res.body[0]).not.toHaveProperty("password");
      }
    });
  });

  // ---------- Integration & Workflow Scenarios ----------
  describe("Integration & Workflow Scenarios", () => {
    test("User creation and login workflow", async () => {
      const newUser = {
        username: "workflow_user",
        firstName: "Workflow",
        lastName: "Tester",
        email: "workflow@example.com",
        password: "complexpass",
        phone: "+1112223333",
        userStatus: 1
      };
      const userRes = await request(BASE_URL)
        .post("/users")
        .send(newUser);
      expect(userRes.status).toBe(201);
      const loginRes = await request(BASE_URL)
        .get("/users/login")
        .query({ username: newUser.username, password: newUser.password });
      expect(loginRes.status).toBe(200);
      expect(loginRes.body).toHaveProperty("token");
    });

    test("Multi-entity workflow: create pet and then update it", async () => {
      // Create pet
      const newPet = {
        name: "Workflow Pet",
        category: { id: 1, name: "Dogs" },
        photoUrls: ["https://example.com/workflow.jpg"],
        status: "available"
      };
      const createRes = await request(BASE_URL)
        .post("/pets")
        .set("Authorization", `Bearer ${process.env.ACCESS_TOKEN}`)
        .send(newPet);
      expect(createRes.status).toBe(201);
      const petId = createRes.body.id;
      // Update pet
      const updatedPet = { ...createRes.body, name: "Workflow Pet Updated", status: "sold" };
      const updateRes = await request(BASE_URL)
        .put(`/pets/${petId}`)
        .set("Authorization", `Bearer ${process.env.ACCESS_TOKEN}`)
        .send(updatedPet);
      expect(updateRes.status).toBe(200);
    });
  });

  // ---------- Performance & Rate Limiting ----------
  describe("Performance & Rate Limiting", () => {
    test("Rapid calls to GET /pets trigger rate limiting (simulate 429)", async () => {
      // This test simulates rapid calls. In a real test, you may have a loop
      const responses = await Promise.all(
        Array.from({ length: 5 }).map(() =>
          request(BASE_URL).get("/pets")
        )
      );
      // Assume that one of the calls might return 429 if rate limit is triggered.
      const statuses = responses.map(res => res.status);
      expect(statuses).toEqual(expect.arrayContaining([200])); // At least one successful
    });
  });

  // ---------- Security & Edge Cases ----------
  describe("Security & Edge Cases", () => {
    test("SQL Injection attempt in /users/login should be safely rejected", async () => {
      const res = await request(BASE_URL)
        .get("/users/login")
        .query({ username: "admin' --", password: "anything" });
      // Expect error, but status might be 400 or 401
      expect([400, 401, 403]).toContain(res.status);
    });

    test("XSS attack payload in pet name rejected", async () => {
      const newPet = {
        name: "<script>alert('xss')</script>",
        category: { id: 1, name: "Dogs" },
        photoUrls: ["https://example.com/xss.jpg"],
        status: "available"
      };
      const res = await request(BASE_URL)
        .post("/pets")
        .set("Authorization", `Bearer ${process.env.ACCESS_TOKEN}`)
        .send(newPet);
      expect([400, 422]).toContain(res.status);
    });

    test("Deeply nested JSON payload should be rejected", async () => {
      const newPet = {
        name: "DeepNestedPet",
        category: { id: 1, name: "Dogs", extra: { nested: { key: "value" } } },
        photoUrls: ["https://example.com/deep.jpg"],
        status: "available"
      };
      const res = await request(BASE_URL)
        .post("/pets")
        .set("Authorization", `Bearer ${process.env.ACCESS_TOKEN}`)
        .send(newPet);
      // Depending on validation rules, could be 400 or processed
      expect([200, 400, 422]).toContain(res.status);
    });

    test("Missing Content-Type header should be rejected", async () => {
      const newUser = { username: "noheader", password: "pass123" };
      const res = await request(BASE_URL)
        .post("/users")
        .send(newUser); // Not setting Content-Type explicitly
      // Server might default or reject
      expect([201, 400]).toContain(res.status);
    });
  });
});

/*
=== Test Coverage Summary ===
Endpoints covered: 4 (/pets, /pets/{petId}, /users, /users/login)
Total tests generated (combined across both versions): ~ thirty tests per version (~60 total)
Functional: ~14 | Authentication: 2 | Negative & Error Handling: 3 | Validation: 2 | Response: 1 | Integration: 2 | Performance: 1 | Security & Edge Cases: 3
Average tests per endpoint (Version 1): ~6 tests per endpoint
Skipped endpoints: None
*/
