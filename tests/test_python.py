import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace as Obj

import h3

from backend.admin import manage
from backend.api import action
from backend.database import ROOT, Problem, connect, directory, ingest, resolve
from backend.learning import evaluate, models, report
from backend.ocr import weekly
from backend.swiggy import Connection, lookup, operation, project


class CampusTests(unittest.TestCase):
    def setUp(self):
        self.db = connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.execute("INSERT INTO users VALUES(1,'a','','')")

    def test_directory(self):
        ingest(self.db, json.loads((ROOT / "data/kiit.json").read_text()))
        rows = [
            x for x in directory(self.db) if x["kind"] == "hostel" and not x["legacy"]
        ]
        self.assertEqual(len(rows), 54)
        self.assertEqual(len({tuple(x["point"]) for x in rows}), 49)
        for x in rows:
            self.assertEqual(resolve(self.db, x["aliases"][0]), x["id"])
        self.assertEqual(resolve(self.db, "KP-7"), "legacy7")
        with self.assertRaises(Problem):
            resolve(self.db, "QC 13")

    def test_h3_and_privacy(self):
        cells = dict(
            self.db.execute("SELECT res,cell FROM h3_cells WHERE place='kn101'")
        )
        self.assertEqual(len(cells), 5)
        self.assertIn(cells[9], h3.cell_to_children(h3.cell_to_parent(cells[9], 8), 9))
        self.assertNotEqual(cells[8], h3.cell_to_parent(cells[9], 8))
        self.assertEqual(
            self.db.execute("SELECT count(*) FROM h3_cells").fetchone()[0], 530
        )
        for i in range(1, 6):
            if i > 1:
                self.db.execute("INSERT INTO users VALUES(?,?,'','')", (i, str(i)))
            self.db.execute(
                "INSERT INTO signals VALUES(?,'kn101','2025-01-01','Dinner',?,1)",
                (i, json.dumps({"purchase": 1})),
            )
            self.assertEqual(
                len(self.db.execute("SELECT * FROM demand_aggregates").fetchall()),
                int(i == 5),
            )

    def test_scoped_admin(self):
        job = {
            "op": "import",
            "doc": dict(
                json.loads((ROOT / "data/kiit.json").read_text()),
                campus={"id": "other", "name": "Other"},
                places=[{"kind": "hostel", "name": "Other Hostel", "id": "other1"}],
            ),
        }
        manage(self.db, 1, dict(op="request", description="Missing place"))
        for role in ("student", "contributor", "admin"):
            if role != "student":
                self.db.execute(
                    "INSERT OR REPLACE INTO roles VALUES(1,?,'kiit-bbs')", (role,)
                )
            with self.assertRaises(Problem):
                manage(self.db, 1, job)
        self.db.execute("UPDATE roles SET role='platform'")
        manage(self.db, 1, job)
        self.assertEqual(resolve(self.db, "Other Hostel"), "other1")

    def test_v3_upgrade(self):
        with tempfile.TemporaryDirectory() as folder:
            file = Path(folder) / "campus.sqlite"
            db = sqlite3.connect(file)
            db.executescript((ROOT / "migrations/003.sql").read_text())
            db.execute("INSERT INTO users VALUES(1,'a','','')")
            for name in ["KP 7", "KP 5", "QC 4"]:
                db.execute(
                    "INSERT INTO menus VALUES(1,?,'2025-01-01','Lunch','Rice',0)",
                    (name,),
                )
            db.execute("INSERT INTO shared SELECT user,hostel,date,meal FROM menus")
            db.commit()
            db.close()
            for _ in range(2):
                db = connect(file)
                self.assertEqual(
                    db.execute("SELECT count(*) FROM shared").fetchone()[0], 3
                )
                self.assertEqual(
                    db.execute(
                        "SELECT count FROM menus WHERE hostel='legacy7'"
                    ).fetchone()[0],
                    0,
                )
                self.assertFalse(db.execute("PRAGMA foreign_key_check").fetchall())
                db.close()

    def test_weekly(self):
        self.assertEqual(
            len(
                weekly(
                    "Breakfast | Lunch | Dinner\nThursday | Poha | Dal | Rice\nFri Lunch: Chole Dinner: Roti"
                )
            ),
            5,
        )

    def test_learning(self):
        rows = [
            dict(
                hostel="kn101",
                date=f"2025-01-{i + 1:02}",
                meal="Dinner",
                menu="Dal rice" if i % 2 else "Paneer rice",
                count=95 if i % 2 else 12,
            )
            for i in range(24)
        ]
        target = dict(rows[1], date="2025-02-01")
        dal = report(rows, target)
        self.assertGreater(
            dal["estimate"],
            report(rows, dict(target, menu="Paneer rice"))["estimate"] + 30,
        )
        self.assertLess(dal["metrics"]["mae"], dal["metrics"]["baseline"])
        self.assertIsNone(report(rows, rows[4])["estimate"])
        self.assertEqual(report(rows, rows[10])["n"], 10)
        for i, row in enumerate(rows):
            action(
                self.db,
                1,
                "feedback",
                dict(
                    row,
                    ate=1,
                    consent=False,
                    purchase=i % 2,
                    satisfied=i % 2,
                    swiggy=0,
                    side=0,
                    visit=0,
                    quality=4,
                    spend="",
                ),
            )
            self.db.execute(
                "INSERT INTO observations VALUES(?,?,?,?,?,?,?)",
                (
                    "kn101",
                    row["date"],
                    "Dinner",
                    row["menu"],
                    row["count"],
                    "{}",
                    "test",
                ),
            )
        results = models(self.db, 1, rows[16])
        self.assertEqual(results["purchase"]["n"], 16)
        self.assertEqual(results["hostel"]["metrics"]["heldOut"], 4)
        self.assertEqual(
            self.db.execute("SELECT count(*) FROM models").fetchone()[0], 3
        )
        self.assertIsNone(evaluate([], target, True)["prediction"])
        self.assertEqual(
            evaluate(rows + [dict(rows[0], hostel="other")], rows[16], False)["n"], 16
        )


class SwiggyTests(unittest.IsolatedAsyncioTestCase):
    def test_contracts(self):
        self.assertEqual(
            operation(dict(op="food", q="dal", addressId="abc"))[1]["addressId"], "abc"
        )
        for op in ["menu", "dineout", "place_food_order"]:
            with self.assertRaises(Problem):
                operation(dict(op=op, q="dal"))
        self.assertEqual(
            operation(dict(op="restaurant", restaurantId="r", addressId="a"))[1][
                "page"
            ],
            1,
        )
        for op in [
            "status",
            "track",
            "cart",
            "coupons",
            "addresses",
            "menu",
            "dineout",
        ]:
            self.assertTrue(
                operation(
                    dict(
                        op=op,
                        orderId="o",
                        restaurantId="r",
                        addressId="a",
                        latitude=1,
                        longitude=2,
                        q="food",
                    )
                )[0]
            )
        with self.assertRaises(Problem):
            operation(dict(op="food", latitude=91, longitude=0, q="dal"))

    def test_projection(self):
        self.assertEqual(
            project(
                "addresses",
                dict(
                    addresses=[
                        dict(id="ab", addressCategory="Home", addressLine="secret")
                    ]
                ),
            )["rows"],
            [dict(id="ab", name="Home · 1")],
        )
        cart = project(
            "cart",
            dict(
                data=dict(data=dict(pricing=dict(to_pay=333), paymentOptions="secret"))
            ),
        )
        self.assertEqual(cart["to_pay"], 333)
        self.assertNotIn("secret", str(cart))
        self.assertEqual(
            project(
                "restaurant",
                dict(
                    categories=[
                        dict(
                            subcategories=[
                                dict(title="Sides", items=[dict(name="Rice")])
                            ]
                        )
                    ]
                ),
            )["rows"][0]["category"],
            "Sides",
        )
        row = project(
            "food",
            dict(restaurants=[dict(name="Cafe", imageUrl="https://example.org/other")]),
        )["rows"][0]
        self.assertNotIn("image", row)
        self.assertNotIn("point", row)
        self.assertTrue(project("food", ["unreadable"])["unrecognised"])
        with self.assertRaises(Problem):
            project("food", {"success": False})

    async def test_auth_and_discovery(self):
        c = Connection("food", 3100)
        with self.assertRaises(Problem):
            await c.authorize("https://example.org/?state=x")
        await c.authorize("https://mcp.swiggy.com/auth/authorize?state=x")
        with self.assertRaises(Problem):
            await c.authorize("https://mcp.swiggy.com/auth/authorize?state=y")

        class Client:
            async def list_tools(self, cursor):
                return Obj(
                    nextCursor=None,
                    tools=[
                        Obj(
                            name="search_menu",
                            annotations=None,
                            inputSchema={"type": "object", "required": ["addressId"]},
                        )
                    ],
                )

            async def call_tool(self, name, args):
                return Obj(
                    isError=False,
                    structuredContent=None,
                    content=[
                        Obj(type="text", text='{"items":[{"name":"Dal","price":240}]}')
                    ],
                )

        raw = await lookup(Client(), "search_menu", {"addressId": "a"})
        self.assertNotIn("units", project("menu", raw)["rows"][0])
        with self.assertRaises(Problem):
            await lookup(Client(), "unknown", {})
        with self.assertRaises(Problem):
            await lookup(Client(), "search_menu", {})
