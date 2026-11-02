import sqlite3

connection = sqlite3.connect("data/irmap.db")
for row in connection.execute("select id, full_name, stage from applications"):
    print(row)
