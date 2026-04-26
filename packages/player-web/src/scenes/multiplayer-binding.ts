import { Client, Room } from 'colyseus.js';

const SERVER_WS = (import.meta.env.VITE_MULTIPLAYER_WS as string | undefined)
  ?? `ws://${window.location.hostname}:3001`;

export interface RemotePlayerSnapshot {
  sessionId: string;
  x: number;
  y: number;
  name: string;
}

export type PlayerEventHandler = (snapshot: RemotePlayerSnapshot) => void;

export class MultiplayerBinding {
  private client: Client;
  private room?: Room;
  private lastSentX = NaN;
  private lastSentY = NaN;
  onAdd?: PlayerEventHandler;
  onChange?: PlayerEventHandler;
  onRemove?: (sessionId: string) => void;

  constructor() {
    this.client = new Client(SERVER_WS);
  }

  async connect(levelId: string, name: string): Promise<void> {
    this.room = await this.client.joinOrCreate('game', { name, levelId });
    const room = this.room;

    (room.state as any).players.onAdd((player: any, sessionId: string) => {
      if (sessionId === room.sessionId) return;
      this.onAdd?.({ sessionId, x: player.x, y: player.y, name: player.name });
      player.onChange(() => {
        this.onChange?.({ sessionId, x: player.x, y: player.y, name: player.name });
      });
    });

    (room.state as any).players.onRemove((_player: any, sessionId: string) => {
      if (sessionId === room.sessionId) return;
      this.onRemove?.(sessionId);
    });
  }

  sendPosition(x: number, y: number): void {
    if (!this.room) return;
    if (x === this.lastSentX && y === this.lastSentY) return;
    this.lastSentX = x;
    this.lastSentY = y;
    this.room.send('move', { x, y });
  }

  ownSessionId(): string | undefined {
    return this.room?.sessionId;
  }

  async leave(): Promise<void> {
    await this.room?.leave();
    this.room = undefined;
  }
}
