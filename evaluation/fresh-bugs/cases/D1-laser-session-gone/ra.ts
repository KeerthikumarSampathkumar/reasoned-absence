// tldraw 2cf23f0cd^ packages/tldraw/src/lib/tools/LaserTool/childStates/Lasering.ts and
// packages/editor/src/lib/editor/managers/ScribbleManager/ScribbleManager.ts
// Converted by the fixed rules. Rule 1 covers lookups that return null or undefined; this lookup
// signals a miss by throwing, and Map.get is a built-in lookup (rule 5), so the code is unchanged.
interface ScribbleItem {
  id: string;
  prev: { x: number; y: number; z: number } | null;
  next: { x: number; y: number; z: number } | null;
} // simplified

interface Session {
  id: string;
  items: ScribbleItem[];
  state: 'active' | 'stopping' | 'complete';
} // simplified

export class ScribbleManager {
  private sessions = new Map<string, Session>();

  addPointToSession(sessionId: string, scribbleId: string, x: number, y: number, z = 0.5): ScribbleItem {
    const session = this.sessions.get(sessionId);
    if (!session) throw Error(`Session ${sessionId} not found`);

    const item = session.items.find((i) => i.id === scribbleId);
    if (!item) throw Error(`Scribble ${scribbleId} not found in session ${sessionId}`);

    item.next = { x, y, z }; // simplified (distance check, idle timeout reset)
    return item;
  }

  extendSession(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;
  } // simplified
}

interface Editor {
  scribbles: ScribbleManager;
  inputs: { getCurrentPagePoint(): { x: number; y: number } };
}

export class Lasering {
  private scribbleId = '';
  private sessionId = '';

  constructor(private readonly editor: Editor) {}

  onEnter(info: { sessionId: string; scribbleId: string }) {
    this.sessionId = info.sessionId;
    this.scribbleId = info.scribbleId;
    this.pushPointToScribble();
  }

  onPointerMove() {
    this.pushPointToScribble();
  }

  private pushPointToScribble() {
    const { x, y } = this.editor.inputs.getCurrentPagePoint();
    this.editor.scribbles.addPointToSession(this.sessionId, this.scribbleId, x, y); // BUG
  }

  onTick() {
    this.editor.scribbles.extendSession(this.sessionId);
  }
}
