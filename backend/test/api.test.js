import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app.js";
import { User } from "../src/models/User.js";
import { Track } from "../src/models/Track.js";

let server, base;

test.before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => server.close());

test("health sans dépendre de MongoDB", async () => {
  const r = await fetch(base + "/api/health");
  assert.equal(r.status, 200);
  assert.equal((await r.json()).status, "ok");
});

test("catalogue public récupéré par le backend", async () => {
  const catalogue = { "WAM Preset": { controls: [] } };
  const app = createApp({
    fetchImpl: async (url) => {
      assert.equal(
        url,
        "https://raw.githubusercontent.com/Nesrine-khbou/3d_wam_editor/main/src/examples.json",
      );
      return new Response(JSON.stringify(catalogue), {
        headers: { "content-type": "application/json" },
      });
    },
  });
  const catalogueServer = app.listen(0);
  await new Promise((resolve) => catalogueServer.once("listening", resolve));
  const catalogueBase = `http://127.0.0.1:${catalogueServer.address().port}`;

  try {
    const response = await fetch(catalogueBase + "/api/catalogue");
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), catalogue);
  } finally {
    await new Promise((resolve) => catalogueServer.close(resolve));
  }
});

test("suppression réussie si le fichier audio est déjà absent", async () => {
  const ownerId = new mongoose.Types.ObjectId().toString();
  const trackId = new mongoose.Types.ObjectId().toString();
  const storedName = `missing-${trackId}.mp3`;
  const originalFindOneAndDelete = Track.findOneAndDelete;

  Track.findOneAndDelete = (filter) => {
    assert.equal(String(filter.ownerId), ownerId);
    assert.equal(String(filter._id), trackId);
    return {
      select: async (fields) => {
        assert.equal(fields, "+storedName");
        return { id: trackId, storedName };
      },
    };
  };

  try {
    const token = jwt.sign(
      { sub: ownerId },
      process.env.JWT_SECRET || "tp1-development-secret",
    );
    const response = await fetch(`${base}/api/tracks/${trackId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });

    assert.equal(response.status, 204);
  } finally {
    Track.findOneAndDelete = originalFindOneAndDelete;
  }
});

test("la liste supprime les métadonnées dont le fichier audio a disparu", async () => {
  const ownerId = new mongoose.Types.ObjectId().toString();
  const trackId = new mongoose.Types.ObjectId();
  const originalFind = Track.find;
  const originalDeleteMany = Track.deleteMany;
  let deletedFilter;

  Track.find = (filter) => {
    assert.equal(String(filter.ownerId), ownerId);
    return {
      sort() {
        return this;
      },
      select(fields) {
        assert.equal(fields, "+storedName");
        return this;
      },
      lean: async () => [
        {
          _id: trackId,
          ownerId,
          title: "Piste sans fichier",
          originalName: "absente.wav",
          storedName: `missing-${trackId}.wav`,
          mimeType: "audio/wav",
          size: 128,
          createdAt: new Date(),
        },
      ],
    };
  };
  Track.deleteMany = async (filter) => {
    deletedFilter = filter;
    return { deletedCount: 1 };
  };

  try {
    const token = jwt.sign(
      { sub: ownerId },
      process.env.JWT_SECRET || "tp1-development-secret",
    );
    const response = await fetch(`${base}/api/tracks`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      items: [],
      page: 1,
      limit: 5,
      total: 0,
      pages: 1,
    });
    assert.equal(String(deletedFilter.ownerId), ownerId);
    assert.deepEqual(deletedFilter._id.$in, [trackId]);
  } finally {
    Track.find = originalFind;
    Track.deleteMany = originalDeleteMany;
  }
});

test("erreur explicite si la source distante du catalogue échoue", async () => {
  const app = createApp({
    fetchImpl: async () => new Response("unavailable", { status: 503 }),
  });
  const catalogueServer = app.listen(0);
  await new Promise((resolve) => catalogueServer.once("listening", resolve));
  const catalogueBase = `http://127.0.0.1:${catalogueServer.address().port}`;

  try {
    const response = await fetch(catalogueBase + "/api/catalogue");
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), {
      message: "La source du catalogue est temporairement indisponible.",
    });
  } finally {
    await new Promise((resolve) => catalogueServer.close(resolve));
  }
});

test("schémas Mongoose et relation", () => {
  const u = new User({
    name: "Test",
    email: "TEST@example.com",
    password: "12345678",
  });

  assert.equal(u.email, "test@example.com");
  const t = new Track({
    ownerId: new mongoose.Types.ObjectId(),
    title: "Blues",
    originalName: "b.mp3",
    storedName: "x.mp3",
    mimeType: "audio/mpeg",
    size: 42,
  });
  
  assert.equal(t.title, "Blues");
  assert.equal(Track.schema.path("ownerId").options.ref, "User");
});
