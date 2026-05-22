import { createServer } from "node:http";
import next from "next";
import { Server } from "socket.io";
import { registerGameServer } from "./src/server/gameServer";
import type {
  ClientToServerEvents,
  InterServerEvents,
  ServerToClientEvents,
  SocketData
} from "./src/lib/gameTypes";

const dev = process.env.NODE_ENV !== "production";
const hostname = process.env.HOSTNAME ?? "0.0.0.0";
const port = Number(process.env.PORT ?? 3000);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

await app.prepare();

const httpServer = createServer((request, response) => {
  handle(request, response);
});

const io = new Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>(httpServer, {
  cors: {
    origin: true,
    credentials: true
  },
  transports: ["websocket", "polling"]
});

registerGameServer(io);

httpServer.listen(port, hostname, () => {
  console.log(`Guess The Time is live at http://localhost:${port}`);
});
