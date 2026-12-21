"""Read-only MCP. OAuth state, PKCE and refresh are owned by the Python MCP SDK."""

import asyncio
import json
import re
import secrets
import time
from datetime import UTC, datetime
from urllib.parse import parse_qs, urlparse

import httpx
import jsonschema
from fastapi.responses import RedirectResponse
from mcp import ClientSession
from mcp.client.auth import OAuthClientProvider
from mcp.client.streamable_http import streamable_http_client
from mcp.shared.auth import OAuthClientMetadata

from .api import throttle
from .database import Problem, integer, require, valid_point

ORIGIN = "https://mcp.swiggy.com"
sessions = {}


def operation(d):
    op = d["op"]

    def key(k):
        val = d.get(k)
        require(
            isinstance(val, str) and val.strip() and len(val) <= 200,
            "Check address or selection.",
        )
        return val

    page = integer(d.get("page", 1), 1, 100000)
    if op == "addresses":
        return "get_addresses", {"page": page}
    if op == "track":
        return "track_food_order", {}
    if op == "status":
        return "get_food_delivery_status", {"orderId": key("orderId")}
    if op == "cart":
        return "get_food_cart", {"addressId": key("addressId")}
    if op == "coupons":
        return "fetch_food_coupons", dict(
            addressId=key("addressId"), restaurantId=key("restaurantId")
        )
    if d.get("addressId") and op != "dineout":
        args = dict(addressId=key("addressId"))
    else:
        point = [d.get("latitude"), d.get("longitude")]
        require(
            valid_point(point), "Choose a hostel block, saved address or search pin."
        )
        args = dict(latitude=point[0], longitude=point[1])
    if op == "restaurant":
        return "get_restaurant_menu", dict(
            args, restaurantId=key("restaurantId"), page=page
        )
    names = {
        "food": "search_restaurants",
        "menu": "search_menu",
        "dineout": "search_restaurants_dineout",
    }
    require(op in names, "Unsupported operation.")
    args["query"] = key("q").strip()
    require(len(args["query"]) <= 80)
    if d.get("offset"):
        args["offset"] = integer(d["offset"], 1, 2**53 - 1)
    return names[op], args


def scalar(x):
    return str(x)[:500] if type(x) in (int, float, str) else None


def listing(x, category=None):
    price = x.get("price")
    currency = x.get("currency")
    if isinstance(price, dict):
        currency = price.get("currency", "INR" if "rupees" in price else currency)
        price = price.get("rupees", price.get("amount"))
    eta = x.get("deliveryTimeMinutes", x.get("deliveryTime"))
    rating = x.get("rating", x.get("avgRating"))
    if isinstance(rating, dict):
        rating = rating.get("value")
    point = [x.get("latitude"), x.get("longitude")]
    image = scalar(x.get("imageUrl"))
    offer = (x.get("offers") or [{}])[0]
    detail = [
        category,
        x.get("restaurant_name"),
        x.get("locality") or x.get("areaName") or x.get("area"),
        x.get("distance"),
        str(x["distanceKm"]) + " km" if "distanceKm" in x else None,
        x.get("deliveryTimeRange") or (str(eta) + " min" if eta is not None else None),
        x.get("costForTwo"),
        x.get("description"),
        x.get("availabilityStatus"),
        "Unavailable" if x.get("inStock") == 0 else None,
        "★ " + str(rating) if scalar(rating) else None,
        x.get("offer"),
        offer.get("offerTitle") if isinstance(offer, dict) else None,
        "Variants" if x.get("hasVariants") else None,
        "Add-ons" if x.get("hasAddons") else None,
        "Veg"
        if x.get("isVeg") is True
        else "Non-veg"
        if x.get("isVeg") is False
        else None,
        f"{price} {scalar(currency) or '(unit unknown)'}" if scalar(price) else None,
        "Ineligible" if x.get("applicable") is False else None,
    ]
    row = dict(
        id=scalar(x.get("menu_item_id") or x.get("id")),
        restaurantId=scalar(x.get("restaurant_id") or x.get("restaurantId")),
        category=scalar(x.get("category", category)),
        name=scalar(x.get("name") or x.get("restaurantName") or x.get("title"))
        or "Unnamed",
        detail=" · ".join(t for t in detail if isinstance(t, str) and t)[:1500],
        price=scalar(price),
        units=scalar(currency),
    )
    if type(eta) in (int, float):
        row["eta"] = eta
    if valid_point(point):
        row["point"] = point
    if image and re.match(r"https://(?:[\w-]+\.)*swiggy\.com/", image):
        row["image"] = image
    return {k: v for k, v in row.items() if v is not None}


def category_rows(c):
    for item in c.get("items", c.get("dishes", [])):
        yield listing(item, c.get("title"))
    for key in ("categories", "subcategories", "subCategories", "nestedCategories"):
        for child in c.get(key, []):
            yield from category_rows(child)


def project(op, raw):
    rows = []
    result = {"rows": rows, "unrecognised": True}
    keys = dict(
        addresses="addresses",
        menu="items",
        restaurant="categories",
        food="restaurants",
        dineout="restaurants",
        coupons="coupon_sections",
        track="orders",
    )
    for obj in raw if isinstance(raw, list) else [raw]:
        if not isinstance(obj, dict):
            continue
        for _ in range(2):
            require(obj.get("success") is not False, "Provider rejected lookup.", 502)
            if "data" not in obj:
                break
            obj = obj["data"]
            if not isinstance(obj, dict):
                break
        if isinstance(obj, list):
            obj = {keys.get(op): obj}
        if not isinstance(obj, dict):
            continue
        if op == "cart":
            if not any(k in obj for k in ["items", "pricing", "to_pay"]):
                continue
            amount = (obj.get("pricing") or {}).get("to_pay", obj.get("to_pay"))
            if isinstance(amount, dict):
                amount = {
                    k: amount.get(k)
                    for k in ["currency", "rupees"]
                    if scalar(amount.get(k))
                }
            return dict(
                rows=[
                    dict(
                        name=scalar(x.get("name")),
                        detail="Quantity " + str(scalar(x.get("quantity"))),
                    )
                    for x in obj.get("items", [])
                ],
                to_pay=amount if isinstance(amount, dict) or scalar(amount) else None,
            )
        values = obj.get(keys.get(op), [obj] if obj.get("id") else None)
        if op == "status" and ("disabled" in obj or "deliveryBy" in obj):
            values = [obj]
        if not isinstance(values, list):
            continue
        result["unrecognised"] = False
        if type(obj.get("nextOffset")) is int:
            result["nextOffset"] = obj["nextOffset"]
        result["more"] = bool(
            obj.get("hasMore") or (obj.get("pagination") or {}).get("hasMore")
        )
        for i, x in enumerate(values, 1):
            if op == "addresses":
                name = x.get("addressCategory")
                if name not in ("Home", "Work", "Other", "HOME", "WORK"):
                    name = "Saved address"
                rows.append(
                    dict(
                        id=scalar(x.get("id") or x.get("addressId")),
                        name=f"{name} · {i}",
                    )
                )
            elif op == "restaurant":
                rows.extend(category_rows(x))
            elif op == "coupons":
                rows.extend(listing(c) for c in x.get("coupons", []))
            elif op in ("track", "status"):
                eta = scalar(x.get("etaText"))
                if not eta and type(x.get("deliveryBy")) in (int, float):
                    eta = datetime.fromtimestamp(
                        x["deliveryBy"] / 1000, UTC
                    ).isoformat()
                rows.append(
                    dict(
                        name=scalar(x.get("orderStatus")) or "Delivery",
                        id=scalar(x.get("orderId")),
                        detail="ETA disabled"
                        if x.get("disabled")
                        else eta or "ETA unavailable",
                    )
                )
            else:
                rows.append(listing(x))
        if op == "food":
            rows.extend(listing(x, x.get("category")) for x in obj.get("dishes", []))
    result["rows"] = rows[:200]
    return result


async def lookup(client, name, args):
    cursor = None
    for _ in range(5):
        page = await client.list_tools(cursor=cursor)
        tool = next((x for x in page.tools if x.name == name), None)
        cursor = page.nextCursor
        if tool or not cursor:
            break
    require(
        tool and not getattr(tool.annotations, "destructiveHint", False),
        "Tool unavailable on this service.",
        502,
    )
    try:
        jsonschema.validate(args, tool.inputSchema)
    except (jsonschema.ValidationError, jsonschema.SchemaError):
        raise Problem(502, "Provider schema changed.")
    result = await client.call_tool(name, args)
    require(not result.isError, "Provider rejected lookup.", 502)
    if result.structuredContent:
        return result.structuredContent
    data = []
    for part in result.content:
        if part.type == "text":
            try:
                data.append(json.loads(part.text))
            except ValueError:
                pass
    return data


class Connection:
    tokens = client = task = None
    ready = False

    def __init__(self, channel, port):
        self.channel = channel
        self.url = ORIGIN + "/" + channel
        self.lock = asyncio.Lock()
        loop = asyncio.get_running_loop()
        self.redirect = loop.create_future()
        self.callback = loop.create_future()
        meta = OAuthClientMetadata(
            client_name="Campus food demo",
            redirect_uris=[f"http://localhost:{port}/api/callback"],
            grant_types=["authorization_code", "refresh_token"],
            response_types=["code"],
            scope="mcp:tools",
            token_endpoint_auth_method="none",
        )
        self.auth = OAuthClientProvider(self.url, meta, self, self.authorize, self.wait)

    async def get_tokens(self):
        return self.tokens

    async def set_tokens(self, tokens):
        self.tokens = tokens

    async def get_client_info(self):
        return self.client

    async def set_client_info(self, client):
        self.client = client

    async def authorize(self, url):
        parsed = urlparse(url)
        require(
            parsed.scheme == "https"
            and parsed.netloc == "mcp.swiggy.com"
            and not self.redirect.done(),
            "Reconnect to Swiggy.",
            401,
        )
        self.state = parse_qs(parsed.query)["state"][0]
        self.redirect.set_result(url)

    async def wait(self):
        return await self.callback

    async def connect(self):
        try:
            async with httpx.AsyncClient(auth=self.auth, timeout=12) as http:
                # Drive SDK discovery and PKCE from the protected endpoint's challenge.
                await http.post(
                    self.url,
                    headers={
                        "Accept": "application/json, text/event-stream",
                        "MCP-Protocol-Version": "2025-06-18",
                    },
                    json={
                        "jsonrpc": "2.0",
                        "id": 1,
                        "method": "initialize",
                        "params": {
                            "protocolVersion": "2025-06-18",
                            "clientInfo": {"name": "campus", "version": "1.0"},
                            "capabilities": {},
                        },
                    },
                )
                self.ready = bool(self.tokens)
        except Exception:
            self.ready = False
        finally:
            if not self.redirect.done():
                self.redirect.set_result(None)

    async def read(self, d):
        require(
            self.channel == ("dineout" if d.get("op") == "dineout" else "food"),
            "Wrong service.",
            403,
        )
        name, args = operation(d)
        require(not self.lock.locked(), "Lookup running. Retry shortly.", 429)
        started = time.monotonic()
        async with (
            self.lock,
            asyncio.timeout(22),
            httpx.AsyncClient(auth=self.auth, timeout=12) as http,
        ):
            async with streamable_http_client(self.url, http_client=http) as (
                reader,
                writer,
                _,
            ):
                async with ClientSession(reader, writer) as client:
                    await client.initialize()
                    result = await lookup(client, name, args)
        return dict(
            project(d["op"], result),
            tool=name,
            latency=round((time.monotonic() - started) * 1000),
            at=datetime.now(UTC).isoformat(),
        )


def forget(key):
    session = sessions.pop(key, None)
    if session and session.task and not session.task.done():
        session.task.cancel()


async def bridge(req, op, port, payload):
    require(
        req.headers["host"] == f"localhost:{port}"
        and (op == "callback" or req.headers.get("sec-fetch-site") != "cross-site"),
        "Open via localhost.",
        403,
    )
    key = req.cookies.get("campusId")
    session = sessions.get(key)
    q = req.query_params
    if op == "status":
        return {"channel": session.channel if session and session.ready else None}
    if op == "disconnect":
        forget(key)
        r = RedirectResponse("/", 302)
        r.delete_cookie("campusId", path="/api")
        return r
    if op == "connect":
        throttle("connect", 10)
        forget(key)
        key = secrets.token_urlsafe(32)
        session = sessions[key] = Connection(
            "dineout" if q.get("channel") == "dineout" else "food", port
        )
        asyncio.get_running_loop().call_later(1800, forget, key)
        session.task = asyncio.create_task(session.connect())
        try:
            url = await asyncio.wait_for(asyncio.shield(session.redirect), 22)
        except TimeoutError:
            url = None
        if not url:
            forget(key)
            return RedirectResponse("/?failed", 302)
        r = RedirectResponse(url, 302)
        r.set_cookie(
            "campusId", key, max_age=1800, path="/api", httponly=True, samesite="lax"
        )
        return r
    require(session, "Connect to Swiggy first.", 401)
    if op == "callback":
        require(
            not session.callback.done()
            and q.get("code")
            and secrets.compare_digest(
                q.get("state", "").encode(), session.state.encode()
            ),
            "Invalid sign-in response.",
        )
        session.callback.set_result((q["code"], q["state"]))
        try:
            await asyncio.wait_for(session.task, 22)
        except TimeoutError:
            forget(key)
        return RedirectResponse("/?linked" if session.ready else "/?failed", 302)
    require(
        op == "read" and req.method == "POST" and session.ready, "Sign in again.", 401
    )
    throttle(key, 30)
    try:
        result = await session.read(await payload(req, 2048))
        require(key in sessions, "Session expired.", 401)
        return result
    except Problem:
        raise
    except (ValueError, KeyError, TypeError):
        raise Problem(400, "Invalid lookup.")
    except TimeoutError:
        raise Problem(504, "Provider timeout.")
    except Exception as error:
        while isinstance(error, ExceptionGroup):
            error = error.exceptions[0]
        if isinstance(error, Problem):
            raise error
        if (
            isinstance(error, httpx.HTTPStatusError)
            and error.response.status_code == 429
        ):
            raise Problem(429, "Retry later.")
        raise Problem(502, "Lookup failed. Check access or reconnect.")
