// server.js - entry point: connect to MongoDB, wire the REAL Gemini model into the app, listen.
import { env } from "./config/env.js";
import { invokeModel } from "./config/model.js"; // also validates env vars at import time
import { connectDb, disconnectDb } from "./config/db.js";
import { createApp } from "./app.js";

await connectDb(env.mongoUri);
console.log("Connected to MongoDB.");

const app = createApp({ invokeModel, clientOrigin: env.clientOrigin });
const server = app.listen(env.port, () => {
  console.log(`StudyPilot API listening on http://localhost:${env.port}`);
  console.log(`Model: ${env.geminiModel} (API key loaded: ${Boolean(env.geminiApiKey)})`); // never print the key
});

// Graceful shutdown: stop accepting requests, let in-flight ones finish, close the database.
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    console.log(`${signal} received, shutting down...`);
    server.close(async () => { await disconnectDb(); process.exit(0); });
  });
}
