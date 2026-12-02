import { createServer } from "node:http";

const port = Number(process.env.PORT ?? 8787);

createServer((request, response) => {
  if (request.method === "POST") {
    setTimeout(() => {
      response.writeHead(500, { "content-type": "application/json" });
      response.end(
        JSON.stringify({ error: { message: "mock model is down" } }),
      );
    }, 4000);
    return;
  }
  response.writeHead(404);
  response.end();
}).listen(port, "127.0.0.1", () => {
  console.log(`mock failing model listening on http://127.0.0.1:${port}/v1`);
});
