// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra HTTP daemon
//

import http from "node:http";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import zlib from "node:zlib";
import type { HttpMod } from "./http-mod.ts";

/** A running httpd instance. */
export interface Httpd {
  /**
   * Stop taking requests and resolve once those in flight finish. Connections
   * still open after `timeoutMs` are closed.
   */
  close(timeoutMs?: number): Promise<void>;
}

export interface ServeOptions {

  /** Hostname for this server. */
  host: string;

  /** Port number to listen for HTTP requests on. */
  port: number;

  /** The root mod: services every request. */
  mod: HttpMod;

  /** Optional error handler. */
  onError?: (err: unknown) => void;
}

/** Start an HTTP server and resolve once it is listening. */
export function serve(opts: ServeOptions): Promise<Httpd> {

  /** Default error handler. */
  const onError = opts.onError ?? ((err) => console.error(err));

  const server = http.createServer(async (nodeReq, nodeRes) => {
    // Abort the mod if the client goes away before we finish.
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
      res = await opts.mod.service(req);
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

  // duplex: Node needs it for a streamed body; the DOM's
  // RequestInit type does not have it yet
  const init: RequestInit & { duplex: "half" } = {
    method,
    headers,
    signal,
    body: hasBody ? (Readable.toWeb(nodeReq) as ReadableStream<Uint8Array>) : null,
    duplex: "half",
  };
  return new Request(url, init);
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

  // Gzip when the body is worth it and the client accepts it. HEAD gets the
  // same headers as GET would, just no body.
  const gzip = res.body !== null && shouldGzip(req, res);
  if (gzip) {
    nodeRes.setHeader("content-encoding", "gzip");
    nodeRes.removeHeader("content-length"); // the size changes
  }
  if (res.body !== null) {
    nodeRes.appendHeader("vary", "accept-encoding");
  }

  if (res.body === null || req.method === "HEAD") {
    nodeRes.end();
    return;
  }
  const body = Readable.fromWeb(res.body as NodeReadableStream<Uint8Array>);
  if (gzip) {
    // best compression: bandwidth costs more than CPU
    await pipeline(body, zlib.createGzip({ level: zlib.constants.Z_BEST_COMPRESSION }), nodeRes);
  } else {
    await pipeline(body, nodeRes);
  }
}

/**
 * Whether to gzip `res`: a text-like body not already encoded, for a client
 * that accepts gzip. Gzip only, no br: browsers offer br only over HTTPS, and
 * a proxy in front of Astra can add it there.
 */
function shouldGzip(req: Request, res: Response): boolean {
  return (
    !res.headers.has("content-encoding") &&
    isCompressible(res.headers.get("content-type")) &&
    acceptsGzip(req.headers.get("accept-encoding"))
  );
}

/** Whether a body of this type shrinks when compressed (images, fonts, ... already are). */
function isCompressible(contentType: string | null): boolean {
  const type = (contentType ?? "").split(";")[0].trim().toLowerCase();
  if (type === "text/event-stream") {
    return false; // a stream of events must not sit in a compressor's buffer
  }
  return (
    type.startsWith("text/") ||
    type === "application/json" ||
    type.endsWith("+json") ||
    type === "application/javascript" ||
    type === "image/svg+xml"
  );
}

/** Whether an Accept-Encoding header allows gzip (q=0 means refused). */
function acceptsGzip(header: string | null): boolean {
  for (const part of (header ?? "").split(",")) {
    const [name, ...params] = part.split(";").map((s) => s.trim().toLowerCase());
    if (name === "gzip") {
      const q = params.find((p) => p.startsWith("q="));
      return q === undefined || Number(q.slice(2)) > 0;
    }
  }
  return false;
}
