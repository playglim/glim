import { Room, Client } from '@colyseus/core';
import { GameRoomState, PlayerSchema } from './state.js';

interface JoinOptions {
  name?: string;
}

interface MoveMessage {
  x: number;
  y: number;
}

export class GameRoom extends Room<{ state: GameRoomState }> {
  override async onCreate() {
    this.setState(new GameRoomState());
    this.setPatchRate(50);

    this.onMessage('move', (client, msg: MoveMessage) => {
      const player = this.state.players.get(client.sessionId);
      if (!player) return;
      if (typeof msg?.x !== 'number' || typeof msg?.y !== 'number') return;
      player.x = msg.x;
      player.y = msg.y;
    });
  }

  override onJoin(client: Client, options: JoinOptions = {}) {
    const player = new PlayerSchema();
    player.name = (options.name ?? 'anonymous').slice(0, 32);
    this.state.players.set(client.sessionId, player);
  }

  override onLeave(client: Client) {
    this.state.players.delete(client.sessionId);
  }
}
