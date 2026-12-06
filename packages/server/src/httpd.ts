// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra HTTP daemon
//

import http from "node:http";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";

export type Handler = (req: Request) => Response | Promise<Response>;

/** A running httpd instance. */
export interface Httpd {
  /**
   * Stop taking requests and resolve once those in flight finish. Connections
   * still open after `timeoutMs` are closed.
   */
  close(timeoutMs?: number): Promise<void>;
}

export interface ServeOptions {
  host: string;
  port: number;
  handler: Handler;
  onError?: (err: unknown) => void;
}

/** Start an HTTP server and resolve once it is listening. */
export function serve(opts: ServeOptions): Promise<Httpd> {
  const onError = opts.onError ?? ((err) => console.error(err));

  const server = http.createServer(async (nodeReq, nodeRes) => {
    // Abort the handler if the client goes away before we finish.
    const ac = new AbortController();
    nodeRes.on("close", () => {
      if (!nodeRes.writableFinished) {
        ac.abort();
      }
    });

    let req: Request;
    try {
      req = toRequest(nodeReq, ac.signal);
    } catch {
      // e.g. a malformed Host header that cannot form a URL
      nodeRes.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
      nodeRes.end("bad request");
      return;
    }

    let res: Response;
    try {
      res = await opts.handler(req);
    } catch (err) {
      onError(err);
      res = new Response("internal error", { status: 500 });
    }

    try {
      await writeResponse(nodeRes, res, req);
    } catch (err) {
      // A client disconnect mid-stream is normal; anything else is not.
      if (!ac.signal.aborted) {
        onError(err);
      }
      nodeRes.destroy();
    }
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(opts.port, opts.host, () => {
      server.off("error", reject);
      resolve({ close: (timeoutMs) => close(server, timeoutMs) });
    });
  });
}

function close(server: http.Server, timeoutMs = 10_000): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => server.closeAllConnections(), timeoutMs);
    timer.unref();
    server.close(() => {
      clearTimeout(timer);
      resolve();
    });
    server.closeIdleConnections();
  });
}

function toRequest(nodeReq: http.IncomingMessage, signal: AbortSignal): Request {
  const url = new URL(nodeReq.url ?? "/", `http://${nodeReq.headers.host ?? "localhost"}`);

  // headersDistinct keeps every value of a repeated header, unlike
  // nodeReq.headers which joins or drops them.
  const headers = new Headers();
  for (const [name, values] of Object.entries(nodeReq.headersDistinct)) {
    for (const value of values ?? []) {
      headers.append(name, value);
    }
  }

  const method = nodeReq.method ?? "GET";
  const hasBody = method !== "GET" && method !== "HEAD";

  return new Request(url, {
    method,
    headers,
    signal,
    body: hasBody ? (Readable.toWeb(nodeReq) as ReadableStream<Uint8Array>) : null,
    duplex: "half",
  });
}

async function writeResponse(
  nodeRes: http.ServerResponse,
  res: Response,
  req: Request,
): Promise<void> {
  nodeRes.statusCode = res.status;
  for (const [name, value] of res.headers) {
    if (name === "set-cookie") {
      continue; // handled below; must not be joined
    }
    nodeRes.setHeader(name, value);
  }
  const cookies = res.headers.getSetCookie();
  if (cookies.length > 0) {
    nodeRes.setHeader("set-cookie", cookies);
  }

  if (res.body === null || req.method === "HEAD") {
    nodeRes.end();
    return;
  }
  await pipeline(Readable.fromWeb(res.body as NodeReadableStream<Uint8Array>), nodeRes);
}
