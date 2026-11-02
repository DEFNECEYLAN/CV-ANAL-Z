import sqlite3

connection = sqlite3.connect("data/irmap.db")
connection.execute("delete from applications where email = ?", ("deneme@ornek.com",))
connection.commit()
print(connection.execute("select count(*) from applications").fetchone()[0])
