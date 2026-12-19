// Set the mode before dotenv, route modules and authentication are initialized.
process.env.NODE_ENV = "production";
await import("../server.ts");
