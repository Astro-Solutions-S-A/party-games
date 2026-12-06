import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";

const port = Number(process.env.PORT ?? 2567);
const gameServer = new Server({ transport: new WebSocketTransport() });

gameServer.listen(port).then(() => {
  console.log(`party-games server listening on :${port}`);
});
