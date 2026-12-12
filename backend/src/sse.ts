import type { Request, Response } from 'express';

/** Server-Sent Events hub: menyimpan koneksi client & broadcast event real-time. */
const clients = new Set<Response>();
let eventId = 0;

export function sseHandler(req: Request, res: Response, hello: () => unknown): void {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  res.write('retry: 3000\n\n');
  clients.add(res);
  send(res, 'hello', hello());
  req.on('close', () => {
    clients.delete(res);
  });
}

function send(res: Response, event: string, data: unknown): void {
  try {
    res.write(`id: ${++eventId}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch {
    clients.delete(res);
  }
}

export function broadcast(event: string, data: unknown): void {
  for (const res of clients) send(res, event, data);
}

export function clientCount(): number {
  return clients.size;
}

// Heartbeat agar koneksi tidak diputus proxy / browser
setInterval(() => {
  for (const res of clients) {
    try {
      res.write(`: ping ${Date.now()}\n\n`);
    } catch {
      clients.delete(res);
    }
  }
}, 20_000).unref();
