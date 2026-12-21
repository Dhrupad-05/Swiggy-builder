"""Start with python server.py after npm ci and pip install -r requirements.txt."""

import json
import os
import re
import sqlite3

import uvicorn
from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse
from starlette.concurrency import run_in_threadpool

from backend.api import dispatch
from backend.database import ROOT, Problem, connect, require

PORT = int(os.getenv("PORT", "3100"))
db = connect()
app = FastAPI(docs_url=None, openapi_url=None, redoc_url=None)
CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https://*.swiggy.com https://tile.openstreetmap.org blob: data:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'"


@app.middleware("http")
async def secure(req: Request, call_next):
    if req.headers.get("host") not in {f"localhost:{PORT}", f"127.0.0.1:{PORT}"}:
        return JSONResponse({"error": "Open on localhost."}, 403)
    response = await call_next(req)
    response.headers.update(
        {
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
            "Referrer-Policy": "strict-origin",
            "Content-Security-Policy": CSP,
        }
    )
    return response


@app.exception_handler(Problem)
async def reject(req, e):
    return JSONResponse({"error": str(e)}, e.status)


async def payload(req, limit, image=False):
    require(
        req.headers.get("origin") == "http://" + req.headers["host"],
        "Use localhost.",
        403,
    )
    mime = req.headers.get("content-type", "").split(";")[0]
    require(
        mime
        in (
            ["image/jpeg", "image/png", "image/webp"] if image else ["application/json"]
        ),
        "Unsupported format.",
        415,
    )
    buf = bytearray()
    async for chunk in req.stream():
        require(len(buf) + len(chunk) <= limit, "Request too large.", 413)
        buf.extend(chunk)
    if image:
        return bytes(buf)
    data = json.loads(buf)
    require(isinstance(data, dict))
    return data


@app.api_route("/campus/{op}", methods=["GET", "POST"])
async def campus(req: Request, op: str):
    read = op in ("me", "directory", "density")
    require((req.method == "GET") == read, "Invalid method.", 405)
    try:
        data = (
            None
            if read
            else await payload(
                req, {"scan": 5242880, "manage": 524288}.get(op, 16384), op == "scan"
            )
        )
        result, cookie = await run_in_threadpool(
            dispatch,
            db,
            op,
            data,
            req.cookies.get("student", ""),
            req.headers.get("x-campus-user"),
        )
        response = JSONResponse(result)
        if cookie is not None:
            response.set_cookie(
                "student",
                cookie,
                max_age=86400 if cookie else 0,
                path="/campus",
                httponly=True,
                samesite="strict",
            )
            response.delete_cookie("campusId", path="/api", httponly=True)
        return response
    except (
        ValueError,
        KeyError,
        AttributeError,
        TypeError,
        OverflowError,
        IndexError,
        RecursionError,
        sqlite3.IntegrityError,
        sqlite3.ProgrammingError,
    ):
        return JSONResponse({"error": "Check the supplied fields."}, 400)
    except sqlite3.Error:
        return JSONResponse({"error": "Database unavailable."}, 503)


@app.api_route("/api/{op}", methods=["GET", "POST"])
async def provider(req: Request, op: str):
    from backend.swiggy import bridge

    return await bridge(req, op, PORT, payload)


@app.get("/")
@app.get("/{file}")
async def assets(file: str = "index.html"):
    require(re.fullmatch(r"[\w-]+\.(js|css|html|jpg)", file), "Missing file", 404)
    packages = {
        "leaflet.js": "leaflet/dist/leaflet.js",
        "leaflet.css": "leaflet/dist/leaflet.css",
        "h3.js": "h3-js/dist/browser/h3-js.es.js",
    }
    path = (
        ROOT / "node_modules" / packages[file]
        if file in packages
        else ROOT / "frontend" / file
    )
    require(path.is_file(), "Missing file", 404)
    return FileResponse(
        path, media_type="application/javascript" if file.endswith(".js") else None
    )


if __name__ == "__main__":

    class Server(uvicorn.Server):
        async def startup(self, sockets=None):
            await super().startup(sockets)
            if self.started:
                print(f"http://localhost:{PORT}", flush=True)

    Server(
        uvicorn.Config(
            app, host="127.0.0.1", port=PORT, access_log=False, log_level="warning"
        )
    ).run()
