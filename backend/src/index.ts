import "dotenv/config";
import { createApp } from "./app";
import { disconnectDatabase } from "./prisma/client";

const port = Number(process.env["PORT"] ?? 3000);
const app = createApp();

const server = app.listen(port, () => {
  console.log(`Digital Bookshelf API listening on port ${port}`);
});

async function shutdown(signal: string): Promise<void> {
  console.log(`Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    await disconnectDatabase();
    process.exit(0);
  });
}

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});
