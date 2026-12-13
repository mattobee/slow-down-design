import sqlite3
from config import DB_PATH


def iter_customers():
    """Yield {id, email, first_name, last_name, updated_at} for every customer."""
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    for row in con.execute("SELECT id, email, first_name, last_name, updated_at FROM customers"):
        yield dict(row)
