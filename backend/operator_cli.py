"""Run locally with python -m backend.operator_cli import data/kiit.json
or python -m backend.operator_cli role username admin kiit-bbs.
"""

import json
from argparse import ArgumentParser
from pathlib import Path

from .database import connect, ingest, one, require


def main():
    parser = ArgumentParser()
    commands = parser.add_subparsers(required=True, dest="command")
    commands.add_parser("import").add_argument("path", type=Path)
    role = commands.add_parser("role")
    role.add_argument("username")
    role.add_argument("role", choices=["platform", "admin", "contributor", "student"])
    role.add_argument("campus", nargs="?")
    args = parser.parse_args()
    db = connect()
    try:
        with db:
            db.execute("BEGIN IMMEDIATE")
            if args.command == "import":
                ingest(db, json.loads(args.path.read_text(encoding="utf8")))
            else:
                user = one(db, "SELECT id FROM users WHERE name=?", args.username)
                require(user, "Unknown account")
                if args.role == "student":
                    db.execute("DELETE FROM roles WHERE user=?", (user["id"],))
                else:
                    require(
                        args.role == "platform" or args.campus, "Campus ID required"
                    )
                    db.execute(
                        "INSERT OR REPLACE INTO roles VALUES(?,?,?)",
                        (
                            user["id"],
                            args.role,
                            None if args.role == "platform" else args.campus,
                        ),
                    )
    finally:
        db.close()


if __name__ == "__main__":
    main()
